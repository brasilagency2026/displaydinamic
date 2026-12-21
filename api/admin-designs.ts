import type { VercelRequest, VercelResponse } from "@vercel/node";
import { api, convexClient, serverSecret } from "./_convex.js";
import { isSameOrigin, noStore, requireAdmin } from "./_admin.js";

const TEMPLATES = new Set(["classico", "faixa", "foodtruck", "minimal", "evento", "tag-nfc", "hotel-wifi"]);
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

type DesignInput = {
  key?: string;
  designId?: string;
  name?: string;
  description?: string;
  longDescription?: string;
  category?: string;
  priceCents?: number;
  template?: string;
  imageStorageId?: string;
  imageStorageIds?: string[];
  imageLinkTypes?: string[];
  imageAltTexts?: string[];
  galleryImageStorageIds?: string[];
  galleryImageAltTexts?: string[];
  active?: boolean;
};

const MAX_IMAGE_ALT_LENGTH = 200;

function parseAltTextArray(value: unknown): string[] | undefined | null {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    return null;
  }
  const normalized = value.map((item) => item.trim());
  if (normalized.some((item) => item.length > MAX_IMAGE_ALT_LENGTH)) {
    return null;
  }
  return normalized;
}

function parseDesign(body: unknown): DesignInput | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const data = body as Record<string, unknown>;
  if (
    data.imageStorageIds !== undefined &&
    (!Array.isArray(data.imageStorageIds) ||
      !data.imageStorageIds.every((id) => typeof id === "string"))
  ) {
    return null;
  }
  if (
    data.imageLinkTypes !== undefined &&
    (!Array.isArray(data.imageLinkTypes) ||
      !data.imageLinkTypes.every(
        (type) => typeof type === "string" && LINK_TYPES.has(type),
      ))
  ) {
    return null;
  }
  if (
    data.galleryImageStorageIds !== undefined &&
    (!Array.isArray(data.galleryImageStorageIds) ||
      !data.galleryImageStorageIds.every((id) => typeof id === "string"))
  ) {
    return null;
  }
  const imageAltTexts = parseAltTextArray(data.imageAltTexts);
  const galleryImageAltTexts = parseAltTextArray(data.galleryImageAltTexts);
  if (imageAltTexts === null || galleryImageAltTexts === null) {
    return null;
  }
  const priceCents =
    typeof data.priceCents === "number"
      ? data.priceCents
      : typeof data.priceCents === "string" && data.priceCents.trim()
        ? Number(data.priceCents)
        : NaN;

  return {
    key: typeof data.key === "string" ? data.key.trim().toLowerCase() : undefined,
    designId: typeof data.designId === "string" ? data.designId : undefined,
    name: typeof data.name === "string" ? data.name.trim() : undefined,
    description: typeof data.description === "string" ? data.description.trim() : undefined,
    longDescription:
      typeof data.longDescription === "string" ? data.longDescription.trim() : undefined,
    category: typeof data.category === "string" ? data.category.trim() : undefined,
    priceCents,
    template: typeof data.template === "string" ? data.template : undefined,
    imageStorageId:
      typeof data.imageStorageId === "string" ? data.imageStorageId : undefined,
    imageStorageIds: Array.isArray(data.imageStorageIds)
      ? data.imageStorageIds as string[]
      : undefined,
    imageLinkTypes: Array.isArray(data.imageLinkTypes)
      ? data.imageLinkTypes as string[]
      : undefined,
    imageAltTexts,
    galleryImageStorageIds: Array.isArray(data.galleryImageStorageIds)
      ? data.galleryImageStorageIds as string[]
      : undefined,
    galleryImageAltTexts,
    active: typeof data.active === "boolean" ? data.active : undefined,
  };
}

