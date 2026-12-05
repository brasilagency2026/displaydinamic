import { mutation, query } from "./_generated/server";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("designs").collect();
    return all.filter((d) => d.active);
  },
});

const SEED = [
  {
    key: "classico",
    name: "Clássico",
    description: "Cartão limpo com QR centralizado e sua logo no topo.",
    category: "Restaurante",
    priceCents: 4900,
    nfcExtraCents: 1500,
  },
  {
    key: "faixa",
    name: "Faixa",
    description: "Faixa de cor lateral, ótimo para balcões e mesas.",
    category: "Loja",
    priceCents: 5400,
    nfcExtraCents: 1500,
  },
  {
    key: "foodtruck",
    name: "Foodtruck",
    description: "Visual vibrante e chamada grande para pedir pelo celular.",
    category: "Foodtruck",
    priceCents: 5900,
    nfcExtraCents: 1500,
  },
  {
    key: "minimal",
    name: "Minimal",
    description: "Fundo claro, tipografia discreta e QR em destaque.",
    category: "Café",
    priceCents: 4500,
    nfcExtraCents: 1500,
  },
  {
    key: "evento",
    name: "Evento",
    description: "Moldura escura com destaque para o título do evento.",
    category: "Evento",
    priceCents: 6200,
    nfcExtraCents: 1500,
  },
  {
    key: "tag-nfc",
    name: "Toque e Escaneie",
    description: "Ícone de toque NFC ao lado do QR para dupla leitura.",
    category: "Loja",
    priceCents: 6500,
    nfcExtraCents: 0,
  },
];

// Rode uma vez: npx convex run designs:seed
export const seed = mutation({
  args: {},
  handler: async (ctx) => {
    let created = 0;
    for (const d of SEED) {
      const existing = await ctx.db
        .query("designs")
        .withIndex("by_key", (q) => q.eq("key", d.key))
        .unique();
      if (!existing) {
        await ctx.db.insert("designs", { ...d, active: true });
        created++;
      }
    }
    return { created };
  },
});
