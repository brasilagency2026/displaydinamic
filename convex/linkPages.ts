import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

const linksValidator = v.object({
  site: v.optional(v.string()),
  whatsapp: v.optional(v.string()),
  instagram: v.optional(v.string()),
  facebook: v.optional(v.string()),
  tiktok: v.optional(v.string()),
  googleReview: v.optional(v.string()),
  pix: v.optional(v.string()),
  email: v.optional(v.string()),
  youtube: v.optional(v.string()),
  agendamento: v.optional(v.string()),
});

function randomString(length: number): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function crc16(s: string): string {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
    }
  }
  return c.toString(16).toUpperCase().padStart(4, "0");
}

function readTlv(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  while (i < s.length) {
    const id = s.slice(i, i + 2);
    const len = parseInt(s.slice(i + 2, i + 4), 10);
    if (!Number.isInteger(len) || len < 0 || i + 4 + len > s.length) {
      throw new Error("TLV inválido");
    }
    out[id] = s.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return out;
}

function isValidPixPayload(payload: string): boolean {
  if (!payload.startsWith("000201") || payload.length < 24 || payload.length > 512) {
    return false;
  }
  try {
    const body = payload.slice(0, -4);
    const given = payload.slice(-4);
    if (crc16(body) !== given) return false;
    const fields = readTlv(payload);
    if (!fields["26"]) return false;
    const sub26 = readTlv(fields["26"]);
    return sub26["00"]?.toLowerCase() === "br.gov.bcb.pix" && Boolean(sub26["01"]);
  } catch {
    return false;
  }
}

function normalizeHttpUrl(input: string, label: string): string {
  const trimmed = input.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new Error(`${label}: informe um link válido.`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`${label}: informe um link HTTP ou HTTPS.`);
  }
  return url.toString();
}

