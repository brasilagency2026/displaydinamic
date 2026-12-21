import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

const LINK_TYPES = new Set([
  "url",
  "payment_link",
  "pix",
  "google_review",
  "whatsapp",
  "instagram",
  "facebook",
  "youtube",
  "tiktok",
  "wifi",
  "cartao_digital",
]);
const DEFAULT_CATEGORIES = [
  "Restaurante",
  "Café",
  "Loja",
  "Food truck",
  "Quiosque de praia",
  "Outro",
].map((name) => ({
  name,
  linkTypes: [...LINK_TYPES],
}));

function assertSecret(secret: string) {
  if (!process.env.SERVER_SECRET || secret !== process.env.SERVER_SECRET) {
    throw new Error("Não autorizado");
  }
}

function validateCategory(name: string, linkTypes: string[]) {
  const normalizedName = name.trim();
  if (!normalizedName || normalizedName.length > 60) {
    throw new Error("Nome da categoria inválido");
  }
  if (
    linkTypes.length === 0 ||
    linkTypes.some((type) => !LINK_TYPES.has(type)) ||
    new Set(linkTypes).size !== linkTypes.length
  ) {
    throw new Error("Selecione ao menos um tipo de link válido");
  }
  return normalizedName;
}

export const listPublic = query({
  args: {},
  handler: async (ctx) =>
    (await ctx.db.query("businessCategories").collect())
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .map(({ _id, name, linkTypes }) => ({ _id, name, linkTypes })),
});

export const seedDefaults = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("businessCategories").first();
    if (existing) return { seeded: false };
    for (const category of DEFAULT_CATEGORIES) {
      await ctx.db.insert("businessCategories", category);
    }
    return { seeded: true };
  },
});

export const enablePaymentLinkType = mutation({
  args: {},
  handler: async (ctx) => {
    const categories = await ctx.db.query("businessCategories").collect();
    let updated = 0;
    for (const category of categories) {
      if (!category.linkTypes.includes("payment_link")) {
        await ctx.db.patch(category._id, {
          linkTypes: [...category.linkTypes, "payment_link"],
        });
        updated++;
      }
    }
    return { updated };
  },
});

export const enableGoogleReviewType = mutation({
  args: {},
  handler: async (ctx) => {
    const categories = await ctx.db.query("businessCategories").collect();
    let updated = 0;
    for (const category of categories) {
      if (!category.linkTypes.includes("google_review")) {
        await ctx.db.patch(category._id, {
          linkTypes: [...category.linkTypes, "google_review"],
        });
        updated++;
      }
    }
    return { updated };
  },
});

export const enablePixType = mutation({
  args: {},
  handler: async (ctx) => {
    const categories = await ctx.db.query("businessCategories").collect();
    let updated = 0;
    for (const category of categories) {
      if (!category.linkTypes.includes("pix")) {
        await ctx.db.patch(category._id, {
          linkTypes: [...category.linkTypes, "pix"],
        });
        updated++;
      }
    }
    return { updated };
  },
});

export const enableTiktokType = mutation({
  args: {},
  handler: async (ctx) => {
    const categories = await ctx.db.query("businessCategories").collect();
    let updated = 0;
    for (const category of categories) {
      if (!category.linkTypes.includes("tiktok")) {
        await ctx.db.patch(category._id, {
          linkTypes: [...category.linkTypes, "tiktok"],
        });
        updated++;
      }
    }
    return { updated };
  },
});

export const enableWifiType = mutation({
  args: {},
  handler: async (ctx) => {
    const categories = await ctx.db.query("businessCategories").collect();
    let updated = 0;
    for (const category of categories) {
      if (!category.linkTypes.includes("wifi")) {
        await ctx.db.patch(category._id, {
          linkTypes: [...category.linkTypes, "wifi"],
        });
        updated++;
      }
    }
    return { updated };
  },
});

export const enableCartaoDigitalType = mutation({
  args: {},
  handler: async (ctx) => {
    const categories = await ctx.db.query("businessCategories").collect();
    let updated = 0;
    for (const category of categories) {
      if (!category.linkTypes.includes("cartao_digital")) {
        await ctx.db.patch(category._id, {
          linkTypes: [...category.linkTypes, "cartao_digital"],
        });
        updated++;
      }
    }
    return { updated };
  },
});

export const listAdmin = query({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    assertSecret(secret);
    return (await ctx.db.query("businessCategories").collect()).sort((a, b) =>
      a.name.localeCompare(b.name, "pt-BR"),
    );
  },
});

export const createAdmin = mutation({
  args: {
    secret: v.string(),
    name: v.string(),
    linkTypes: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    assertSecret(args.secret);
    const name = validateCategory(args.name, args.linkTypes);
    const existing = await ctx.db.query("businessCategories").collect();
    if (existing.some((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      throw new Error("Já existe uma categoria com esse nome");
    }
    return await ctx.db.insert("businessCategories", {
      name,
      linkTypes: args.linkTypes,
    });
  },
});

export const updateAdmin = mutation({
  args: {
    secret: v.string(),
    categoryId: v.id("businessCategories"),
    name: v.string(),
    linkTypes: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    assertSecret(args.secret);
    const name = validateCategory(args.name, args.linkTypes);
    const [existing, categories] = await Promise.all([
      ctx.db.get(args.categoryId),
      ctx.db.query("businessCategories").collect(),
    ]);
    if (!existing) throw new Error("Categoria não encontrada");
    if (
      categories.some(
        (item) =>
          item._id !== args.categoryId &&
          item.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
      )
    ) {
      throw new Error("Já existe uma categoria com esse nome");
    }
    await ctx.db.patch(args.categoryId, { name, linkTypes: args.linkTypes });
  },
});

export const deleteAdmin = mutation({
  args: {
    secret: v.string(),
    categoryId: v.id("businessCategories"),
  },
  handler: async (ctx, { secret, categoryId }) => {
    assertSecret(secret);
    if (!(await ctx.db.get(categoryId))) return { deleted: false };
    await ctx.db.delete(categoryId);
    return { deleted: true };
  },
});
