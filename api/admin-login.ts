import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  ADMIN_EMAIL,
  configuredAdminPassword,
  isSameOrigin,
  noStore,
  passwordsMatch,
  setAdminSession,
} from "./_admin.js";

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

  const expectedPassword = configuredAdminPassword();
  if (!expectedPassword) {
    res.status(503).json({ error: "A senha do administrador ainda não foi configurada." });
    return;
  }

  const body = req.body as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (
    email !== ADMIN_EMAIL ||
    password.length > 512 ||
    !passwordsMatch(password, expectedPassword)
  ) {
    res.status(401).json({ error: "E-mail ou senha incorretos." });
    return;
  }

  try {
    setAdminSession(res);
    res.status(204).end();
  } catch (error) {
    console.error("Admin login session error", error);
    res.status(500).json({ error: "Não foi possível iniciar a sessão." });
  }
}
