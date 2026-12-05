import type { VercelRequest, VercelResponse } from "@vercel/node";
import { api, convexClient, serverSecret } from "./_convex.js";

// Cria a preferência de pagamento (Checkout Pro) no Mercado Pago
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Método não permitido" });
    return;
  }

  const { orderId, token } = (req.body ?? {}) as {
    orderId?: string;
    token?: string;
  };
  const accessToken = process.env.MP_ACCESS_TOKEN;
  const siteUrl = (process.env.SITE_URL ?? "").replace(/\/$/, "");
  if (!orderId || !token || !accessToken || !siteUrl) {
    res.status(400).json({ error: "Requisição ou configuração incompleta" });
    return;
  }

  try {
    const convex = convexClient();
    const order = (await convex.query(api.orders.getForPayment, {
      secret: serverSecret(),
      orderId,
    })) as {
      token: string;
      email: string;
      totalCents: number;
      quantity: number;
      designKey: string;
      status: string;
    } | null;

    if (!order || order.token !== token) {
      res.status(404).json({ error: "Pedido não encontrado" });
      return;
    }
    if (order.status !== "aguardando_pagamento") {
      res.status(409).json({ error: "Pedido já pago ou encerrado" });
      return;
    }

    const mpResponse = await fetch(
      "https://api.mercadopago.com/checkout/preferences",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          items: [
            {
              id: orderId,
              title: `Display QR/NFC (${order.quantity}x)`,
              quantity: 1,
              currency_id: "BRL",
              unit_price: order.totalCents / 100,
            },
          ],
          payer: { email: order.email },
          external_reference: orderId,
          back_urls: {
            success: `${siteUrl}/pedido/${order.token}`,
            pending: `${siteUrl}/pedido/${order.token}`,
            failure: `${siteUrl}/pedido/${order.token}`,
          },
          auto_return: "approved",
          notification_url: `${siteUrl}/api/mp-webhook`,
        }),
      },
    );

    const preference = (await mpResponse.json()) as {
      id?: string;
      init_point?: string;
      message?: string;
    };
    if (!mpResponse.ok || !preference.init_point || !preference.id) {
      console.error("Erro Mercado Pago", preference);
      res.status(502).json({ error: "Não foi possível iniciar o pagamento" });
      return;
    }

    await convex.mutation(api.orders.attachPreference, {
      secret: serverSecret(),
      orderId,
      preferenceId: preference.id,
    });

    res.status(200).json({ initPoint: preference.init_point });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro interno" });
  }
}
