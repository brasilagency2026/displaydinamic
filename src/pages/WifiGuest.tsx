import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { QrSvg } from "../components/DisplayPreview";

export default function WifiGuest() {
  const { slug = "" } = useParams();
  const normalizedSlug = slug.trim().toLowerCase();
  const wifi = useQuery(
    api.orders.getPublicWifiBySlug,
    normalizedSlug ? { slug: normalizedSlug } : "skip",
  );
  const recordScan = useMutation(api.orders.recordWifiScan);
  const recordedRef = useRef<string>("");
  const [copiedPassword, setCopiedPassword] = useState(false);

  useEffect(() => {
    if (!wifi || wifi.status !== "active" || !normalizedSlug) return;
    if (recordedRef.current === normalizedSlug) return;
    recordedRef.current = normalizedSlug;
    void recordScan({ slug: normalizedSlug }).catch(() => {
      // Non-blocking analytics increment.
    });
  }, [wifi, normalizedSlug, recordScan]);

  if (!normalizedSlug || wifi === undefined) {
    return (
      <section className="container narrow">
        <p>Carregando informações da rede Wi-Fi…</p>
      </section>
    );
  }

  if (wifi.status !== "active") {
    return (
      <section className="container narrow wifi-guest-wrap">
        <article className="wifi-guest-card">
          <h1>Wi-Fi indisponível</h1>
          <p>
            Esta página de conexão Wi-Fi está desativada ou o link foi atualizado pelo
            estabelecimento.
          </p>
          <p className="hint">
            Solicite o novo QR Code ou o acesso à rede na recepção.
          </p>
        </article>
      </section>
    );
  }

  async function copyPassword() {
    if (!wifi || wifi.status !== "active" || !wifi.password) return;
    try {
      await navigator.clipboard.writeText(wifi.password);
      setCopiedPassword(true);
      window.setTimeout(() => setCopiedPassword(false), 3000);
    } catch {
      setCopiedPassword(false);
    }
  }

  return (
    <section className="container narrow wifi-guest-wrap">
      <article className="wifi-guest-card">
        {wifi.logoUrl && (
          <img
            className="wifi-guest-logo"
            src={wifi.logoUrl}
            alt={wifi.businessName ? `Logo de ${wifi.businessName}` : "Logo do estabelecimento"}
          />
        )}
        {wifi.businessName && <p className="wifi-guest-brand">{wifi.businessName}</p>}
        <h1>Conecte-se ao Wi-Fi</h1>
        <p className="hint">
          Abra a câmera do celular e aponte para o QR Code, ou aproxime seu celular da
          etiqueta NFC.
        </p>

        <div className="wifi-guest-qr">
          <svg
            viewBox="0 0 45 45"
            xmlns="http://www.w3.org/2000/svg"
            width={240}
            height={240}
            role="img"
            aria-label={`QR Code para conectar à rede Wi-Fi ${wifi.ssid}`}
          >
            <rect width={45} height={45} fill="#ffffff" />
            <QrSvg value={wifi.qrPayload} x={6} y={6} size={33} color="#000000" />
          </svg>
        </div>

        <div className="wifi-guest-credentials">
          <div>
            <span className="hint">Rede (SSID)</span>
            <strong className="wifi-ssid">{wifi.ssid}</strong>
          </div>
          {wifi.security === "nopass" ? (
            <p className="hint">Rede aberta (sem senha).</p>
          ) : wifi.showPassword && wifi.password ? (
            <div className="wifi-guest-password">
              <div>
                <span className="hint">Senha</span>
                <code className="pix-payload">{wifi.password}</code>
              </div>
              <button
                type="button"
                className="btn secondary"
                onClick={() => void copyPassword()}
              >
                {copiedPassword ? "Senha copiada" : "Copiar senha"}
              </button>
            </div>
          ) : (
            <p className="hint">
              A senha é aplicada automaticamente pelo QR Code quando compatível.
            </p>
          )}
        </div>

        <div className="wifi-guest-instructions">
          <p>
            <strong>Se a conexão não iniciar automaticamente:</strong> selecione a rede{" "}
            <strong>{wifi.ssid}</strong> nas configurações de Wi-Fi do seu aparelho
            (iPhone ou Android).
          </p>
          <p className="hint">
            A conexão automática depende da compatibilidade do aparelho.
          </p>
          <p className="hint">
            Se solicitado, conclua o acesso na página de autenticação do hotel.
          </p>
          {wifi.captivePortalUrl && (
            <p>
              <a
                className="btn secondary"
                href={wifi.captivePortalUrl}
                target="_blank"
                rel="noreferrer"
              >
                Abrir portal de acesso
              </a>
            </p>
          )}
        </div>
      </article>
    </section>
  );
}
