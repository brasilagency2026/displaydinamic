import type { VercelRequest, VercelResponse } from "@vercel/node";
import QRCode from "qrcode";
import { api, convexClient, serverSecret } from "../_convex.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parsePixFields(payload: string): {
  name: string;
  city: string;
  amount: string;
  txid: string;
} {
  const fields: Record<string, string> = {};
  let i = 0;
  while (i + 4 <= payload.length) {
    const id = payload.slice(i, i + 2);
    const len = parseInt(payload.slice(i + 2, i + 4), 10);
    if (!Number.isInteger(len) || len < 0 || i + 4 + len > payload.length) break;
    fields[id] = payload.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  let txid = "";
  const extra = fields["62"] ?? "";
  let j = 0;
  while (j + 4 <= extra.length) {
    const id = extra.slice(j, j + 2);
    const len = parseInt(extra.slice(j + 2, j + 4), 10);
    if (!Number.isInteger(len) || len < 0 || j + 4 + len > extra.length) break;
    if (id === "05") txid = extra.slice(j + 4, j + 4 + len);
    j += 4 + len;
  }
  return {
    name: fields["59"] ?? "PIX",
    city: fields["60"] ?? "",
    amount: fields["54"] ?? "",
    txid: txid && txid !== "***" ? txid : "",
  };
}

function formatPixAmount(amount: string): string {
  const parsed = Number(amount);
  if (!Number.isFinite(parsed) || parsed <= 0) return "";
  return parsed.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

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
      if (destination.startsWith("/wifi/")) {
        res.redirect(302, destination);
        return;
      }
      if (destination.startsWith("000201")) {
        const info = parsePixFields(destination);
        const amountLabel = info.amount ? formatPixAmount(info.amount) : "";
        const qrSvg = await QRCode.toString(destination, {
          type: "svg",
          errorCorrectionLevel: "M",
          margin: 4,
          color: { dark: "#000000", light: "#FFFFFF" },
        });
        const safeCode = escapeHtml(destination);
        res
          .status(200)
          .setHeader("Content-Type", "text/html; charset=utf-8")
          .send(
            `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pagamento Pix — ${escapeHtml(info.name)}</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#f7f7f5;color:#111;margin:0;padding:24px;display:grid;place-items:center;min-height:100vh;box-sizing:border-box}main{background:#fff;border:1px solid #e2e2dc;border-radius:16px;padding:24px;max-width:420px;width:100%;box-sizing:border-box;text-align:center;display:grid;gap:14px}h1{margin:0;font-size:1.35rem}p{margin:0;color:#444;line-height:1.45}.qr{background:#fff;padding:8px;border-radius:12px;border:1px solid #e2e2dc;max-width:240px;margin:0 auto}.qr svg{display:block;width:100%;height:auto}.meta{font-weight:600;color:#111}textarea{width:100%;box-sizing:border-box;font-family:ui-monospace,monospace;font-size:.82rem;padding:10px;border:1px solid #d4d4cc;border-radius:10px;resize:none;background:#fafaf8;color:#111}button{background:#111;color:#fff;border:0;border-radius:10px;padding:12px 16px;font:600 1rem/1 system-ui,sans-serif;cursor:pointer}button:active{opacity:.85}.hint{font-size:.85rem;color:#666}</style></head><body><main><h1>Pagamento Pix</h1><p class="meta">${escapeHtml(info.name)}${info.city ? ` · ${escapeHtml(info.city)}` : ""}${amountLabel ? ` · ${escapeHtml(amountLabel)}` : ""}</p>${info.txid ? `<p class="hint">Identificador: ${escapeHtml(info.txid)}</p>` : ""}<div class="qr">${qrSvg}</div><label for="pix-code" class="hint">Pix copia e cola</label><textarea id="pix-code" rows="4" readonly>${safeCode}</textarea><button type="button" id="copy-btn">Copiar código Pix</button><p id="copy-status" class="hint">Abra o app do seu banco, escolha Pix → Pix Copia e Cola e cole o código acima.</p></main><script>const btn=document.getElementById('copy-btn');const box=document.getElementById('pix-code');const status=document.getElementById('copy-status');btn.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(box.value);status.textContent='Código Pix copiado!';}catch{box.focus();box.select();status.textContent='Código selecionado — copie manualmente.';}});</script></body></html>`,
          );
        return;
      }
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
