import type { VercelRequest, VercelResponse } from "@vercel/node";
import { api, convexClient, serverSecret } from "./_convex.js";
import { isSameOrigin, noStore, requireAdmin } from "./_admin.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (!["GET", "DELETE"].includes(req.method ?? "")) {
    res.status(405).json({ error: "Método não permitido." });
    return;
  }
  if (req.method === "DELETE" && !isSameOrigin(req)) {
    res.status(403).json({ error: "Origine non autorisée." });
    return;
  }
  try {
    if (!requireAdmin(req, res)) return;

    if (req.method === "DELETE") {
      const body = req.body as unknown;
      const orderId =
        body && typeof body === "object" && !Array.isArray(body)
          ? (body as Record<string, unknown>).orderId
          : undefined;
      if (typeof orderId !== "string" || !orderId) {
        res.status(400).json({ error: "Identifiant de commande invalide." });
        return;
      }

      const result = await convexClient().mutation(api.orders.deleteAdmin, {
        secret: serverSecret(),
        orderId,
      });
      if (!result.deleted) {
        res.status(404).json({ error: "Commande introuvable." });
        return;
      }
      res.status(200).json({ ok: true });
      return;
    }

    const wifiQrOrderId = req.query.wifiQrOrderId;
    if (typeof wifiQrOrderId === "string" && wifiQrOrderId) {
      const wifiQr = await convexClient().query(api.orders.getWifiQrForAdmin, {
        secret: serverSecret(),
        orderId: wifiQrOrderId,
      });
      if (!wifiQr) {
        res.status(404).json({ error: "Configuração Wi-Fi não encontrada." });
        return;
      }
      res.status(200).json(wifiQr);
      return;
    }

    const cursorValue = req.query.cursor;
    const cursor = typeof cursorValue === "string" && cursorValue ? cursorValue : null;
    const result = await convexClient().query(api.orders.listAdmin, {
      secret: serverSecret(),
      paginationOpts: { numItems: 40, cursor },
    });
    res.status(200).json(result);
  } catch (error) {
    console.error("Admin orders query failed", error);
    res.status(500).json({ error: "Não foi possível carregar os pedidos." });
  }
}
