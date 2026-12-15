import type { VercelRequest, VercelResponse } from "@vercel/node";
import { api, convexClient, serverSecret } from "./_convex.js";
import { isSameOrigin, noStore } from "./_admin.js";

const DESTINATION_TYPES = [
  "url",
  "whatsapp",
  "instagram",
  "youtube",
  "facebook",
  "tiktok",
  "mercadolivre_payment",
  "pix",
  "wifi",
] as const;

type DestinationType = (typeof DESTINATION_TYPES)[number];
type WifiSecurity = "WPA" | "WEP" | "nopass";

function isDestinationType(value: unknown): value is DestinationType {
  return typeof value === "string" &&
    (DESTINATION_TYPES as readonly string[]).includes(value);
}

function parseWifiConfig(value: unknown): {
  ssid: string;
  security: WifiSecurity;
  password?: string;
  hidden: boolean;
  showPassword: boolean;
  captivePortalUrl?: string;
} | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.ssid !== "string" ||
    !["WPA", "WEP", "nopass"].includes(String(raw.security)) ||
    typeof raw.hidden !== "boolean" ||
    typeof raw.showPassword !== "boolean"
  ) {
    return null;
  }
  return {
    ssid: raw.ssid,
    security: raw.security as WifiSecurity,
    password: typeof raw.password === "string" ? raw.password : undefined,
    hidden: raw.hidden,
    showPassword: raw.showPassword,
    captivePortalUrl:
      typeof raw.captivePortalUrl === "string" ? raw.captivePortalUrl : undefined,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (req.method !== "POST") {
    res.status(405).json({ error: "Método não permitido." });
    return;
  }
  if (!isSameOrigin(req)) {
    res.status(403).json({ error: "Origine non autorisée." });
    return;
  }
  const body = req.body as unknown;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({ error: "Informe o tipo e o destino do link." });
    return;
  }
  const { destinationType, destination, wifiConfig } = body as Record<string, unknown>;
  if (!isDestinationType(destinationType)) {
    res.status(400).json({ error: "Tipo de destino inválido." });
    return;
  }

  let parsedWifi = undefined;
  let safeDestination = "";
  if (destinationType === "wifi") {
    parsedWifi = parseWifiConfig(wifiConfig);
    if (!parsedWifi) {
      res.status(400).json({ error: "Dados de Wi-Fi inválidos." });
      return;
    }
  } else {
    if (
      typeof destination !== "string" ||
      !destination.trim() ||
      destination.length > 2000
    ) {
      res.status(400).json({ error: "Tipo de destino ou endereço inválido." });
      return;
    }
    safeDestination = destination;
  }

  try {
    const result = await convexClient().mutation(api.orders.createDemoRedirect, {
      secret: serverSecret(),
      destinationType,
      destination: safeDestination,
      ...(parsedWifi ? { wifiConfig: parsedWifi } : {}),
    });
    res.status(200).json(result);
  } catch (error) {
    console.error("Demo redirect update failed", error);
    res.status(400).json({
      error: error instanceof Error ? error.message : "Não foi possível atualizar o destino.",
    });
  }
}
