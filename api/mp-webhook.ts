import type { VercelRequest, VercelResponse } from "@vercel/node";
import { api, convexClient, serverSecret } from "./_convex.js";

// A notificação só serve de aviso: a order é sempre reconsultada no Mercado Pago.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const accessToken = process.env.MP_ACCESS_TOKEN;
  if (!accessToken) {
    res.status(500).end();
    return;
  }

  const body = (req.body ?? {}) as { type?: string; data?: { id?: string | number } };
  const type = String(body.type ?? req.query.type ?? req.query.topic ?? "").toLowerCase();
  const orderId = String(body.data?.id ?? req.query["data.id"] ?? req.query.id ?? "");

  if (!["order", "orders"].includes(type) || !orderId) {
    res.status(200).end();
    return;
  }

  try {
    const mpResponse = await fetch(
      `https://api.mercadopago.com/v1/orders/${encodeURIComponent(orderId)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!mpResponse.ok) {
      res.status(502).end(); // o Mercado Pago tenta de novo
      return;
    }
    const paymentOrder = (await mpResponse.json()) as {
      status?: string;
      external_reference?: string;
      total_paid_amount?: string | number;
      currency?: string;
      transactions?: {
        payments?: Array<{ id?: string; status?: string }>;
      };
    };
    const paidAmount = Number(paymentOrder.total_paid_amount);
    const paymentId = paymentOrder.transactions?.payments?.find(
      (payment) => payment.status === "processed" && payment.id,
    )?.id;

    if (
      paymentOrder.status === "processed" &&
      paymentOrder.external_reference &&
      paymentOrder.currency === "BRL" &&
      Number.isFinite(paidAmount) &&
      paymentId
    ) {
      await convexClient().mutation(api.orders.markPaid, {
        secret: serverSecret(),
        orderId: paymentOrder.external_reference,
        paymentId,
        paidCents: Math.round(paidAmount * 100),
      });
    }
    res.status(200).end();
  } catch (err) {
    console.error(err);
    res.status(500).end();
  }
}
