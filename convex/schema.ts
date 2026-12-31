import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Biblioteca de designs (templates de display)
  designs: defineTable({
    key: v.string(), // chave do template visual no front-end
    name: v.string(),
    description: v.string(),
    longDescription: v.optional(v.string()),
    category: v.string(), // ex.: "Restaurante", "Foodtruck", "Loja", "Evento"
    priceCents: v.number(), // preço unitário em centavos de real
    nfcExtraCents: v.number(), // campo legado; o NFC está incluído no preço
    template: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    imageStorageIds: v.optional(v.array(v.id("_storage"))),
    imageLinkTypes: v.optional(v.array(v.string())),
    imageAltTexts: v.optional(v.array(v.string())),
    galleryImageStorageIds: v.optional(v.array(v.id("_storage"))),
    galleryImageAltTexts: v.optional(v.array(v.string())),
    active: v.boolean(),
    archived: v.optional(v.boolean()),
  }).index("by_key", ["key"]),

  businessCategories: defineTable({
    name: v.string(),
    linkTypes: v.array(v.string()),
  }).index("by_name", ["name"]),

  // Pedidos de display
  orders: defineTable({
    token: v.string(), // link mágico do cliente
    designKey: v.string(),
    designTemplate: v.optional(v.string()),
    selectedDesignImageStorageId: v.optional(v.id("_storage")),
    customerName: v.string(),
    customerDocumentType: v.optional(
      v.union(v.literal("CPF"), v.literal("CNPJ")),
    ),
    customerDocument: v.optional(v.string()),
    email: v.string(),
    phone: v.optional(v.string()),
    businessName: v.string(),
    businessCategory: v.optional(v.string()),
    destinationType: v.optional(v.string()),
    cartaoSlug: v.optional(v.string()),
    cartaoEditToken: v.optional(v.string()),
    personalizationNotes: v.optional(v.string()),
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

  // Configurações de Wi-Fi para hóspedes/clientes (credenciais isoladas da listagem pública)
  wifiConfigs: defineTable({
    linkId: v.id("links"),
    ssid: v.string(),
    security: v.union(v.literal("WPA"), v.literal("WEP"), v.literal("nopass")),
    password: v.optional(v.string()),
    hidden: v.boolean(),
    showPassword: v.boolean(),
    captivePortalUrl: v.optional(v.string()),
    enabled: v.boolean(),
    updatedAt: v.number(),
  }).index("by_link", ["linkId"]),

  // Páginas públicas de links / cartão digital com QR Code
  linkPages: defineTable({
    slug: v.string(),
    editToken: v.string(),
    businessName: v.string(),
    logoStorageId: v.optional(v.id("_storage")),
    links: v.object({
      site: v.optional(v.string()),
      whatsapp: v.optional(v.string()),
      instagram: v.optional(v.string()),
      facebook: v.optional(v.string()),
      tiktok: v.optional(v.string()),
      googleReview: v.optional(v.string()),
      pix: v.optional(v.string()),
      email: v.optional(v.string()),
      youtube: v.optional(v.string()),
      agendamento: v.optional(v.string()),
    }),
    views: v.number(),
    active: v.boolean(),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_edit_token", ["editToken"]),

  // Prestadores de serviço (autenticados via Clerk) para agendamento online
  providers: defineTable({
    tokenIdentifier: v.string(),
    slug: v.string(),
    businessName: v.string(),
    description: v.optional(v.string()),
    whatsappNumber: v.string(),
    slotDurationMinutes: v.number(),
    active: v.boolean(),
    updatedAt: v.number(),
  })
    .index("by_token_identifier", ["tokenIdentifier"])
    .index("by_slug", ["slug"]),

  // Serviços oferecidos por cada prestador
  bookingServices: defineTable({
    providerId: v.id("providers"),
    name: v.string(),
    durationMinutes: v.number(),
    priceCents: v.optional(v.number()),
    active: v.boolean(),
  }).index("by_provider", ["providerId"]),

  // Regras semanais de disponibilidade (0 = Domingo .. 6 = Sábado)
  availabilityRules: defineTable({
    providerId: v.id("providers"),
    dayOfWeek: v.number(),
    enabled: v.boolean(),
    startTime: v.string(),
    endTime: v.string(),
    breakStart: v.optional(v.string()),
    breakEnd: v.optional(v.string()),
  }).index("by_provider_and_day", ["providerId", "dayOfWeek"]),

  // Datas bloqueadas / exceções de agenda
  availabilityExceptions: defineTable({
    providerId: v.id("providers"),
    date: v.string(),
    closed: v.boolean(),
    note: v.optional(v.string()),
  }).index("by_provider_and_date", ["providerId", "date"]),

  // Agendamentos realizados pelos clientes (confirmados via WhatsApp)
  appointments: defineTable({
    providerId: v.id("providers"),
    serviceId: v.optional(v.id("bookingServices")),
    serviceName: v.string(),
    date: v.string(),
    startTime: v.string(),
    endTime: v.string(),
    customerName: v.string(),
    customerWhatsapp: v.string(),
    notes: v.optional(v.string()),
    status: v.union(
      v.literal("pendente"),
      v.literal("confirmado"),
      v.literal("cancelado"),
      v.literal("concluido"),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_provider_and_date", ["providerId", "date"])
    .index("by_provider_and_status", ["providerId", "status"]),
});
