import type { VercelRequest, VercelResponse } from "@vercel/node";
import { clearAdminSession, isSameOrigin, noStore } from "./_admin.js";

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

  clearAdminSession(res);
  res.status(204).end();
}
