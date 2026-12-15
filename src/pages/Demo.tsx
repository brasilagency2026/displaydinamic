import { useEffect, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import PixFields, {
  EMPTY_PIX_FORM,
  evaluatePixForm,
  type PixFormValue,
} from "../components/PixFields";
import WifiFields, { EMPTY_WIFI_FORM, type WifiFormValue } from "../components/WifiFields";
import { validateAndBuildWifiPayload } from "../lib/wifi";

const DESTINATION_OPTIONS = [
  { value: "url", label: "Link URL", hint: "Informe o endereço completo do site." },
  { value: "whatsapp", label: "WhatsApp", hint: "Informe o número com DDI e DDD, somente dígitos ou com símbolos." },
  { value: "instagram", label: "ID do Instagram", hint: "Informe o @usuário ou o link do perfil." },
  { value: "youtube", label: "Link do YouTube", hint: "Informe o endereço do vídeo ou canal." },
  { value: "facebook", label: "ID do Facebook", hint: "Informe o nome/ID da página ou o link." },
  { value: "tiktok", label: "ID do TikTok", hint: "Informe o @usuário ou o link do perfil." },
  { value: "mercadolivre_payment", label: "Link de pagamento Mercado Livre", hint: "Cole o link de pagamento Mercado Livre ou Mercado Pago." },
  { value: "pix", label: "Pagamento Pix", hint: "Informe sua chave Pix (telefone, e-mail, CPF, CNPJ ou chave aleatória)." },
  { value: "wifi", label: "Wi-Fi", hint: "Configure uma rede Wi-Fi para testar o QR Code e a página de conexão." },
] as const;

type DestinationType = (typeof DESTINATION_OPTIONS)[number]["value"];
type CreatedRedirect = { redirectUrl: string; destinationUrl: string; qrDataUrl: string };

export default function Demo() {
  const [destinationType, setDestinationType] = useState<DestinationType>("url");
  const [destination, setDestination] = useState("");
  const [pixForm, setPixForm] = useState<PixFormValue>(EMPTY_PIX_FORM);
  const [wifiForm, setWifiForm] = useState<WifiFormValue>(EMPTY_WIFI_FORM);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const redirectUrl = "https://www.displayja.com.br/q/displayjaqr";

  const selectedOption = DESTINATION_OPTIONS.find(
    (option) => option.value === destinationType,
  )!;

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(redirectUrl, {
      errorCorrectionLevel: "H",
      width: 900,
      margin: 4,
    }).then((dataUrl) => {
      if (active) setQrDataUrl(dataUrl);
    }).catch(() => {
      if (active) setError("Não foi possível gerar a imagem do QR code.");
    });
    return () => {
      active = false;
    };
  }, [redirectUrl]);

  async function createRedirect(event: FormEvent) {
    event.preventDefault();
    setError("");
    setStatus("");
    let nextDestination = destination;
    let nextWifiConfig = undefined;
    if (destinationType === "wifi") {
      const wifiResult = validateAndBuildWifiPayload(wifiForm);
      if (!wifiResult.ok) {
        setError(wifiResult.error);
        return;
      }
      nextWifiConfig = {
        ssid: wifiResult.ssid,
        security: wifiResult.security,
        password: wifiResult.security === "nopass" ? undefined : wifiResult.password,
        hidden: wifiResult.hidden,
        showPassword: wifiForm.showPassword,
        captivePortalUrl: wifiResult.captivePortalUrl,
      };
    } else if (destinationType === "pix") {
      const pixResult = evaluatePixForm(pixForm);
      if (!pixResult.ok) {
        setError(pixResult.error);
        return;
      }
      nextDestination = pixResult.payload;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/demo-redirect", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destinationType,
          destination: nextDestination,
          ...(nextWifiConfig ? { wifiConfig: nextWifiConfig } : {}),
        }),
      });
      if (!response.ok) {
        const body = (await response.json()) as { error?: unknown };
        throw new Error(
          typeof body.error === "string" ? body.error : "Não foi possível atualizar o destino.",
        );
      }
      const result = (await response.json()) as { destinationUrl: string };
      setStatus(`Destino atualizado: ${result.destinationUrl}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message.replace(/^.*Uncaught Error: /s, "").split("\n")[0]
          : "Não foi possível gerar o QR code.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyRedirectUrl() {
    try {
      await navigator.clipboard.writeText(redirectUrl);
      setStatus("Link fixo copiado.");
    } catch {
      setError("Não foi possível copiar o link. Copie-o manualmente.");
    }
  }

  function downloadQr() {
    if (!qrDataUrl) return;
    const anchor = document.createElement("a");
    anchor.href = qrDataUrl;
    anchor.download = "displayja-qr-demo.png";
    anchor.click();
  }

  return (
    <section className="container demo-page">
      <header className="demo-heading">
        <h1>Gerador de QR code fixo</h1>
        <p className="lead">
          Este QR code e seu link de redirecionamento são fixos. Escolha um destino
          abaixo para definir para onde o QR levará.
        </p>
        <p className="hint">
          O QR permanece igual; você pode alterar o destino pelo formulário sempre que
          precisar.
        </p>
        <p className="notice">
          Este QR é compartilhado: cada atualização altera o destino para todos que
          utilizam este mesmo código.
        </p>
      </header>

      <div className="demo-layout">
        <form className="form demo-form" onSubmit={createRedirect}>
          <label>
            Tipo de destino
            <select
              value={destinationType}
              onChange={(event) => {
                setDestinationType(event.target.value as DestinationType);
                setError("");
                setStatus("");
              }}
            >
              {DESTINATION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          {destinationType === "wifi" ? (
            <WifiFields value={wifiForm} onChange={setWifiForm} disabled={busy} />
          ) : destinationType === "pix" ? (
            <PixFields value={pixForm} onChange={setPixForm} disabled={busy} />
          ) : (
            <label>
              {selectedOption.label}
              <input
                required
                type="text"
                maxLength={2000}
                value={destination}
                onChange={(event) => {
                  setDestination(event.target.value);
                  setError("");
                  setStatus("");
                }}
                placeholder={
                  destinationType === "whatsapp"
                    ? "+55 11 99999-9999"
                    : destinationType === "instagram"
                      ? "@seuperfil"
                      : destinationType === "facebook"
                        ? "minhapagina"
                        : destinationType === "tiktok"
                          ? "@seuperfil"
                          : destinationType === "mercadolivre_payment"
                            ? "https://mpago.la/..."
                            : "https://..."
                }
              />
            </label>
          )}
          <p className="hint">{selectedOption.hint}</p>
          {error && <p className="error">{error}</p>}
          <button
            className="btn"
            type="submit"
            disabled={
              busy ||
              (destinationType === "wifi"
                ? !wifiForm.ssid.trim()
                : destinationType === "pix"
                  ? !pixForm.key.trim()
                  : !destination.trim())
            }
          >
            {busy ? "Atualizando destino…" : "Atualizar destino do QR"}
          </button>
        </form>

        <section className="demo-result" aria-live="polite">
          <h2>QR code permanente</h2>
          {qrDataUrl ? (
            <img className="demo-qr" src={qrDataUrl} alt="QR code fixo DisplayJá" />
          ) : (
            <p>Gerando QR code…</p>
          )}
          <p>
            <strong>Link fixo de redirecionamento</strong>
            <a href={redirectUrl} target="_blank" rel="noreferrer">{redirectUrl}</a>
          </p>
          {status && <p className="notice">{status}</p>}
          {destinationType === "wifi" && (
            <p className="hint">
              Página de conexão Wi-Fi de demonstração:{" "}
              <a href="/wifi/displayjaqr" target="_blank" rel="noreferrer">
                /wifi/displayjaqr
              </a>
            </p>
          )}
          <div className="demo-actions">
            <button className="btn" type="button" onClick={downloadQr} disabled={!qrDataUrl}>
              Baixar QR code PNG
            </button>
            <button className="btn secondary" type="button" onClick={() => void copyRedirectUrl()}>
              Copiar link fixo
            </button>
          </div>
        </section>
      </div>
    </section>
  );
}