function validFields(input: DesignInput, maxLongDescription = 700): boolean {
  const productImageCount = input.imageStorageIds?.length ?? (input.imageStorageId ? 1 : 0);
  const galleryImageCount = input.galleryImageStorageIds?.length ?? 0;
  return (
    !!input.name &&
    input.name.length <= 60 &&
    !!input.description &&
    input.description.length <= 240 &&
    !!input.longDescription &&
    input.longDescription.length <= maxLongDescription &&
    !!input.category &&
    input.category.length <= 40 &&
    Number.isSafeInteger(input.priceCents) &&
    (input.priceCents ?? 0) > 0 &&
    !!input.template &&
    TEMPLATES.has(input.template) &&
    (productImageCount === 0 || input.imageLinkTypes?.length === productImageCount) &&
    (input.imageAltTexts === undefined || input.imageAltTexts.length === productImageCount) &&
    (input.galleryImageAltTexts === undefined ||
      input.galleryImageAltTexts.length === galleryImageCount)
  );
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method ?? "")) {
    res.status(405).json({ error: "Método não permitido." });
    return;
  }
  if (req.method !== "GET" && !isSameOrigin(req)) {
    res.status(403).json({ error: "Origem não autorizada." });
    return;
  }

  try {
    if (!requireAdmin(req, res)) return;

    const secret = serverSecret();
    if (req.method === "GET") {
      const designs = await convexClient().query(api.designs.adminList, { secret });
      res.status(200).json(designs);
      return;
    }

    if (req.method === "DELETE") {
      const body = req.body as unknown;
      const designId =
        body && typeof body === "object" && !Array.isArray(body)
          ? (body as Record<string, unknown>).designId
          : undefined;
      if (typeof designId !== "string" || !designId) {
        res.status(400).json({ error: "Identifiant du modèle invalide." });
        return;
      }

      const result = await convexClient().mutation(api.designs.deleteAdmin, {
        secret,
        designId,
      });
      if (!result.deleted) {
        res.status(404).json({ error: "Modèle introuvable." });
        return;
      }
      res.status(200).json({ ok: true, archived: result.archived });
      return;
    }

    const input = parseDesign(req.body);
    if (!input || !validFields(input, req.method === "PATCH" ? 1200 : 700)) {
      res.status(400).json({ error: "Confira os dados do modelo." });
      return;
    }

    if (req.method === "POST") {
      if (
        !input.key ||
        input.key.length > 40 ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.key)
      ) {
        res.status(400).json({ error: "A chave deve usar letras minúsculas, números e hífens." });
        return;
      }
      const id = await convexClient().mutation(api.designs.createAdmin, {
        secret,
        key: input.key,
        name: input.name!,
        description: input.description!,
        longDescription: input.longDescription!,
        category: input.category!,
        priceCents: input.priceCents!,
        template: input.template!,
        ...(input.imageStorageIds
          ? { imageStorageIds: input.imageStorageIds }
          : input.imageStorageId
            ? { imageStorageId: input.imageStorageId }
            : {}),
        ...(input.imageLinkTypes ? { imageLinkTypes: input.imageLinkTypes } : {}),
        ...(input.imageAltTexts ? { imageAltTexts: input.imageAltTexts } : {}),
        ...(input.galleryImageStorageIds
          ? { galleryImageStorageIds: input.galleryImageStorageIds }
          : {}),
        ...(input.galleryImageAltTexts
          ? { galleryImageAltTexts: input.galleryImageAltTexts }
          : {}),
      });
      res.status(201).json({ id });
      return;
    }

    if (!input.designId || typeof input.active !== "boolean") {
      res.status(400).json({ error: "Identificador ou situação inválida." });
      return;
    }
    await convexClient().mutation(api.designs.updateAdmin, {
      secret,
      designId: input.designId,
      name: input.name!,
      description: input.description!,
      longDescription: input.longDescription!,
      category: input.category!,
      priceCents: input.priceCents!,
      template: input.template!,
      ...(input.imageStorageIds
        ? { imageStorageIds: input.imageStorageIds }
        : input.imageStorageId
          ? { imageStorageId: input.imageStorageId }
          : {}),
      ...(input.imageLinkTypes ? { imageLinkTypes: input.imageLinkTypes } : {}),
      ...(input.imageAltTexts ? { imageAltTexts: input.imageAltTexts } : {}),
      ...(input.galleryImageStorageIds
        ? { galleryImageStorageIds: input.galleryImageStorageIds }
        : {}),
      ...(input.galleryImageAltTexts
        ? { galleryImageAltTexts: input.galleryImageAltTexts }
        : {}),
      active: input.active,
    });
    res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Admin designs request failed", error);
    res.status(500).json({ error: "Não foi possível salvar os modelos." });
  }
}
