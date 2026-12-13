import type { VercelRequest, VercelResponse } from "@vercel/node";
import { api, convexClient, serverSecret } from "./_convex.js";
import { isSameOrigin, noStore } from "./_admin.js";

const DESTINATION_TYPES = [
  "url",
  "whatsapp",
  "instagram",
  "youtube",
  "facebook",
  "tiktok",
  "mercadolivre_payment",
  "pix",
] as const;

type DestinationType = (typeof DESTINATION_TYPES)[number];

function isDestinationType(value: unknown): value is DestinationType {
  return typeof value === "string" &&
    (DESTINATION_TYPES as readonly string[]).includes(value);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (req.method !== "POST") {
    res.status(405).json({ error: "Método não permitido." });
    return;
  }
  if (!isSameOrigin(req)) {
    res.status(403).json({ error: "Origine non autorisée." });
    return;
  }
  const body = req.body as unknown;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({ error: "Informe o tipo e o destino do link." });
    return;
  }
  const { destinationType, destination } = body as Record<string, unknown>;
  if (
    !isDestinationType(destinationType) ||
    typeof destination !== "string" ||
    !destination.trim() ||
    destination.length > 2000
  ) {
    res.status(400).json({ error: "Tipo de destino ou endereço inválido." });
    return;
  }

  try {
    const result = await convexClient().mutation(api.orders.createDemoRedirect, {
      secret: serverSecret(),
      destinationType,
      destination,
    });
    res.status(200).json(result);
  } catch (error) {
    console.error("Demo redirect update failed", error);
    res.status(400).json({
      error: error instanceof Error ? error.message : "Não foi possível atualizar o destino.",
    });
  }
}
