import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Biblioteca de designs (templates de display)
  designs: defineTable({
    key: v.string(), // chave do template visual no front-end
    name: v.string(),
    description: v.string(),
    category: v.string(), // ex.: "Restaurante", "Foodtruck", "Loja", "Evento"
    priceCents: v.number(), // preço unitário em centavos de real
    nfcExtraCents: v.number(), // campo legado; o NFC está incluído no preço
    active: v.boolean(),
  }).index("by_key", ["key"]),

  // Pedidos de display
  orders: defineTable({
    token: v.string(), // link mágico do cliente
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
    totalCents: v.number(),
    status: v.union(
      v.literal("aguardando_pagamento"),
      v.literal("pago"),
      v.literal("em_producao"),
      v.literal("enviado"),
      v.literal("cancelado"),
    ),
    shippingAddress: v.string(),
    logoStorageId: v.optional(v.id("_storage")),
    extraFileIds: v.array(v.id("_storage")),
    linkId: v.id("links"),
    mpPreferenceId: v.optional(v.string()),
    mpPaymentId: v.optional(v.string()),
  })
    .index("by_token", ["token"])
    .index("by_link", ["linkId"]),

  // QR codes dinâmicos (o mesmo link serve para o QR e para a tag NFC)
  links: defineTable({
    slug: v.string(),
    destinationUrl: v.string(),
    active: v.boolean(),
    scans: v.number(),
  }).index("by_slug", ["slug"]),
});
