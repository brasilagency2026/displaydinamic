import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query } from "./_generated/server";

function randomString(length: number): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) out += chars[bytes[i] % chars.length];
  return out;
}

const DEMO_REDIRECT_SLUG = "displayjaqr";

function assertSecret(secret: string) {
  if (!process.env.SERVER_SECRET || secret !== process.env.SERVER_SECRET) {
    throw new Error("Não autorizado");
  }
}

function crc16(s: string): string {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
    }
  }
  return c.toString(16).toUpperCase().padStart(4, "0");
}

function readTlv(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  while (i < s.length) {
    const id = s.slice(i, i + 2);
    const len = parseInt(s.slice(i + 2, i + 4), 10);
    if (!Number.isInteger(len) || len < 0 || i + 4 + len > s.length) {
      throw new Error("TLV inválido");
    }
    out[id] = s.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return out;
}

function isValidPixPayload(payload: string): boolean {
  if (!payload.startsWith("000201") || payload.length < 24 || payload.length > 512) {
    return false;
  }
  try {
    const body = payload.slice(0, -4);
    const given = payload.slice(-4);
    if (crc16(body) !== given) return false;
    const fields = readTlv(payload);
    if (!fields["26"]) return false;
    const sub26 = readTlv(fields["26"]);
    return sub26["00"]?.toLowerCase() === "br.gov.bcb.pix" && Boolean(sub26["01"]);
  } catch {
    return false;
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

function escapeWifiValue(value: string): string {
  return value.replace(/([\\;,:"])/g, "\\$1");
}

function validateAndBuildWifiPayload(input: {
  ssid: string;
  security: "WPA" | "WEP" | "nopass";
  password?: string;
  hidden: boolean;
  captivePortalUrl?: string;
}) {
  const ssid = input.ssid.trim();
  if (!ssid || ssid.length > 32) {
    throw new Error("Nome da rede Wi-Fi (SSID) inválido");
  }
  const password = input.security === "nopass" ? "" : (input.password ?? "");
  if (input.security !== "nopass" && (!password || password.length > 63)) {
    throw new Error("Senha do Wi-Fi inválida");
  }
  let captivePortalUrl: string | undefined;
  const rawPortal = input.captivePortalUrl?.trim() ?? "";
  if (rawPortal) {
    captivePortalUrl = normalizeUrl(rawPortal);
  }
  const hiddenFlag = input.hidden ? "true" : "false";
  const escapedSsid = escapeWifiValue(ssid);
  const payload =
    input.security === "nopass"
      ? `WIFI:T:nopass;S:${escapedSsid};H:${hiddenFlag};;`
      : `WIFI:T:${input.security};S:${escapedSsid};P:${escapeWifiValue(password)};H:${hiddenFlag};;`;
  return { ssid, security: input.security, password, hidden: input.hidden, captivePortalUrl, payload };
}

function normalizeDestination(input: string, destinationType?: string): string {
  const trimmed = input.trim();
  if (destinationType === "pix" && trimmed.startsWith("000201")) {
    if (!isValidPixPayload(trimmed)) {
      throw new Error("Código Pix inválido");
    }
    return trimmed;
  }
  return normalizeUrl(trimmed);
}

function normalizeDemoDestination(type: string, input: string): string {
  const value = input.trim();
  if (!value || value.length > 2000) throw new Error("Destino inválido");

  if (type === "whatsapp") {
    const rawDigits = value.replace(/\D/g, "");
    const digits = value.startsWith("+")
      ? rawDigits
      : rawDigits.startsWith("0") && (rawDigits.length === 11 || rawDigits.length === 12)
        ? `55${rawDigits.slice(1)}`
        : rawDigits.length === 10 || rawDigits.length === 11
          ? `55${rawDigits}`
          : rawDigits;
    if (digits.length < 10 || digits.length > 15) {
      throw new Error("Informe o número do WhatsApp com DDD (ex.: (11) 99999-9999).");
    }
    return `https://wa.me/${digits}`;
  }

  if (type === "instagram" || type === "facebook" || type === "tiktok") {
    const platform =
      type === "instagram"
        ? {
            hosts: [
              "instagram.com",
              "www.instagram.com",
              "m.instagram.com",
              "instagr.am",
              "www.instagr.am",
              "ig.me",
            ],
            base: "https://www.instagram.com/",
            pattern: /^[A-Za-z0-9._]{1,30}$/,
          }
        : type === "facebook"
          ? { hosts: ["facebook.com", "www.facebook.com", "m.facebook.com", "fb.com", "www.fb.com"], base: "https://www.facebook.com/", pattern: /^[A-Za-z0-9.]{1,100}$/ }
          : { hosts: ["tiktok.com", "www.tiktok.com"], base: "https://www.tiktok.com/@", pattern: /^[A-Za-z0-9._]{2,24}$/ };
    if (
      /^https?:\/\//i.test(value) ||
      /^(www\.|m\.)?(instagram\.com|instagr\.am|ig\.me|facebook\.com|fb\.com|tiktok\.com)(\/|$|\?)/i.test(value)
    ) {
      const url = new URL(normalizeUrl(value));
      if (!platform.hosts.includes(url.hostname.toLowerCase())) {
        throw new Error("Le lien ne correspond pas au réseau social sélectionné.");
      }
      return url.toString();
    }
    const identifier = value.replace(/^@/, "").replace(/^\/+/, "");
    if (type === "facebook" && /^share\/[A-Za-z0-9._-]+\/?$/i.test(identifier)) {
      return `https://www.facebook.com/${identifier}`;
    }
    if (!platform.pattern.test(identifier)) throw new Error("Identifiant de profil invalide.");
    return `${platform.base}${identifier}`;
  }

  if (type === "pix" && value.startsWith("000201")) {
    if (!isValidPixPayload(value)) {
      throw new Error("Código Pix inválido");
    }
    return value;
  }

  const url = new URL(normalizeUrl(value));
  if (type === "youtube" && !["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(url.hostname.toLowerCase())) {
    throw new Error("Saisissez un lien YouTube valide.");
  }
  if (
    type === "mercadolivre_payment" &&
    !["mercadolivre.com.br", "www.mercadolivre.com.br", "mercadolivre.com", "www.mercadolivre.com", "mpago.la", "www.mercadopago.com.br", "mercadopago.com.br"].includes(url.hostname.toLowerCase())
  ) {
    throw new Error("Saisissez un lien de paiement Mercado Livre/Mercado Pago.");
  }
  return url.toString();
}

// Cria o pedido + o link dinâmico. O preço é recalculado aqui (nunca confiar no cliente).
export const create = mutation({
  args: {
    designKey: v.string(),
    selectedDesignImageStorageId: v.optional(v.id("_storage")),
    customerName: v.string(),
    customerDocumentType: v.union(v.literal("CPF"), v.literal("CNPJ")),
    customerDocument: v.string(),
    email: v.string(),
    phone: v.optional(v.string()),
    businessName: v.string(),
    businessCategory: v.optional(v.string()),
    destinationType: v.optional(v.string()),
    cartaoSlug: v.optional(v.string()),
    cartaoEditToken: v.optional(v.string()),
    personalizationNotes: v.optional(v.string()),
    personalizationFileStorageId: v.optional(v.id("_storage")),
    tagline: v.string(),
    callToAction: v.string(),
    primaryColor: v.string(),
    secondaryColor: v.string(),
    quantity: v.number(),
    destinationUrl: v.string(),
    wifiConfig: v.optional(
      v.object({
        ssid: v.string(),
        security: v.union(v.literal("WPA"), v.literal("WEP"), v.literal("nopass")),
        password: v.optional(v.string()),
        hidden: v.boolean(),
        showPassword: v.boolean(),
        captivePortalUrl: v.optional(v.string()),
      }),
    ),
    shippingAddress: v.string(),
    logoStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const design = await ctx.db
      .query("designs")
      .withIndex("by_key", (q) => q.eq("key", args.designKey))
      .unique();
    if (!design || !design.active) throw new Error("Design não encontrado");
    const designImageStorageIds =
      design.imageStorageIds?.length
        ? design.imageStorageIds
        : design.imageStorageId
          ? [design.imageStorageId]
          : [];
    if (
      args.selectedDesignImageStorageId &&
      !designImageStorageIds.includes(args.selectedDesignImageStorageId)
    ) {
      throw new Error("A foto escolhida não pertence a este modelo");
    }

    const quantity = Math.floor(args.quantity);
    if (quantity < 1 || quantity > 500) throw new Error("Quantidade inválida");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(args.email)) {
      throw new Error("E-mail inválido");
    }
    if (!args.businessName.trim() || args.businessName.trim().length > 60) {
      throw new Error("Nome do negócio inválido");
    }
    if ((args.businessCategory === undefined) !== (args.destinationType === undefined)) {
      throw new Error("Informe a categoria do comércio e o tipo de link");
    }
    const businessCategory = args.businessCategory;
    const destinationType = args.destinationType;
    if (businessCategory !== undefined && destinationType !== undefined) {
      const category = await ctx.db
        .query("businessCategories")
        .withIndex("by_name", (q) => q.eq("name", businessCategory))
        .unique();
      if (!category || !category.linkTypes.includes(destinationType)) {
        throw new Error("Categoria do comércio ou tipo de link inválido");
      }
    }
    const customerDocument = args.customerDocument.replace(/\D/g, "");
    const expectedDocumentLength = args.customerDocumentType === "CPF" ? 11 : 14;
    if (customerDocument.length !== expectedDocumentLength) {
      throw new Error(`${args.customerDocumentType} inválido`);
    }
    const personalizationNotes = args.personalizationNotes?.trim() ?? "";
    if (personalizationNotes.length > 1000) {
      throw new Error("Descrição da personalização muito longa");
    }
    if (args.designKey === "customizado" && !personalizationNotes) {
      throw new Error("Descreva o seu comércio e a personalização desejada");
    }

    const totalCents = design.priceCents * quantity;

    const validatedWifi =
      destinationType === "wifi"
        ? (() => {
            if (!args.wifiConfig) throw new Error("Informe os dados da rede Wi-Fi");
            return {
              ...validateAndBuildWifiPayload(args.wifiConfig),
              showPassword: args.wifiConfig.showPassword,
            };
          })()
        : null;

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
      destinationUrl: validatedWifi
        ? ""
        : normalizeDestination(args.destinationUrl, destinationType),
      active: true,
      scans: 0,
    });

    if (validatedWifi) {
      await ctx.db.insert("wifiConfigs", {
        linkId,
        ssid: validatedWifi.ssid,
        security: validatedWifi.security,
        password: validatedWifi.security === "nopass" ? undefined : validatedWifi.password,
        hidden: validatedWifi.hidden,
        showPassword: validatedWifi.showPassword,
        captivePortalUrl: validatedWifi.captivePortalUrl,
        enabled: true,
        updatedAt: Date.now(),
      });
    }

    const token = randomString(24);
    const orderId = await ctx.db.insert("orders", {
      token,
      designKey: args.designKey,
      designTemplate: design.template ?? design.key,
      selectedDesignImageStorageId: args.selectedDesignImageStorageId,
      customerName: args.customerName.trim(),
      customerDocumentType: args.customerDocumentType,
      customerDocument,
      email: args.email.trim().toLowerCase(),
      phone: args.phone?.trim() || undefined,
      businessName: args.businessName.trim(),
      businessCategory: args.businessCategory,
      destinationType: args.destinationType,
      cartaoSlug: args.cartaoSlug,
      cartaoEditToken: args.cartaoEditToken,
      personalizationNotes,
      tagline: args.tagline.trim(),
      callToAction: args.callToAction.trim(),
      primaryColor: args.primaryColor,
      secondaryColor: args.secondaryColor,
      quantity,
      withNfc: true,
      totalCents,
      status: "aguardando_pagamento",
      shippingAddress: args.shippingAddress.trim(),
      logoStorageId: args.logoStorageId,
      extraFileIds: args.personalizationFileStorageId
        ? [args.personalizationFileStorageId]
        : [],
      linkId,
    });

    return { orderId, token, totalCents, title: `${design.name} (${quantity}x)` };
  },
});

export const createDemoRedirect = mutation({
  args: {
    secret: v.string(),
    destinationType: v.union(
      v.literal("url"),
      v.literal("whatsapp"),
      v.literal("instagram"),
      v.literal("youtube"),
      v.literal("facebook"),
      v.literal("tiktok"),
      v.literal("mercadolivre_payment"),
      v.literal("pix"),
      v.literal("wifi"),
    ),
    destination: v.string(),
    wifiConfig: v.optional(
      v.object({
        ssid: v.string(),
        security: v.union(v.literal("WPA"), v.literal("WEP"), v.literal("nopass")),
        password: v.optional(v.string()),
        hidden: v.boolean(),
        showPassword: v.boolean(),
        captivePortalUrl: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    assertSecret(args.secret);
    const validatedWifi =
      args.destinationType === "wifi"
        ? (() => {
            if (!args.wifiConfig) throw new Error("Informe os dados da rede Wi-Fi.");
            return {
              ...validateAndBuildWifiPayload(args.wifiConfig),
              showPassword: args.wifiConfig.showPassword,
            };
          })()
        : null;
    const destinationUrl = validatedWifi
      ? ""
      : normalizeDemoDestination(args.destinationType, args.destination);

    const existing = await ctx.db
      .query("links")
      .withIndex("by_slug", (q) => q.eq("slug", DEMO_REDIRECT_SLUG))
      .unique();
    let linkId = existing?._id;
    if (existing) {
      await ctx.db.patch(existing._id, { destinationUrl, active: true });
    } else {
      linkId = await ctx.db.insert("links", {
        slug: DEMO_REDIRECT_SLUG,
        destinationUrl,
        active: true,
        scans: 0,
      });
    }

    const existingWifi = linkId
      ? await ctx.db
          .query("wifiConfigs")
          .withIndex("by_link", (q) => q.eq("linkId", linkId))
          .unique()
      : null;

    if (validatedWifi && linkId) {
      const patch = {
        ssid: validatedWifi.ssid,
        security: validatedWifi.security,
        password: validatedWifi.security === "nopass" ? undefined : validatedWifi.password,
        hidden: validatedWifi.hidden,
        showPassword: validatedWifi.showPassword,
        captivePortalUrl: validatedWifi.captivePortalUrl,
        enabled: true,
        updatedAt: Date.now(),
      };
      if (existingWifi) {
        await ctx.db.patch(existingWifi._id, patch);
      } else {
        await ctx.db.insert("wifiConfigs", { linkId, ...patch });
      }
      return {
        slug: DEMO_REDIRECT_SLUG,
        destinationUrl: `/wifi/${DEMO_REDIRECT_SLUG}`,
      };
    }

    if (existingWifi) {
      await ctx.db.delete(existingWifi._id);
    }
    return { slug: DEMO_REDIRECT_SLUG, destinationUrl };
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
    const [link, wifiConfig] = await Promise.all([
      ctx.db.get(order.linkId),
      ctx.db
        .query("wifiConfigs")
        .withIndex("by_link", (q) => q.eq("linkId", order.linkId))
        .unique(),
    ]);
    const logoUrl = order.logoStorageId
      ? await ctx.storage.getUrl(order.logoStorageId)
      : null;
    const selectedDesignImageUrl = order.selectedDesignImageStorageId
      ? await ctx.storage.getUrl(order.selectedDesignImageStorageId)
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
      selectedDesignImageUrl,
      extraFiles,
      slug: link?.slug ?? "",
      destinationUrl: link?.destinationUrl ?? "",
      scans: link?.scans ?? 0,
      wifiConfig: wifiConfig
        ? {
            ssid: wifiConfig.ssid,
            security: wifiConfig.security,
            password: wifiConfig.password ?? "",
            hidden: wifiConfig.hidden,
            showPassword: wifiConfig.showPassword,
            captivePortalUrl: wifiConfig.captivePortalUrl ?? "",
            enabled: wifiConfig.enabled,
          }
        : null,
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
      destinationUrl: normalizeDestination(destinationUrl, order.destinationType),
    });
  },
});

export const updateWifiConfig = mutation({
  args: {
    token: v.string(),
    ssid: v.string(),
    security: v.union(v.literal("WPA"), v.literal("WEP"), v.literal("nopass")),
    password: v.optional(v.string()),
    hidden: v.boolean(),
    showPassword: v.boolean(),
    captivePortalUrl: v.optional(v.string()),
    enabled: v.boolean(),
  },
  handler: async (ctx, args) => {
    const order = await ctx.db
      .query("orders")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (!order) throw new Error("Pedido não encontrado");
    const validated = validateAndBuildWifiPayload(args);
    const existing = await ctx.db
      .query("wifiConfigs")
      .withIndex("by_link", (q) => q.eq("linkId", order.linkId))
      .unique();
    const patch = {
      ssid: validated.ssid,
      security: validated.security,
      password: validated.security === "nopass" ? undefined : validated.password,
      hidden: validated.hidden,
      showPassword: args.showPassword,
      captivePortalUrl: validated.captivePortalUrl,
      enabled: args.enabled,
      updatedAt: Date.now(),
    };
    if (existing) {
      await ctx.db.patch(existing._id, patch);
    } else {
      await ctx.db.insert("wifiConfigs", { linkId: order.linkId, ...patch });
    }
    return { ok: true };
  },
});

export const rotateWifiSlug = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const order = await ctx.db
      .query("orders")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (!order) throw new Error("Pedido não encontrado");
    let slug = randomString(6);
    while (
      await ctx.db
        .query("links")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique()
    ) {
      slug = randomString(6);
    }
    await ctx.db.patch(order.linkId, { slug });
    return { slug };
  },
});

export const getPublicWifiBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const link = await ctx.db
      .query("links")
      .withIndex("by_slug", (q) => q.eq("slug", slug.toLowerCase()))
      .unique();
    if (!link || !link.active) return { status: "unavailable" as const };
    const [wifiConfig, order] = await Promise.all([
      ctx.db
        .query("wifiConfigs")
        .withIndex("by_link", (q) => q.eq("linkId", link._id))
        .unique(),
      ctx.db
        .query("orders")
        .withIndex("by_link", (q) => q.eq("linkId", link._id))
        .first(),
    ]);
    if (!wifiConfig || !wifiConfig.enabled) {
      return { status: "unavailable" as const };
    }
    const logoUrl = order?.logoStorageId
      ? await ctx.storage.getUrl(order.logoStorageId)
      : null;
    const { payload } = validateAndBuildWifiPayload({
      ssid: wifiConfig.ssid,
      security: wifiConfig.security,
      password: wifiConfig.password,
      hidden: wifiConfig.hidden,
      captivePortalUrl: wifiConfig.captivePortalUrl,
    });
    return {
      status: "active" as const,
      businessName:
        order?.businessName && order.businessName !== "Seu Negócio"
          ? order.businessName
          : "",
      logoUrl,
      ssid: wifiConfig.ssid,
      security: wifiConfig.security,
      hidden: wifiConfig.hidden,
      showPassword: wifiConfig.showPassword,
      password: wifiConfig.showPassword ? (wifiConfig.password ?? "") : null,
      captivePortalUrl: wifiConfig.captivePortalUrl ?? null,
      qrPayload: payload,
    };
  },
});

