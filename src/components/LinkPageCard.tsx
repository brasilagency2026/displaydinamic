import { useState } from "react";
import { QrSvg } from "./DisplayPreview";
import { isPixPayload, parsePayload } from "../lib/pix";
import {
  formatChannelHref,
  SOCIAL_CHANNELS,
  type LinkPageLinks,
} from "../lib/socialLinks";

export default function LinkPageCard({
  businessName,
  logoUrl,
  links,
  previewMode = false,
}: {
  businessName: string;
  logoUrl?: string | null;
  links: LinkPageLinks;
  previewMode?: boolean;
}) {
  const [pixOpen, setPixOpen] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);

  const visibleChannels = SOCIAL_CHANNELS.filter((channel) =>
    Boolean(links[channel.key]?.trim()),
  );
  const pixValue = links.pix?.trim() ?? "";
  const pixIsBrCode = isPixPayload(pixValue);
  const pixInfo = pixIsBrCode ? parsePayload(pixValue).fields : null;

  async function copyPix() {
    if (!pixValue) return;
    try {
      await navigator.clipboard.writeText(pixValue);
      setCopiedPix(true);
      window.setTimeout(() => setCopiedPix(false), 3000);
    } catch {
      setCopiedPix(false);
    }
  }

  return (
    <article className="link-card">
      <header className="link-card-header">
        {logoUrl && (
          <img
            className="link-card-logo"
            src={logoUrl}
            alt={`Logo de ${businessName || "empresa"}`}
          />
        )}
        <h1>{businessName.trim() || "Sua Empresa"}</h1>
      </header>

      <div className="link-card-buttons">
        {visibleChannels.length === 0 ? (
          <p className="hint">
            Preencha os canais ao lado para visualizar os botões aqui.
          </p>
        ) : (
          visibleChannels.map((channel) => {
            const raw = links[channel.key]!.trim();
            if (channel.key === "pix" && pixIsBrCode) {
              return (
                <button
                  key={channel.key}
                  type="button"
                  className={`social-btn ${channel.className}`}
                  onClick={() => setPixOpen((open) => !open)}
                >
                  <span className="social-btn-icon">{channel.icon}</span>
                  <span>{channel.buttonLabel}</span>
                </button>
              );
            }
            const href = formatChannelHref(channel.key, raw);
            return (
              <a
                key={channel.key}
                className={`social-btn ${channel.className}`}
                href={previewMode ? undefined : href}
                target={channel.key === "email" ? undefined : "_blank"}
                rel={channel.key === "email" ? undefined : "noreferrer"}
                onClick={previewMode ? (event) => event.preventDefault() : undefined}
              >
                <span className="social-btn-icon">{channel.icon}</span>
                <span>{channel.buttonLabel}</span>
              </a>
            );
          })
        )}
      </div>

      {pixOpen && pixIsBrCode && (
        <div className="link-card-pix-box">
          <strong>Pagamento Pix</strong>
          {pixInfo?.["59"] && (
            <p className="hint">
              Beneficiário: <strong>{pixInfo["59"]}</strong>
              {pixInfo["54"] ? ` · R$ ${pixInfo["54"].replace(".", ",")}` : ""}
            </p>
          )}
          <div className="link-card-pix-qr">
            <svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" width={160} height={160}>
              <rect width={45} height={45} fill="#ffffff" />
              <QrSvg value={pixValue} x={6} y={6} size={33} color="#000000" />
            </svg>
          </div>
          <code className="pix-payload">{pixValue}</code>
          <button
            type="button"
            className="btn secondary"
            onClick={() => void copyPix()}
          >
            {copiedPix ? "Código Pix copiado!" : "Copiar código Pix"}
          </button>
        </div>
      )}
    </article>
  );
}
