import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";

export const api = anyApi;

export function convexClient(): ConvexHttpClient {
  const url = process.env.CONVEX_URL ?? process.env.VITE_CONVEX_URL;
  if (!url) throw new Error("CONVEX_URL não configurada");
  return new ConvexHttpClient(url);
}

export function serverSecret(): string {
  const secret = process.env.SERVER_SECRET;
  if (!secret) throw new Error("SERVER_SECRET não configurado");
  return secret;
}
