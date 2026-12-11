import type { VercelRequest, VercelResponse } from "@vercel/node";
import { api, convexClient, serverSecret } from "./_convex.js";
import { isSameOrigin, noStore, requireAdmin } from "./_admin.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (req.method !== "POST") {
    res.status(405).json({ error: "Método não permitido." });
    return;
  }
  if (!isSameOrigin(req)) {
    res.status(403).json({ error: "Origem não autorizada." });
    return;
  }

  try {
    if (!requireAdmin(req, res)) return;
    const uploadUrl = await convexClient().mutation(
      api.designs.generateImageUploadUrlAdmin,
      { secret: serverSecret() },
    );
    res.status(200).json({ uploadUrl });
  } catch (error) {
    console.error("Admin image upload URL request failed", error);
    res.status(500).json({ error: "Impossible de préparer l’envoi de l’image." });
  }
}
