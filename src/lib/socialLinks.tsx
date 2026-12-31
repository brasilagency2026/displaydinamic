import type { ReactNode } from "react";

export type SocialChannelKey =
  | "site"
  | "whatsapp"
  | "instagram"
  | "facebook"
  | "tiktok"
  | "googleReview"
  | "pix"
  | "email"
  | "youtube"
  | "agendamento";

export type LinkPageLinks = Partial<Record<SocialChannelKey, string>>;

export type SocialChannelMeta = {
  key: SocialChannelKey;
  label: string;
  buttonLabel: string;
  placeholder: string;
  className: string;
  icon: ReactNode;
};

export const SOCIAL_CHANNELS: SocialChannelMeta[] = [
  {
    key: "site",
    label: "Site",
    buttonLabel: "Visitar Site",
    placeholder: "https://suaempresa.com.br",
    className: "social-btn-site",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <ellipse cx="12" cy="12" rx="4.2" ry="9.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M3 12h18M4.5 7.5h15M4.5 16.5h15" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    ),
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    buttonLabel: "Chamar no WhatsApp",
    placeholder: "(11) 99999-9999 ou +55 11 99999-9999",
    className: "social-btn-whatsapp",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12.04 2a9.9 9.9 0 0 0-8.5 15l-1.1 4.02 4.12-1.08A9.93 9.93 0 1 0 12.04 2Zm5.78 14.07c-.24.68-1.42 1.3-1.95 1.38-.5.08-1.14.11-1.84-.11-.42-.14-.97-.32-1.66-.62-2.92-1.26-4.82-4.2-4.96-4.4-.15-.2-1.18-1.57-1.18-3 0-1.42.75-2.12 1.01-2.41.27-.29.58-.36.77-.36h.56c.18 0 .42-.07.66.5.24.59.82 2.04.89 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.18.29.78 1.29 1.67 2.09 1.15 1.02 2.11 1.34 2.41 1.49.3.15.47.12.64-.07.18-.2.74-.87.94-1.16.2-.29.4-.24.67-.14.27.1 1.72.81 2.02.96.29.15.49.22.56.34.07.12.07.7-.17 1.38Z"
        />
      </svg>
    ),
  },
  {
    key: "instagram",
    label: "Instagram",
    buttonLabel: "Seguir no Instagram",
    placeholder: "@suaempresa ou instagram.com/suaempresa",
    className: "social-btn-instagram",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="17.4" cy="6.6" r="1.3" fill="currentColor" />
      </svg>
    ),
  },
  {
    key: "facebook",
    label: "Facebook",
    buttonLabel: "Curtir no Facebook",
    placeholder: "suapagina ou facebook.com/suapagina",
    className: "social-btn-facebook",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.33-.04-1.56-.14-2.86-.14-2.72 0-4.64 1.66-4.64 4.7v2.8H7v4h3V22h4v-8.5Z"
        />
      </svg>
    ),
  },
  {
    key: "tiktok",
    label: "TikTok",
    buttonLabel: "Seguir no TikTok",
    placeholder: "@suaempresa ou tiktok.com/@suaempresa",
    className: "social-btn-tiktok",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.59 2.59 0 0 1-2.6-2.5 2.59 2.59 0 0 1 3.38-2.47V9.77a5.73 5.73 0 0 0-.78-.05A5.71 5.71 0 0 0 4.15 15.4 5.71 5.71 0 0 0 9.86 21a5.71 5.71 0 0 0 5.7-5.6V9.1a7.35 7.35 0 0 0 4.29 1.37V7.39a4.28 4.28 0 0 1-3.25-1.57Z"
        />
      </svg>
    ),
  },
  {
    key: "googleReview",
    label: "Avaliação Google",
    buttonLabel: "Avaliar no Google",
    placeholder: "https://g.page/r/seulink/review",
    className: "social-btn-google",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M21.8 12.23c0-.72-.06-1.41-.18-2.07H12v3.92h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.49Z"
        />
        <path
          fill="#34A853"
          d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.71-4.21H2.88v2.64A10.2 10.2 0 0 0 12 22Z"
        />
        <path
          fill="#FBBC05"
          d="M6.29 13.74a6.12 6.12 0 0 1 0-3.48V7.62H2.88a10.2 10.2 0 0 0 0 8.76l3.41-2.64Z"
        />
        <path
          fill="#EA4335"
          d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 3 14.76 2 12 2a10.2 10.2 0 0 0-9.12 5.62l3.41 2.64c.8-2.41 3.05-4.21 5.71-4.21Z"
        />
      </svg>
    ),
  },
  {
    key: "pix",
    label: "Pagamento Pix",
    buttonLabel: "Pagar com Pix",
    placeholder: "Chave Pix ou código Pix",
    className: "social-btn-pix",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M16.57 7.43a2.6 2.6 0 0 0-3.68 0l-.89.89-.89-.89a2.6 2.6 0 0 0-3.68 0L4.17 10.7a1.84 1.84 0 0 0 0 2.6l3.26 3.27a2.6 2.6 0 0 0 3.68 0l.89-.89.89.89a2.6 2.6 0 0 0 3.68 0l3.26-3.27a1.84 1.84 0 0 0 0-2.6l-3.26-3.27ZM12 13.73 10.27 12 12 10.27 13.73 12 12 13.73Z"
        />
      </svg>
    ),
  },
  {
    key: "email",
    label: "E-mail",
    buttonLabel: "Enviar E-mail",
    placeholder: "contato@suaempresa.com.br",
    className: "social-btn-email",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.9" />
        <path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    key: "youtube",
    label: "YouTube",
    buttonLabel: "Assistir no YouTube",
    placeholder: "@seucanal ou youtube.com/@seucanal",
    className: "social-btn-youtube",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.78 12 4.78 12 4.78s-5.93 0-7.64.46a2.75 2.75 0 0 0-1.94 1.95A28.7 28.7 0 0 0 2 12a28.7 28.7 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.95c1.71.46 7.64.46 7.64.46s5.93 0 7.64-.46a2.75 2.75 0 0 0 1.94-1.95A28.7 28.7 0 0 0 22 12a28.7 28.7 0 0 0-.42-4.81ZM10 15V9l5.2 3-5.2 3Z"
        />
      </svg>
    ),
  },
  {
    key: "agendamento",
    label: "Agendamento",
    buttonLabel: "Agendar Horário",
    placeholder: "Slug ou link da sua agenda no DisplayJá (ex.: barbearia-do-joao)",
    className: "social-btn-agendamento",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="4" width="18" height="17" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.9" />
        <path d="M8 2.5v3M16 2.5v3M3 9.5h18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
    ),
  },
];

