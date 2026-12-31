import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import QRCode from "qrcode";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import CartaoDigitalFields, {
  buildCartaoPreviewLinks,
  EMPTY_CARTAO_FORM,
  validateCartaoForm,
  type CartaoDigitalFormValue,
} from "../components/CartaoDigitalFields";
import { QrSvg } from "../components/DisplayPreview";
import LinkPageCard from "../components/LinkPageCard";
import { EMPTY_PIX_FORM, pixInitialValueFromPayload } from "../components/PixFields";
import { uploadFile } from "../lib/upload";

export default function LinkPageBuilder() {
  const { editToken = "" } = useParams();
  const isEditing = Boolean(editToken);
  const navigate = useNavigate();

  const existingPage = useQuery(
    api.linkPages.getByEditToken,
    isEditing ? { editToken } : "skip",
  );
  const createLinkPage = useMutation(api.linkPages.create);
  const updateLinkPage = useMutation(api.linkPages.updateByEditToken);
  const generateUploadUrl = useMutation(api.orders.generateUploadUrl);

  const [form, setForm] = useState<CartaoDigitalFormValue>(EMPTY_CARTAO_FORM);
  const [hydratedToken, setHydratedToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<{ slug: string; editToken: string } | null>(null);

  useEffect(() => {
    if (!existingPage || hydratedToken === existingPage.editToken) return;
    setHydratedToken(existingPage.editToken);
    setForm({
      businessName: existingPage.businessName,
      logoFile: null,
      logoPreview: existingPage.logoUrl ?? null,
      clearLogo: false,
      links: existingPage.links ?? {},
      pixEnabled: Boolean(existingPage.links?.pix),
      pixForm: existingPage.links?.pix
        ? pixInitialValueFromPayload(existingPage.links.pix, {
            name: existingPage.businessName,
          })
        : EMPTY_PIX_FORM,
    });
    setSavedResult({ slug: existingPage.slug, editToken: existingPage.editToken });
  }, [existingPage, hydratedToken]);

  const previewLinks = useMemo(() => buildCartaoPreviewLinks(form), [form]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setStatus(null);

    const validation = validateCartaoForm(form);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    setSaving(true);
    try {
      let uploadedLogoId: Id<"_storage"> | undefined;
      if (form.logoFile) {
        const uploadUrl = await generateUploadUrl();
        uploadedLogoId = await uploadFile(uploadUrl, form.logoFile);
      }

      if (isEditing && existingPage) {
        const result = await updateLinkPage({
          editToken: existingPage.editToken,
          businessName: validation.businessName,
          logoStorageId: uploadedLogoId,
          clearLogo: form.clearLogo && !uploadedLogoId ? true : undefined,
          links: validation.links,
        });
        setForm((current) => ({ ...current, logoFile: null }));
        setSavedResult({ slug: result.slug, editToken: existingPage.editToken });
        setStatus("Página atualizada com sucesso.");
      } else {
        const created = await createLinkPage({
          businessName: validation.businessName,
          logoStorageId: uploadedLogoId,
          links: validation.links,
        });
        setForm((current) => ({ ...current, logoFile: null }));
        setSavedResult(created);
        setStatus("Página criada! Seu QR Code já está pronto.");
        navigate(`/cartao/editar/${created.editToken}`, { replace: true });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.replace(/^.*Uncaught Error: /s, "").split("\n")[0]
          : "Não foi possível salvar a página.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function copyText(text: string, okMessage: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(okMessage);
    } catch {
      setError("Não foi possível copiar automaticamente. Copie o link manualmente.");
    }
  }

  async function downloadPng(publicUrl: string, slug: string) {
    try {
      const dataUrl = await QRCode.toDataURL(publicUrl, {
        errorCorrectionLevel: "M",
        width: 1200,
        margin: 4,
      });
      const response = await fetch(dataUrl);
      if (!response.ok) throw new Error("Falha ao gerar PNG.");
      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = `cartao-${slug}.png`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao baixar PNG.");
    }
  }

  function downloadSvg(slug: string) {
    const svgEl = document.getElementById("link-page-qr");
    if (!svgEl) return;
    const cloned = svgEl.cloneNode(true) as SVGSVGElement;
    cloned.setAttribute("width", "1200");
    cloned.setAttribute("height", "1200");
    const blob = new Blob([new XMLSerializer().serializeToString(cloned)], {
      type: "image/svg+xml;charset=utf-8",
    });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = `cartao-${slug}.svg`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  if (isEditing && existingPage === undefined) {
    return (
      <section className="container">
        <p>Carregando página…</p>
      </section>
    );
  }

  if (isEditing && existingPage === null) {
    return (
      <section className="container narrow">
        <h1>Página não encontrada</h1>
        <p>Confira o link de edição ou crie uma nova página de links.</p>
        <Link className="btn" to="/cartao">
          Criar nova página
        </Link>
      </section>
    );
  }

  const publicUrl = savedResult
    ? `${window.location.origin}/p/${savedResult.slug}`
    : "";
  const editUrl = savedResult
    ? `${window.location.origin}/cartao/editar/${savedResult.editToken}`
    : "";

  return (
    <section className="container customize">
      <form className="form" onSubmit={onSubmit}>
        <h1>{isEditing ? "Editar Cartão Digital" : "Criar Cartão Digital com QR Code"}</h1>
        <p className="notice">
          O serviço de Cartão Digital é gratuito exclusivamente para clientes que adquiriram um
          display em acrílico com a funcionalidade Cartão Digital.
        </p>
        <p className="hint">
          Personalize o cabeçalho com o nome e o logo da sua empresa e adicione os canais
          de comunicação desejados. Apenas os canais preenchidos serão exibidos.
        </p>

        <fieldset>
          <legend>Dados do Cartão Digital</legend>
          <CartaoDigitalFields
            value={form}
            onChange={setForm}
            onError={setError}
            disabled={saving}
          />
        </fieldset>

        {error && <p className="error">{error}</p>}
        {status && <p className="notice">{status}</p>}

        <button className="btn" type="submit" disabled={saving}>
          {saving
            ? "Salvando…"
            : isEditing
              ? "Salvar alterações"
              : "Criar página e gerar QR Code"}
        </button>

        {savedResult && (
          <fieldset>
            <legend>QR Code e links da sua página</legend>
            {existingPage && (
              <p className="hint">
                Visualizações registradas: <strong>{existingPage.views}</strong>
              </p>
            )}
            <div className="qr-box">
              <svg
                id="link-page-qr"
                viewBox="0 0 43 43"
                xmlns="http://www.w3.org/2000/svg"
                width={160}
                height={160}
                role="img"
                aria-label="QR Code do cartão digital"
              >
                <rect width={43} height={43} fill="#ffffff" />
                <QrSvg value={publicUrl} x={5} y={5} size={33} color="#000000" />
              </svg>
              <div>
                <p className="hint">Link público (codificado no QR Code):</p>
                <p>
                  <a href={publicUrl} target="_blank" rel="noreferrer">
                    {publicUrl}
                  </a>
                </p>
                <div className="qr-actions">
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => void downloadPng(publicUrl, savedResult.slug)}
                  >
                    Baixar QR (PNG)
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => downloadSvg(savedResult.slug)}
                  >
                    Baixar QR (SVG)
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => void copyText(publicUrl, "Link público copiado!")}
                  >
                    Copiar link
                  </button>
                </div>
              </div>
            </div>
            <p className="hint">
              Link privado para editar depois (guarde este endereço):{" "}
              <code>{editUrl}</code>
            </p>
            <button
              type="button"
              className="btn secondary"
              onClick={() => void copyText(editUrl, "Link de edição copiado!")}
            >
              Copiar link de edição
            </button>
          </fieldset>
        )}
      </form>

      <aside className="customize-preview">
        <div className="sticky link-preview-sticky">
          <p className="hint">Prévia em tempo real</p>
          <LinkPageCard
            businessName={form.businessName}
            logoUrl={form.logoPreview}
            links={previewLinks}
            previewMode
          />
        </div>
      </aside>
    </section>
  );
}
