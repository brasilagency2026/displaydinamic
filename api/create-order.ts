import { createHash } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { api, convexClient, serverSecret } from "./_convex.js";

function idempotencyKeyFor(orderId: string): string {
  const digest = createHash("sha256").update(`displayqr:${orderId}`).digest();
  digest[6] = (digest[6] & 0x0f) | 0x50;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = digest.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function amountInBrl(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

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

    const total = amountInBrl(order.totalCents);
    const orderUrl = `${siteUrl}/pedido/${order.token}`;
    const mpResponse = await fetch("https://api.mercadopago.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": idempotencyKeyFor(orderId),
      },
      body: JSON.stringify({
        type: "online",
        processing_mode: "manual",
        capture_mode: "automatic_async",
        total_amount: total,
        external_reference: orderId,
        payer: { email: order.email },
        items: [
          {
            title: `Display QR/NFC (${order.quantity}x)`,
            quantity: order.quantity,
            unit_price: amountInBrl(order.totalCents / order.quantity),
          },
        ],
        config: {
          online: {
            success_url: orderUrl,
            pending_url: orderUrl,
            failure_url: orderUrl,
            auto_return: "approved",
            callback_url: `${siteUrl}/api/mp-webhook`,
          },
        },
      }),
    });

    const paymentOrder = (await mpResponse.json()) as {
      id?: string;
      checkout_url?: string;
      message?: string;
      error?: string;
    };
    if (!mpResponse.ok || !paymentOrder.checkout_url || !paymentOrder.id) {
      console.error("Erro Mercado Pago", mpResponse.status, paymentOrder);
      res.status(502).json({ error: "Não foi possível iniciar o pagamento" });
      return;
    }

    res.status(200).json({ checkoutUrl: paymentOrder.checkout_url });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro interno" });
  }
}
