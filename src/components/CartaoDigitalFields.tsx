import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import LinkPageCard from "./LinkPageCard";
import PixFields, {
  EMPTY_PIX_FORM,
  evaluatePixForm,
  type PixFormValue,
} from "./PixFields";
import {
  SOCIAL_CHANNELS,
  type LinkPageLinks,
  type SocialChannelKey,
} from "../lib/socialLinks";
import { IMAGE_ACCEPT, LOGO_TYPES, validateFile } from "../lib/upload";

export type CartaoDigitalFormValue = {
  businessName: string;
  logoFile: File | null;
  logoPreview: string | null;
  clearLogo: boolean;
  links: LinkPageLinks;
  pixEnabled: boolean;
  pixForm: PixFormValue;
};

export const EMPTY_CARTAO_FORM: CartaoDigitalFormValue = {
  businessName: "",
  logoFile: null,
  logoPreview: null,
  clearLogo: false,
  links: {},
  pixEnabled: false,
  pixForm: EMPTY_PIX_FORM,
};

export function buildCartaoPreviewLinks(value: CartaoDigitalFormValue): LinkPageLinks {
  const next: LinkPageLinks = { ...value.links };
  if (value.pixEnabled) {
    const pixResult = evaluatePixForm(value.pixForm, {
      name: value.businessName,
    });
    if (pixResult.ok) next.pix = pixResult.payload;
    else delete next.pix;
  } else {
    delete next.pix;
  }
  return next;
}

export function validateCartaoForm(
  value: CartaoDigitalFormValue,
):
  | { ok: true; businessName: string; links: LinkPageLinks }
  | { ok: false; error: string } {
  const businessName = value.businessName.trim();
  if (!businessName || businessName.length > 60) {
    return { ok: false, error: "Informe o nome da empresa para o Cartão Digital." };
  }

  let pixValue: string | undefined;
  if (value.pixEnabled) {
    const pixResult = evaluatePixForm(value.pixForm, { name: businessName });
    if (!pixResult.ok) {
      return { ok: false, error: pixResult.error };
    }
    pixValue = pixResult.payload;
  }

  const links: LinkPageLinks = {
    site: value.links.site?.trim() || undefined,
    whatsapp: value.links.whatsapp?.trim() || undefined,
    instagram: value.links.instagram?.trim() || undefined,
    facebook: value.links.facebook?.trim() || undefined,
    tiktok: value.links.tiktok?.trim() || undefined,
    googleReview: value.links.googleReview?.trim() || undefined,
    pix: pixValue,
    email: value.links.email?.trim() || undefined,
    youtube: value.links.youtube?.trim() || undefined,
    agendamento: value.links.agendamento?.trim() || undefined,
  };

  if (!Object.values(links).some(Boolean)) {
    return {
      ok: false,
      error: "Preencha pelo menos um canal de comunicação do Cartão Digital.",
    };
  }

  return { ok: true, businessName, links };
}

export default function CartaoDigitalFields({
  value,
  onChange,
  onError,
  disabled,
  showInlinePreview = false,
}: {
  value: CartaoDigitalFormValue;
  onChange: (next: CartaoDigitalFormValue) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
  showInlinePreview?: boolean;
}) {
  useEffect(() => {
    const preview = value.logoPreview;
    if (!preview || !preview.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(preview);
  }, [value.logoPreview]);

  const previewLinks = useMemo(() => buildCartaoPreviewLinks(value), [value]);

  function onLogoChange(file: File | undefined) {
    if (!file) return;
    const problem = validateFile(file, LOGO_TYPES, 5);
    if (problem) {
      onError?.(problem);
      return;
    }
    onChange({
      ...value,
      logoFile: file,
      logoPreview: URL.createObjectURL(file),
      clearLogo: false,
    });
  }

  function removeLogo() {
    onChange({
      ...value,
      logoFile: null,
      logoPreview: null,
      clearLogo: true,
    });
  }

  function updateChannel(key: SocialChannelKey, raw: string) {
    onChange({
      ...value,
      links: { ...value.links, [key]: raw },
    });
  }

  return (
    <div className="pix-fields">
      <label>
        Nome da empresa (cabeçalho do Cartão Digital)
        <input
          required
          type="text"
          maxLength={60}
          disabled={disabled}
          value={value.businessName}
          onChange={(event) =>
            onChange({ ...value, businessName: event.target.value })
          }
          placeholder="Ex.: Café da Praça"
        />
      </label>

      <label>
        Logo da empresa (opcional — PNG, JPG, WEBP, AVIF ou SVG, até 5 MB)
        <input
          type="file"
          accept={IMAGE_ACCEPT}
          disabled={disabled}
          onChange={(event) => onLogoChange(event.target.files?.[0])}
        />
      </label>

      {value.logoPreview && (
        <div className="link-builder-logo-row">
          <img src={value.logoPreview} alt="Prévia do logo" />
          <button
            type="button"
            className="btn secondary"
            disabled={disabled}
            onClick={removeLogo}
          >
            Remover logo
          </button>
        </div>
      )}

      {SOCIAL_CHANNELS.filter((channel) => channel.key !== "pix").map((channel) => (
        <label key={channel.key}>
          <span className="link-builder-label">
            <span className={`social-badge ${channel.className}`}>{channel.icon}</span>
            {channel.label}
          </span>
          <input
            type="text"
            disabled={disabled}
            inputMode={
              channel.key === "whatsapp"
                ? "tel"
                : channel.key === "email"
                  ? "email"
                  : "text"
            }
            value={value.links[channel.key] ?? ""}
            onChange={(event) => updateChannel(channel.key, event.target.value)}
            placeholder={channel.placeholder}
          />
          {channel.key === "agendamento" && (
            <span className="hint">
              Apenas o serviço de agendamento do DisplayJá é válido neste campo.{" "}
              <Link to="/agenda" target="_blank">
                Inscrever-se e criar sua agenda
              </Link>
            </span>
          )}
        </label>
      ))}

      <label className="admin-checkbox">
        <input
          type="checkbox"
          disabled={disabled}
          checked={value.pixEnabled}
          onChange={(event) =>
            onChange({ ...value, pixEnabled: event.target.checked })
          }
        />
        <span>Adicionar Pagamento Pix</span>
      </label>

      {value.pixEnabled && (
        <PixFields
          value={value.pixForm}
          onChange={(pixForm) => onChange({ ...value, pixForm })}
          fallbackName={value.businessName}
          disabled={disabled}
        />
      )}

      {showInlinePreview && (
        <div className="cartao-inline-preview">
          <p className="hint">Prévia da página que abrirá ao escanear o QR Code:</p>
          <LinkPageCard
            businessName={value.businessName}
            logoUrl={value.logoPreview}
            links={previewLinks}
            previewMode
          />
        </div>
      )}
    </div>
  );
}