export function formatChannelHref(key: SocialChannelKey, rawValue: string): string {
  const value = rawValue.trim();
  if (key === "email") {
    return value.startsWith("mailto:") ? value : `mailto:${value}`;
  }
  if (key === "whatsapp") {
    if (/^https?:\/\//i.test(value)) return value;
    const rawDigits = value.replace(/\D/g, "");
    const digits = value.startsWith("+")
      ? rawDigits
      : rawDigits.startsWith("0") && (rawDigits.length === 11 || rawDigits.length === 12)
        ? `55${rawDigits.slice(1)}`
        : rawDigits.length === 10 || rawDigits.length === 11
          ? `55${rawDigits}`
          : rawDigits;
    return `https://wa.me/${digits}`;
  }
  if (key === "instagram") {
    if (/^https?:\/\//i.test(value)) return value;
    if (/^(www\.|m\.)?(instagram\.com|instagr\.am|ig\.me)\//i.test(value)) {
      return `https://${value}`;
    }
    return `https://www.instagram.com/${value.replace(/^@/, "").replace(/^\/+/, "")}/`;
  }
  if (key === "facebook") {
    if (/^https?:\/\//i.test(value)) return value;
    if (/^(www\.)?(facebook\.com|m\.facebook\.com|fb\.com)\//i.test(value)) {
      return `https://${value}`;
    }
    return `https://www.facebook.com/${value.replace(/^@/, "").replace(/^\/+/, "")}`;
  }
  if (key === "tiktok") {
    if (/^https?:\/\//i.test(value)) return value;
    return `https://www.tiktok.com/@${value.replace(/^@/, "")}`;
  }
  if (key === "youtube") {
    if (/^https?:\/\//i.test(value)) return value;
    return `https://www.youtube.com/@${value.replace(/^@/, "")}`;
  }
  if (key === "agendamento") {
    if (/^https?:\/\//i.test(value) || value.startsWith("/")) return value;
    if (/^(www\.)?displayja\.com\.br\//i.test(value)) return `https://${value}`;
    return `/agendar/${value.replace(/^@/, "").replace(/^\/+/, "")}`;
  }
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}
