import type { VercelRequest, VercelResponse } from "@vercel/node";
import { ADMIN_EMAIL, hasAdminSession, noStore } from "./_admin.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (req.method !== "GET") {
    res.status(405).json({ error: "Método não permitido." });
    return;
  }

  try {
    if (!hasAdminSession(req)) {
      res.status(401).json({ error: "Sessão administrativa inválida ou expirada." });
      return;
    }
    res.status(200).json({ email: ADMIN_EMAIL });
  } catch (error) {
    console.error("Admin session verification error", error);
    res.status(500).json({ error: "Não foi possível verificar a sessão." });
  }
}
