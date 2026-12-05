import type { VercelRequest, VercelResponse } from "@vercel/node";
import { api, convexClient, serverSecret } from "./_convex.js";

// Webhook do Mercado Pago. A notificação só serve de aviso: o pagamento é
// sempre reconsultado na API do Mercado Pago com o nosso token antes de confirmar.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const accessToken = process.env.MP_ACCESS_TOKEN;
  if (!accessToken) {
    res.status(500).end();
    return;
  }

  const body = (req.body ?? {}) as { type?: string; data?: { id?: string | number } };
  const type = String(body.type ?? req.query.type ?? req.query.topic ?? "");
  const paymentId = String(body.data?.id ?? req.query["data.id"] ?? req.query.id ?? "");

  if (type !== "payment" || !/^\d+$/.test(paymentId)) {
    res.status(200).end(); // ignora outros eventos
    return;
  }

  try {
    const mpResponse = await fetch(
      `https://api.mercadopago.com/v1/payments/${paymentId}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!mpResponse.ok) {
      res.status(502).end(); // o Mercado Pago tenta de novo
      return;
    }
    const payment = (await mpResponse.json()) as {
      status?: string;
      external_reference?: string;
      transaction_amount?: number;
      currency_id?: string;
    };

    if (
      payment.status === "approved" &&
      payment.external_reference &&
      payment.currency_id === "BRL" &&
      typeof payment.transaction_amount === "number"
    ) {
      await convexClient().mutation(api.orders.markPaid, {
        secret: serverSecret(),
        orderId: payment.external_reference,
        paymentId,
        paidCents: Math.round(payment.transaction_amount * 100),
      });
    }
    res.status(200).end();
  } catch (err) {
    console.error(err);
    res.status(500).end();
  }
}
