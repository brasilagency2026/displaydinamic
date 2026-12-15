import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";

const TEMPLATES = ["classico", "faixa", "foodtruck", "minimal", "evento", "tag-nfc", "hotel-wifi"];
const MAX_IMAGE_ALT_LENGTH = 200;

function normalizeAltTexts(
  altTexts: string[] | undefined,
  expectedLength: number,
  fallback?: string[],
): string[] {
  const source = altTexts ?? (fallback && fallback.length === expectedLength ? fallback : undefined);
  if (!source) return Array.from({ length: expectedLength }, () => "");
  if (source.length !== expectedLength) {
    throw new Error("Quantidade de textos alternativos inválida");
  }
  return source.map((text) => {
    const trimmed = text.trim();
    if (trimmed.length > MAX_IMAGE_ALT_LENGTH) {
      throw new Error(`Texto alternativo deve ter no máximo ${MAX_IMAGE_ALT_LENGTH} caracteres`);
    }
    return trimmed;
  });
}

function assertAdminSecret(secret: string) {
  if (!process.env.SERVER_SECRET || secret !== process.env.SERVER_SECRET) {
    throw new Error("Não autorizado");
  }
}

async function validateCategoryAndImageTypes(
  ctx: MutationCtx,
  categoryName: string,
  imageStorageIds: string[],
  imageLinkTypes: string[],
) {
  const categories = await ctx.db.query("businessCategories").collect();
  const category = categories.find(
    (item) => item.name.toLocaleLowerCase() === categoryName.trim().toLocaleLowerCase(),
  );
  if (!category) throw new Error("Selecione um tipo de comércio válido");
  if (
    imageLinkTypes.length !== imageStorageIds.length ||
    imageLinkTypes.some((type) => !category.linkTypes.includes(type))
  ) {
    throw new Error("Selecione um tipo de link válido para cada foto");
  }
}

function validateDesign(input: {
  key?: string;
  name: string;
  description: string;
  longDescription: string;
  category: string;
  priceCents: number;
  template: string;
}, maxLongDescription = 700) {
  if (
    input.key !== undefined &&
    (input.key.length > 40 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.key))
  ) {
    throw new Error("Chave inválida");
  }
  if (!input.name.trim() || input.name.trim().length > 60) {
    throw new Error("Nome inválido");
  }
  if (input.description.trim().length > 240 || !input.description.trim()) {
    throw new Error("Descrição curta inválida");
  }
  if (
    !input.longDescription.trim() ||
    input.longDescription.trim().length > maxLongDescription
  ) {
    throw new Error("Descrição detalhada inválida");
  }
  if (!input.category.trim() || input.category.trim().length > 40) {
    throw new Error("Categoria inválida");
  }
  if (!Number.isSafeInteger(input.priceCents) || input.priceCents < 1) {
    throw new Error("Preço inválido");
  }
  if (!TEMPLATES.includes(input.template)) {
    throw new Error("Gabarito visual inválido");
  }
}

async function hydrateDesign(ctx: QueryCtx, design: Doc<"designs">) {
  const imageStorageIds =
    design.imageStorageIds?.length
      ? design.imageStorageIds
      : design.imageStorageId
        ? [design.imageStorageId]
        : [];
  const galleryImageStorageIds = design.galleryImageStorageIds ?? [];
  return {
    ...design,
    images: await Promise.all(
      imageStorageIds.map(async (storageId, index) => ({
        storageId,
        url: await ctx.storage.getUrl(storageId),
        linkType: design.imageLinkTypes?.[index],
        alt: design.imageAltTexts?.[index] ?? "",
      })),
    ),
    imageUrl: imageStorageIds.length
      ? await ctx.storage.getUrl(imageStorageIds[0])
      : null,
    galleryImages: await Promise.all(
      galleryImageStorageIds.map(async (storageId, index) => ({
        storageId,
        url: await ctx.storage.getUrl(storageId),
        alt: design.galleryImageAltTexts?.[index] ?? "",
      })),
    ),
  };
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const active = (await ctx.db.query("designs").collect()).filter(
      (d) => d.active && !d.archived,
    );
    return await Promise.all(active.map((design) => hydrateDesign(ctx, design)));
  },
});

