import { createHmac, timingSafeEqual } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { serverSecret } from "./_convex.js";

export const ADMIN_EMAIL = "glwebagency2@gmail.com";
const COOKIE_NAME = "displayqr_admin";
const SESSION_SECONDS = 8 * 60 * 60;

export function noStore(res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, private");
}

export function configuredAdminPassword(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  return password && password.length >= 16 ? password : null;
}

export function isSameOrigin(req: VercelRequest): boolean {
  const header = req.headers.origin;
  const origin = Array.isArray(header) ? header[0] : header;
  if (!origin) return false;

  try {
    const parsedOrigin = new URL(origin);
    const hostHeader = req.headers.host;
    const requestHost = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
    if (requestHost && parsedOrigin.host === requestHost) return true;
    if (process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1"].includes(parsedOrigin.hostname)) {
      return true;
    }
    const siteUrl = process.env.SITE_URL;
    return !!siteUrl && parsedOrigin.origin === new URL(siteUrl).origin;
  } catch {
    return false;
  }
}

function sign(payload: string): string {
  return createHmac("sha256", serverSecret()).update(payload).digest("base64url");
}

export function setAdminSession(res: VercelResponse) {
  const payload = Buffer.from(
    JSON.stringify({
      email: ADMIN_EMAIL,
      expiresAt: Math.floor(Date.now() / 1000) + SESSION_SECONDS,
    }),
  ).toString("base64url");
  const signature = sign(payload);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${payload}.${signature}; HttpOnly; SameSite=Lax; Path=/api; Max-Age=${SESSION_SECONDS}${secure}`,
  );
}

export function clearAdminSession(res: VercelResponse) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/api; Max-Age=0${secure}`,
  );
}

function getCookie(req: VercelRequest, name: string): string | null {
  const header = req.headers.cookie;
  const cookieHeader = Array.isArray(header) ? header.join(";") : header;
  if (!cookieHeader) return null;

  for (const item of cookieHeader.split(";")) {
    const [key, ...valueParts] = item.trim().split("=");
    if (key === name) return valueParts.join("=");
  }
  return null;
}

export function hasAdminSession(req: VercelRequest): boolean {
  const value = getCookie(req, COOKIE_NAME);
  if (!value) return false;

  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra) return false;

  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return false;
  }

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      email?: unknown;
      expiresAt?: unknown;
    };
    return (
      session.email === ADMIN_EMAIL &&
      typeof session.expiresAt === "number" &&
      session.expiresAt > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

export function requireAdmin(req: VercelRequest, res: VercelResponse): boolean {
  if (hasAdminSession(req)) return true;
  res.status(401).json({ error: "Sessão administrativa inválida ou expirada." });
  return false;
}

export function passwordsMatch(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  );
}
