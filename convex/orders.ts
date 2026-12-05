import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

function randomString(length: number): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function assertSecret(secret: string) {
  if (!process.env.SERVER_SECRET || secret !== process.env.SERVER_SECRET) {
    throw new Error("Não autorizado");
  }
}

function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  const url = new URL(withProtocol); // lança erro se inválida
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("URL inválida");
  }
  return url.toString();
}

// Cria o pedido + o link dinâmico. O preço é recalculado aqui (nunca confiar no cliente).
export const create = mutation({
  args: {
    designKey: v.string(),
    customerName: v.string(),
    email: v.string(),
    phone: v.optional(v.string()),
    businessName: v.string(),
    tagline: v.string(),
    callToAction: v.string(),
    primaryColor: v.string(),
    secondaryColor: v.string(),
    quantity: v.number(),
    withNfc: v.boolean(),
    destinationUrl: v.string(),
    shippingAddress: v.string(),
    logoStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const design = await ctx.db
      .query("designs")
      .withIndex("by_key", (q) => q.eq("key", args.designKey))
      .unique();
    if (!design || !design.active) throw new Error("Design não encontrado");

    const quantity = Math.floor(args.quantity);
    if (quantity < 1 || quantity > 500) throw new Error("Quantidade inválida");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(args.email)) {
      throw new Error("E-mail inválido");
    }

    const unit = design.priceCents + (args.withNfc ? design.nfcExtraCents : 0);
    const totalCents = unit * quantity;

    // slug único para o link curto
    let slug = randomString(6);
    while (
      await ctx.db
        .query("links")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique()
    ) {
      slug = randomString(6);
    }

    const linkId = await ctx.db.insert("links", {
      slug,
      destinationUrl: normalizeUrl(args.destinationUrl),
      active: true,
      scans: 0,
    });

    const token = randomString(24);
    const orderId = await ctx.db.insert("orders", {
      token,
      designKey: args.designKey,
      customerName: args.customerName.trim(),
      email: args.email.trim().toLowerCase(),
      phone: args.phone?.trim() || undefined,
      businessName: args.businessName.trim(),
      tagline: args.tagline.trim(),
      callToAction: args.callToAction.trim(),
      primaryColor: args.primaryColor,
      secondaryColor: args.secondaryColor,
      quantity,
      withNfc: args.withNfc,
      totalCents,
      status: "aguardando_pagamento",
      shippingAddress: args.shippingAddress.trim(),
      logoStorageId: args.logoStorageId,
      extraFileIds: [],
      linkId,
    });

    return { orderId, token, totalCents, title: `${design.name} (${quantity}x)` };
  },
});

// Dados do pedido para a página do cliente (acesso pelo link mágico)
export const getByToken = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const order = await ctx.db
      .query("orders")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (!order) return null;
    const link = await ctx.db.get(order.linkId);
    const logoUrl = order.logoStorageId
      ? await ctx.storage.getUrl(order.logoStorageId)
      : null;
    const extraFiles = await Promise.all(
      order.extraFileIds.map(async (id) => ({
        id,
        url: await ctx.storage.getUrl(id),
      })),
    );
    return {
      ...order,
      logoUrl,
      extraFiles,
      slug: link?.slug ?? "",
      destinationUrl: link?.destinationUrl ?? "",
      scans: link?.scans ?? 0,
    };
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => ctx.storage.generateUploadUrl(),
});

export const setLogo = mutation({
  args: { token: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, { token, storageId }) => {
    const order = await ctx.db
      .query("orders")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (!order) throw new Error("Pedido não encontrado");
    await ctx.db.patch(order._id, { logoStorageId: storageId });
  },
});

export const addExtraFile = mutation({
  args: { token: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, { token, storageId }) => {
    const order = await ctx.db
      .query("orders")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (!order) throw new Error("Pedido não encontrado");
    if (order.extraFileIds.length >= 10) throw new Error("Limite de 10 arquivos");
    await ctx.db.patch(order._id, {
      extraFileIds: [...order.extraFileIds, storageId],
    });
  },
});

// O cliente pode trocar o destino do QR a qualquer momento (QR dinâmico)
export const updateDestination = mutation({
  args: { token: v.string(), destinationUrl: v.string() },
  handler: async (ctx, { token, destinationUrl }) => {
    const order = await ctx.db
      .query("orders")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (!order) throw new Error("Pedido não encontrado");
    await ctx.db.patch(order.linkId, {
      destinationUrl: normalizeUrl(destinationUrl),
    });
  },
});

// ---- Chamadas do servidor (funções Vercel), protegidas por segredo ----

export const attachPreference = mutation({
  args: { secret: v.string(), orderId: v.id("orders"), preferenceId: v.string() },
  handler: async (ctx, { secret, orderId, preferenceId }) => {
    assertSecret(secret);
    await ctx.db.patch(orderId, { mpPreferenceId: preferenceId });
  },
});

export const getForPayment = query({
  args: { secret: v.string(), orderId: v.id("orders") },
  handler: async (ctx, { secret, orderId }) => {
    assertSecret(secret);
    const order = await ctx.db.get(orderId);
    if (!order) return null;
    return {
      _id: order._id,
      token: order.token,
      email: order.email,
      totalCents: order.totalCents,
      quantity: order.quantity,
      designKey: order.designKey,
      status: order.status,
    };
  },
});

export const markPaid = mutation({
  args: {
    secret: v.string(),
    orderId: v.id("orders"),
    paymentId: v.string(),
    paidCents: v.number(),
  },
  handler: async (ctx, { secret, orderId, paymentId, paidCents }) => {
    assertSecret(secret);
    const order = await ctx.db.get(orderId);
    if (!order) throw new Error("Pedido não encontrado");
    // Só confirma se o valor pago bate com o total calculado no servidor
    if (Math.round(paidCents) < order.totalCents) {
      throw new Error("Valor pago menor que o total do pedido");
    }
    if (order.status === "aguardando_pagamento") {
      await ctx.db.patch(orderId, { status: "pago", mpPaymentId: paymentId });
    }
  },
});

// Redirecionamento do QR/NFC: devolve o destino e contabiliza o acesso
export const resolveSlug = mutation({
  args: { secret: v.string(), slug: v.string() },
  handler: async (ctx, { secret, slug }) => {
    assertSecret(secret);
    const link = await ctx.db
      .query("links")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!link || !link.active) return null;
    await ctx.db.patch(link._id, { scans: link.scans + 1 });
    return link.destinationUrl;
  },
});