export const recordWifiScan = mutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const link = await ctx.db
      .query("links")
      .withIndex("by_slug", (q) => q.eq("slug", slug.toLowerCase()))
      .unique();
    if (!link || !link.active) return { counted: false };
    const wifiConfig = await ctx.db
      .query("wifiConfigs")
      .withIndex("by_link", (q) => q.eq("linkId", link._id))
      .unique();
    if (!wifiConfig || !wifiConfig.enabled) return { counted: false };
    await ctx.db.patch(link._id, { scans: link.scans + 1 });
    return { counted: true };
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

export const listAdmin = query({
  args: {
    secret: v.string(),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, { secret, paginationOpts }) => {
    assertSecret(secret);
    const result = await ctx.db
      .query("orders")
      .order("desc")
      .paginate(paginationOpts);

    const page = await Promise.all(
      result.page.map(async (order) => {
        const [link, design, wifiConfig] = await Promise.all([
          ctx.db.get(order.linkId),
          ctx.db
            .query("designs")
            .withIndex("by_key", (q) => q.eq("key", order.designKey))
            .unique(),
          ctx.db
            .query("wifiConfigs")
            .withIndex("by_link", (q) => q.eq("linkId", order.linkId))
            .unique(),
        ]);
        const [logoUrl, selectedDesignImageUrl, extraFiles] = await Promise.all([
          order.logoStorageId ? ctx.storage.getUrl(order.logoStorageId) : null,
          order.selectedDesignImageStorageId
            ? ctx.storage.getUrl(order.selectedDesignImageStorageId)
            : null,
          Promise.all(
            order.extraFileIds.map(async (id) => ({
              id,
              url: await ctx.storage.getUrl(id),
            })),
          ),
        ]);
        return {
          id: order._id,
          createdAt: order._creationTime,
          designKey: order.designKey,
          designName: design?.name ?? order.designKey,
          selectedDesignImageUrl,
          customerName: order.customerName,
          customerDocumentType: order.customerDocumentType ?? "",
          customerDocument: order.customerDocument ?? "",
          email: order.email,
          phone: order.phone ?? "",
          businessName: order.businessName,
          businessCategory: order.businessCategory ?? "",
          destinationType: order.destinationType ?? "",
          personalizationNotes: order.personalizationNotes ?? "",
          shippingAddress: order.shippingAddress,
          logoUrl,
          extraFiles,
          quantity: order.quantity,
          totalCents: order.totalCents,
          status: order.status,
          paymentId: order.mpPaymentId ?? "",
          preferenceId: order.mpPreferenceId ?? "",
          qrSlug: link?.slug ?? "",
          destinationUrl: link?.destinationUrl ?? "",
          scans: link?.scans ?? 0,
          wifiSummary: wifiConfig
            ? {
                ssid: wifiConfig.ssid,
                security: wifiConfig.security,
                hidden: wifiConfig.hidden,
                showPassword: wifiConfig.showPassword,
                enabled: wifiConfig.enabled,
              }
            : null,
        };
      }),
    );

    return { ...result, page };
  },
});