export const adminList = query({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    assertAdminSecret(secret);
    const designs = (await ctx.db.query("designs").collect())
      .filter((design) => !design.archived)
      .sort((a, b) => a.name.localeCompare(b.name));
    return await Promise.all(designs.map((design) => hydrateDesign(ctx, design)));
  },
});

export const generateImageUploadUrlAdmin = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    assertAdminSecret(secret);
    return await ctx.storage.generateUploadUrl();
  },
});

export const createAdmin = mutation({
  args: {
    secret: v.string(),
    key: v.string(),
    name: v.string(),
    description: v.string(),
    longDescription: v.string(),
    category: v.string(),
    priceCents: v.number(),
    template: v.string(),
    imageStorageId: v.optional(v.id("_storage")),
    imageStorageIds: v.optional(v.array(v.id("_storage"))),
    imageLinkTypes: v.optional(v.array(v.string())),
    imageAltTexts: v.optional(v.array(v.string())),
    galleryImageStorageIds: v.optional(v.array(v.id("_storage"))),
    galleryImageAltTexts: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    assertAdminSecret(args.secret);
    const key = args.key.trim().toLowerCase();
    const fields = { ...args, key };
    validateDesign(fields);
    const imageStorageIds =
      args.imageStorageIds ?? (args.imageStorageId ? [args.imageStorageId] : []);
    const imageLinkTypes = args.imageLinkTypes ?? [];
    const galleryImageStorageIds = args.galleryImageStorageIds ?? [];
    const imageAltTexts = normalizeAltTexts(args.imageAltTexts, imageStorageIds.length);
    const galleryImageAltTexts = normalizeAltTexts(
      args.galleryImageAltTexts,
      galleryImageStorageIds.length,
    );
    await validateCategoryAndImageTypes(
      ctx,
      args.category,
      imageStorageIds,
      imageLinkTypes,
    );
    const existing = await ctx.db
      .query("designs")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    if (existing) throw new Error("Já existe um modelo com esta chave");

    return await ctx.db.insert("designs", {
      key,
      name: args.name.trim(),
      description: args.description.trim(),
      longDescription: args.longDescription.trim(),
      category: args.category.trim(),
      priceCents: args.priceCents,
      nfcExtraCents: 0,
      template: args.template,
      ...(args.imageStorageIds?.length
        ? {
            imageStorageId: args.imageStorageIds[0],
            imageStorageIds: args.imageStorageIds,
          }
        : args.imageStorageId
          ? {
              imageStorageId: args.imageStorageId,
              imageStorageIds: [args.imageStorageId],
            }
          : {}),
      imageLinkTypes,
      imageAltTexts,
      galleryImageStorageIds,
      galleryImageAltTexts,
      active: true,
    });
  },
});