function normalizeWhatsappDigits(raw: string, hasPlus: boolean): string {
  const digits = raw.replace(/\D/g, "");
  if (hasPlus) return digits;
  if (digits.startsWith("0") && (digits.length === 11 || digits.length === 12)) {
    return `55${digits.slice(1)}`;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

function normalizeWhatsapp(input: string): string {
  const value = input.trim();
  if (/^(https?:\/\/)?(www\.)?(wa\.me|api\.whatsapp\.com|whatsapp\.com)\//i.test(value)) {
    const url = new URL(normalizeHttpUrl(value, "WhatsApp"));
    const host = url.hostname.toLowerCase();
    const rawPhone = host.endsWith("wa.me")
      ? url.pathname.replace(/^\/+|\/+$/g, "")
      : url.searchParams.get("phone") ?? "";
    const digits = normalizeWhatsappDigits(rawPhone, rawPhone.trim().startsWith("+"));
    if (digits.length < 10 || digits.length > 15) {
      throw new Error("WhatsApp: confira o número com DDD (ex.: (11) 99999-9999).");
    }
    return `https://wa.me/${digits}`;
  }
  const digits = normalizeWhatsappDigits(value, value.startsWith("+"));
  if (digits.length < 10 || digits.length > 15) {
    throw new Error("WhatsApp: informe o número com DDD (ex.: (11) 99999-9999).");
  }
  return `https://wa.me/${digits}`;
}

function normalizeSocialHandleOrUrl(
  input: string,
  platform: "instagram" | "facebook" | "tiktok" | "youtube",
): string {
  const value = input.trim();
  const config = {
    instagram: {
      label: "Instagram",
      hosts: [
        "instagram.com",
        "www.instagram.com",
        "m.instagram.com",
        "instagr.am",
        "www.instagr.am",
        "ig.me",
      ],
      pattern: /^[A-Za-z0-9._]{1,30}$/,
      toUrl: (id: string) => `https://www.instagram.com/${id}/`,
    },
    facebook: {
      label: "Facebook",
      hosts: ["facebook.com", "www.facebook.com", "m.facebook.com", "fb.com", "www.fb.com"],
      pattern: /^[A-Za-z0-9.]{3,100}$/,
      toUrl: (id: string) => `https://www.facebook.com/${id}`,
    },
    tiktok: {
      label: "TikTok",
      hosts: ["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com"],
      pattern: /^[A-Za-z0-9._]{2,24}$/,
      toUrl: (id: string) => `https://www.tiktok.com/@${id}`,
    },
    youtube: {
      label: "YouTube",
      hosts: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be"],
      pattern: /^[A-Za-z0-9._-]{3,30}$/,
      toUrl: (id: string) => `https://www.youtube.com/@${id}`,
    },
  }[platform];

  const looksLikeUrl =
    /^https?:\/\//i.test(value) ||
    new RegExp(`^(www\\.)?(${config.hosts.map((h) => h.replace(/\./g, "\\.")).join("|")})(/|$|\\?)`, "i").test(value);

  if (looksLikeUrl) {
    const url = new URL(normalizeHttpUrl(value, config.label));
    if (!config.hosts.includes(url.hostname.toLowerCase()) || url.pathname === "/") {
      throw new Error(`${config.label}: o link deve apontar para o perfil ou página.`);
    }
    return url.toString();
  }

  const handle = value.replace(/^@/, "").replace(/^\/+/, "");
  if (platform === "facebook" && /^share\/[A-Za-z0-9._-]+\/?$/i.test(handle)) {
    return `https://www.facebook.com/${handle}`;
  }
  if (!config.pattern.test(handle)) {
    throw new Error(`${config.label}: informe um @usuário válido ou o link completo.`);
  }
  return config.toUrl(handle);
}

function normalizeEmail(input: string): string {
  const email = input.trim().replace(/^mailto:/i, "").toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) {
    throw new Error("E-mail: informe um endereço de e-mail válido.");
  }
  return email;
}

function normalizeAgendamento(input: string): string {
  const value = input.trim();
  let rawSlug = value;

  if (/^https?:\/\//i.test(value) || /^(www\.)?displayja\.com\.br\//i.test(value)) {
    const url = new URL(normalizeHttpUrl(value, "Agendamento"));
    const host = url.hostname.toLowerCase();
    const isDisplayJa =
      host === "displayja.com.br" ||
      host === "www.displayja.com.br" ||
      host === "localhost";
    const match = /^\/agendar\/([a-z0-9-]+)\/?$/i.exec(url.pathname);
    if (!isDisplayJa || !match) {
      throw new Error(
        "Agendamento: apenas o serviço de agendamento do DisplayJá é válido.",
      );
    }
    rawSlug = match[1];
  } else if (/^\/agendar\//i.test(value)) {
    rawSlug = value.replace(/^\/agendar\//i, "");
  }

  const slug = rawSlug
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length < 3 || slug.length > 50) {
    throw new Error(
      "Agendamento: informe o slug ou link da sua agenda no DisplayJá (mín. 3 caracteres).",
    );
  }
  return `/agendar/${slug}`;
}

function normalizeLinks(raw: {
  site?: string;
  whatsapp?: string;
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  googleReview?: string;
  pix?: string;
  email?: string;
  youtube?: string;
  agendamento?: string;
}) {
  const site = raw.site?.trim() ? normalizeHttpUrl(raw.site, "Site") : undefined;
  const whatsapp = raw.whatsapp?.trim() ? normalizeWhatsapp(raw.whatsapp) : undefined;
  const instagram = raw.instagram?.trim()
    ? normalizeSocialHandleOrUrl(raw.instagram, "instagram")
    : undefined;
  const facebook = raw.facebook?.trim()
    ? normalizeSocialHandleOrUrl(raw.facebook, "facebook")
    : undefined;
  const tiktok = raw.tiktok?.trim()
    ? normalizeSocialHandleOrUrl(raw.tiktok, "tiktok")
    : undefined;
  const googleReview = raw.googleReview?.trim()
    ? normalizeHttpUrl(raw.googleReview, "Avaliação Google")
    : undefined;
  const pixRaw = raw.pix?.trim();
  const pix = pixRaw
    ? pixRaw.startsWith("000201")
      ? (() => {
          if (!isValidPixPayload(pixRaw)) throw new Error("Pagamento Pix: código Pix inválido.");
          return pixRaw;
        })()
      : normalizeHttpUrl(pixRaw, "Pagamento Pix")
    : undefined;
  const email = raw.email?.trim() ? normalizeEmail(raw.email) : undefined;
  const youtube = raw.youtube?.trim()
    ? normalizeSocialHandleOrUrl(raw.youtube, "youtube")
    : undefined;
  const agendamento = raw.agendamento?.trim()
    ? normalizeAgendamento(raw.agendamento)
    : undefined;

  const cleaned = {
    ...(site ? { site } : {}),
    ...(whatsapp ? { whatsapp } : {}),
    ...(instagram ? { instagram } : {}),
    ...(facebook ? { facebook } : {}),
    ...(tiktok ? { tiktok } : {}),
    ...(googleReview ? { googleReview } : {}),
    ...(pix ? { pix } : {}),
    ...(email ? { email } : {}),
    ...(youtube ? { youtube } : {}),
    ...(agendamento ? { agendamento } : {}),
  };

  if (Object.keys(cleaned).length === 0) {
    throw new Error("Informe pelo menos um canal de comunicação.");
  }
  return cleaned;
}

export const create = mutation({
  args: {
    businessName: v.string(),
    logoStorageId: v.optional(v.id("_storage")),
    links: linksValidator,
  },
  handler: async (ctx, args) => {
    const businessName = args.businessName.trim();
    if (!businessName || businessName.length > 60) {
      throw new Error("Informe o nome da empresa (até 60 caracteres).");
    }
    const links = normalizeLinks(args.links);

    let slug = randomString(6);
    while (
      await ctx.db
        .query("linkPages")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique()
    ) {
      slug = randomString(6);
    }

    const editToken = randomString(24);
    await ctx.db.insert("linkPages", {
      slug,
      editToken,
      businessName,
      logoStorageId: args.logoStorageId,
      links,
      views: 0,
      active: true,
      updatedAt: Date.now(),
    });

    return { slug, editToken };
  },
});

export const getByEditToken = query({
  args: { editToken: v.string() },
  handler: async (ctx, { editToken }) => {
    const page = await ctx.db
      .query("linkPages")
      .withIndex("by_edit_token", (q) => q.eq("editToken", editToken))
      .unique();
    if (!page) return null;
    const logoUrl = page.logoStorageId
      ? await ctx.storage.getUrl(page.logoStorageId)
      : null;
    return {
      slug: page.slug,
      editToken: page.editToken,
      businessName: page.businessName,
      logoStorageId: page.logoStorageId ?? null,
      logoUrl,
      links: page.links,
      views: page.views,
      active: page.active,
    };
  },
});

export const updateByEditToken = mutation({
  args: {
    editToken: v.string(),
    businessName: v.string(),
    logoStorageId: v.optional(v.id("_storage")),
    clearLogo: v.optional(v.boolean()),
    links: linksValidator,
  },
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("linkPages")
      .withIndex("by_edit_token", (q) => q.eq("editToken", args.editToken))
      .unique();
    if (!page) throw new Error("Página não encontrada.");

    const businessName = args.businessName.trim();
    if (!businessName || businessName.length > 60) {
      throw new Error("Informe o nome da empresa (até 60 caracteres).");
    }
    const links = normalizeLinks(args.links);

    const nextLogoId = args.clearLogo
      ? undefined
      : args.logoStorageId ?? page.logoStorageId;
    if (page.logoStorageId && page.logoStorageId !== nextLogoId) {
      await ctx.storage.delete(page.logoStorageId);
    }

    await ctx.db.patch(page._id, {
      businessName,
      logoStorageId: nextLogoId,
      links,
      updatedAt: Date.now(),
    });
    return { slug: page.slug };
  },
});

export const getPublicBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const page = await ctx.db
      .query("linkPages")
      .withIndex("by_slug", (q) => q.eq("slug", slug.toLowerCase()))
      .unique();
    if (!page || !page.active) return null;
    const logoUrl = page.logoStorageId
      ? await ctx.storage.getUrl(page.logoStorageId)
      : null;
    return {
      slug: page.slug,
      businessName: page.businessName,
      logoUrl,
      links: page.links,
    };
  },
});

export const recordView = mutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const page = await ctx.db
      .query("linkPages")
      .withIndex("by_slug", (q) => q.eq("slug", slug.toLowerCase()))
      .unique();
    if (!page || !page.active) return;
    await ctx.db.patch(page._id, { views: page.views + 1 });
  },
});