export const getWifiQrForAdmin = query({
  args: {
    secret: v.string(),
    orderId: v.id("orders"),
  },
  handler: async (ctx, { secret, orderId }) => {
    assertSecret(secret);
    const order = await ctx.db.get(orderId);
    if (!order) return null;
    const wifiConfig = await ctx.db
      .query("wifiConfigs")
      .withIndex("by_link", (q) => q.eq("linkId", order.linkId))
      .unique();
    if (!wifiConfig) return null;
    const { payload } = validateAndBuildWifiPayload({
      ssid: wifiConfig.ssid,
      security: wifiConfig.security,
      password: wifiConfig.password,
      hidden: wifiConfig.hidden,
      captivePortalUrl: wifiConfig.captivePortalUrl,
    });
    return {
      ssid: wifiConfig.ssid,
      qrPayload: payload,
    };
  },
});

export const deleteAdmin = mutation({
  args: {
    secret: v.string(),
    orderId: v.id("orders"),
  },
  handler: async (ctx, { secret, orderId }) => {
    assertSecret(secret);
    const order = await ctx.db.get(orderId);
    if (!order) return { deleted: false as const };

    const otherOrdersForLink = await ctx.db
      .query("orders")
      .withIndex("by_link", (q) => q.eq("linkId", order.linkId))
      .collect();
    const storageIds = new Set([
      ...(order.logoStorageId ? [order.logoStorageId] : []),
      ...order.extraFileIds,
    ]);

    await ctx.db.delete(orderId);
    if (otherOrdersForLink.length <= 1) {
      const wifiConfig = await ctx.db
        .query("wifiConfigs")
        .withIndex("by_link", (q) => q.eq("linkId", order.linkId))
        .unique();
      if (wifiConfig) {
        await ctx.db.delete(wifiConfig._id);
      }
      await ctx.db.delete(order.linkId);
    }
    for (const storageId of storageIds) {
      await ctx.storage.delete(storageId);
    }
    return { deleted: true as const };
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
    const wifiConfig = await ctx.db
      .query("wifiConfigs")
      .withIndex("by_link", (q) => q.eq("linkId", link._id))
      .unique();
    if (wifiConfig) {
      return `/wifi/${link.slug}`;
    }
    return link.destinationUrl;
  },
});