export const updateAdmin = mutation({
  args: {
    secret: v.string(),
    designId: v.id("designs"),
    name: v.string(),
    description: v.string(),
    longDescription: v.string(),
    category: v.string(),
    priceCents: v.number(),
    template: v.string(),
    imageStorageId: v.optional(v.id("_storage")),
    imageStorageIds: v.optional(v.array(v.id("_storage"))),
    imageLinkTypes: v.optional(v.array(v.string())),
    imageAltTexts: v.optional(v.array(v.string())),
    galleryImageStorageIds: v.optional(v.array(v.id("_storage"))),
    galleryImageAltTexts: v.optional(v.array(v.string())),
    active: v.boolean(),
  },
  handler: async (ctx, args) => {
    assertAdminSecret(args.secret);
    const existing = await ctx.db.get(args.designId);
    if (!existing) throw new Error("Modelo não encontrado");
    const longDescription = args.longDescription.trim();
    const maxLongDescription =
      longDescription === existing.longDescription
        ? Math.max(700, longDescription.length)
        : 700;
    validateDesign(args, maxLongDescription);
    const previousImageStorageIds =
      existing.imageStorageIds?.length
        ? existing.imageStorageIds
        : existing.imageStorageId
          ? [existing.imageStorageId]
          : [];
    const nextImageStorageIds =
      args.imageStorageIds ??
      (args.imageStorageId ? [args.imageStorageId] : previousImageStorageIds);
    const nextImageLinkTypes = args.imageLinkTypes ?? existing.imageLinkTypes ?? [];
    const previousGalleryImageStorageIds = existing.galleryImageStorageIds ?? [];
    const nextGalleryImageStorageIds =
      args.galleryImageStorageIds ?? previousGalleryImageStorageIds;
    const nextImageAltTexts = normalizeAltTexts(
      args.imageAltTexts,
      nextImageStorageIds.length,
      existing.imageAltTexts,
    );
    const nextGalleryImageAltTexts = normalizeAltTexts(
      args.galleryImageAltTexts,
      nextGalleryImageStorageIds.length,
      existing.galleryImageAltTexts,
    );
    await validateCategoryAndImageTypes(
      ctx,
      args.category,
      nextImageStorageIds,
      nextImageLinkTypes,
    );
    await ctx.db.patch(args.designId, {
      name: args.name.trim(),
      description: args.description.trim(),
      longDescription,
      category: args.category.trim(),
      priceCents: args.priceCents,
      template: args.template,
      imageStorageId: nextImageStorageIds[0],
      imageStorageIds: nextImageStorageIds,
      imageLinkTypes: nextImageLinkTypes,
      imageAltTexts: nextImageAltTexts,
      galleryImageStorageIds: nextGalleryImageStorageIds,
      galleryImageAltTexts: nextGalleryImageAltTexts,
      active: args.active,
    });
    const retainedImageIds = new Set([
      ...nextImageStorageIds,
      ...nextGalleryImageStorageIds,
    ]);
    for (const storageId of [
      ...previousImageStorageIds,
      ...previousGalleryImageStorageIds,
    ]) {
      if (!retainedImageIds.has(storageId)) {
        await ctx.storage.delete(storageId);
      }
    }
  },
});

export const deleteAdmin = mutation({
  args: {
    secret: v.string(),
    designId: v.id("designs"),
  },
  handler: async (ctx, { secret, designId }) => {
    assertAdminSecret(secret);
    const design = await ctx.db.get(designId);
    if (!design) return { deleted: false, reason: "not_found" as const };

    const linkedOrder = await ctx.db
      .query("orders")
      .filter((q) => q.eq(q.field("designKey"), design.key))
      .first();
    if (linkedOrder) {
      await ctx.db.patch(designId, { active: false, archived: true });
      return { deleted: true as const, archived: true as const };
    }

    const imageStorageIds =
      design.imageStorageIds?.length
        ? design.imageStorageIds
        : design.imageStorageId
          ? [design.imageStorageId]
          : [];
    for (const storageId of new Set([
      ...imageStorageIds,
      ...(design.galleryImageStorageIds ?? []),
    ])) {
      await ctx.storage.delete(storageId);
    }
    await ctx.db.delete(designId);
    return { deleted: true as const, archived: false as const };
  },
});

const CUSTOMIZADO_SEED = {
  key: "customizado",
  name: "Customizado",
  description: "Envie o nome do seu comércio, sua arte e as instruções para criar um grafismo exclusivo.",
  longDescription: "Envie o nome do seu comércio, seu logotipo ou arte e uma descrição do negócio. Nossa equipe usará essas informações para criar um grafismo exclusivo para o seu display antes da produção.",
  category: "Personalizado",
  priceCents: 4900,
  nfcExtraCents: 0,
  template: "classico",
};

