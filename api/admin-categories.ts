import type { VercelRequest, VercelResponse } from "@vercel/node";
import { api, convexClient, serverSecret } from "./_convex.js";
import { isSameOrigin, noStore, requireAdmin } from "./_admin.js";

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

type CategoryInput = {
  categoryId?: string;
  name?: string;
  linkTypes?: string[];
};

function parseCategory(body: unknown): CategoryInput | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const data = body as Record<string, unknown>;
  if (
    typeof data.name !== "string" ||
    !Array.isArray(data.linkTypes) ||
    !data.linkTypes.every((type) => typeof type === "string" && LINK_TYPES.has(type))
  ) {
    return null;
  }
  return {
    categoryId: typeof data.categoryId === "string" ? data.categoryId : undefined,
    name: data.name.trim(),
    linkTypes: data.linkTypes as string[],
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method ?? "")) {
    res.status(405).json({ error: "Método não permitido." });
    return;
  }
  if (req.method !== "GET" && !isSameOrigin(req)) {
    res.status(403).json({ error: "Origine non autorisée." });
    return;
  }

  try {
    if (!requireAdmin(req, res)) return;
    const secret = serverSecret();
    const client = convexClient();

    if (req.method === "GET") {
      res.status(200).json(await client.query(api.categories.listAdmin, { secret }));
      return;
    }

    if (req.method === "DELETE") {
      const body = req.body as unknown;
      const categoryId =
        body && typeof body === "object" && !Array.isArray(body)
          ? (body as Record<string, unknown>).categoryId
          : undefined;
      if (typeof categoryId !== "string" || !categoryId) {
        res.status(400).json({ error: "Identifiant de catégorie invalide." });
        return;
      }
      const result = await client.mutation(api.categories.deleteAdmin, {
        secret,
        categoryId,
      });
      if (!result.deleted) {
        res.status(404).json({ error: "Catégorie introuvable." });
        return;
      }
      res.status(200).json({ ok: true });
      return;
    }

    const input = parseCategory(req.body);
    if (
      !input ||
      !input.name ||
      input.name.length > 60 ||
      !input.linkTypes ||
      input.linkTypes.length === 0
    ) {
      res.status(400).json({ error: "Indiquez un nom et au moins un type de lien." });
      return;
    }

    if (req.method === "POST") {
      const id = await client.mutation(api.categories.createAdmin, {
        secret,
        name: input.name,
        linkTypes: input.linkTypes,
      });
      res.status(201).json({ id });
      return;
    }

    if (!input.categoryId) {
      res.status(400).json({ error: "Identifiant de catégorie invalide." });
      return;
    }
    await client.mutation(api.categories.updateAdmin, {
      secret,
      categoryId: input.categoryId,
      name: input.name,
      linkTypes: input.linkTypes,
    });
    res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Admin categories request failed", error);
    res.status(500).json({ error: "Impossible de sauvegarder les catégories." });
  }
}
