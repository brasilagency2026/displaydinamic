import type { VercelRequest, VercelResponse } from "@vercel/node";
import { api, convexClient, serverSecret } from "../_convex.js";

// QR dinâmico / NFC: /q/:slug -> redireciona para o destino atual (e conta o acesso)
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const slug = String(req.query.slug ?? "").toLowerCase();
  res.setHeader("Cache-Control", "no-store");

  try {
    if (!/^[a-z0-9]{4,16}$/.test(slug)) throw new Error("slug inválido");
    const destination = (await convexClient().mutation(api.orders.resolveSlug, {
      secret: serverSecret(),
      slug,
    })) as string | null;

    if (destination) {
      res.redirect(302, destination);
      return;
    }
  } catch (err) {
    console.error("Erro no redirecionamento do QR", err);
  }

  res
    .status(404)
    .setHeader("Content-Type", "text/html; charset=utf-8")
    .send(
      `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link indisponível</title><body style="font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:24px"><div><h1>Link indisponível</h1><p>Este QR code não está mais ativo.</p></div></body></html>`,
    );
}