const SEED = [
  {
    key: "classico",
    name: "Clássico",
    description: "Cartão limpo com QR centralizado e sua logo no topo.",
    longDescription: "Design clean e versátil, com QR centralizado e espaço para sua marca no topo. Ideal para restaurantes, cafés e lojas que querem facilitar pedidos, avaliações ou acesso ao cardápio pelo celular.",
    category: "Restaurante",
    priceCents: 4900,
    nfcExtraCents: 0,
  },
  {
    key: "faixa",
    name: "Faixa",
    description: "Faixa de cor lateral, ótimo para balcões e mesas.",
    longDescription: "Uma faixa de cor lateral destaca a identidade visual sem tirar a atenção do QR code. Uma opção prática para balcões e mesas de lojas, cafés e restaurantes.",
    category: "Loja",
    priceCents: 5400,
    nfcExtraCents: 0,
  },
  {
    key: "foodtruck",
    name: "Foodtruck",
    description: "Visual vibrante e chamada grande para pedir pelo celular.",
    longDescription: "Visual vibrante com uma chamada em destaque para incentivar os pedidos pelo celular. Feito para food trucks, lanchonetes e negócios com atendimento rápido.",
    category: "Foodtruck",
    priceCents: 5900,
    nfcExtraCents: 0,
  },
  {
    key: "minimal",
    name: "Minimal",
    description: "Fundo claro, tipografia discreta e QR em destaque.",
    longDescription: "Fundo claro, tipografia discreta e QR code em destaque para uma apresentação elegante e fácil de ler. Combina com cafés, lojas e espaços que preferem um visual minimalista.",
    category: "Café",
    priceCents: 4500,
    nfcExtraCents: 0,
  },
  {
    key: "evento",
    name: "Evento",
    description: "Moldura escura com destaque para o título do evento.",
    longDescription: "Moldura escura e título em evidência para orientar os visitantes. Use o QR code para compartilhar programação, cardápio, inscrições ou informações do evento.",
    category: "Evento",
    priceCents: 6200,
    nfcExtraCents: 0,
  },
  {
    key: "tag-nfc",
    name: "Toque e Escaneie",
    description: "Ícone de toque NFC ao lado do QR para dupla leitura.",
    longDescription: "O ícone NFC convida o cliente a aproximar o celular, com o QR code como alternativa de leitura. Uma solução prática para lojas, mesas e pontos de atendimento.",
    category: "Loja",
    priceCents: 6500,
    nfcExtraCents: 0,
  },
  CUSTOMIZADO_SEED,
];

export const ensureCustomizado = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("designs")
      .withIndex("by_key", (q) => q.eq("key", CUSTOMIZADO_SEED.key))
      .unique();
    if (!existing) {
      await ctx.db.insert("designs", { ...CUSTOMIZADO_SEED, active: true });
      return { restored: true };
    }
    if (!existing.active || existing.archived) {
      await ctx.db.patch(existing._id, { active: true, archived: false });
      return { restored: true };
    }
    return { restored: false };
  },
});

// Rode uma vez: npx convex run designs:seed
export const seed = mutation({
  args: {},
  handler: async (ctx) => {
    let created = 0;
    let updated = 0;
    for (const d of SEED) {
      const existing = await ctx.db
        .query("designs")
        .withIndex("by_key", (q) => q.eq("key", d.key))
        .unique();
      if (!existing) {
        await ctx.db.insert("designs", { ...d, active: true });
        created++;
      } else if (d.key === CUSTOMIZADO_SEED.key && (!existing.active || existing.archived)) {
        await ctx.db.patch(existing._id, { active: true, archived: false });
        updated++;
      }
    }
    const designs = await ctx.db.query("designs").collect();
    const seededDescriptions = new Map(SEED.map((design) => [design.key, design.longDescription]));
    for (const design of designs) {
      if (!design.longDescription) {
        await ctx.db.patch(design._id, {
          longDescription: seededDescriptions.get(design.key) ?? design.description,
        });
        updated++;
      }
    }
    return { created, updated };
  },
});
