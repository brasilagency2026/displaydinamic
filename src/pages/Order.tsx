import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import QRCode from "qrcode";
import { api } from "../../convex/_generated/api";
import DisplayPreview, { QrSvg } from "../components/DisplayPreview";
import PixFields, {
  evaluatePixForm,
  pixInitialValueFromPayload,
  type PixFormValue,
} from "../components/PixFields";
import WifiFields, { EMPTY_WIFI_FORM, type WifiFormValue } from "../components/WifiFields";
import { brl, qrUrlFor, STATUS_LABEL } from "../lib/format";
import { isPixPayload } from "../lib/pix";
import { EXTRA_ACCEPT, EXTRA_TYPES, IMAGE_ACCEPT, LOGO_TYPES, uploadFile, validateFile } from "../lib/upload";
import {
  isWebNfcSupported,
  validateAndBuildWifiPayload,
  writeWifiUrlToNfcTag,
} from "../lib/wifi";

export default function Order() {
  const { token = "" } = useParams();
  const order = useQuery(api.orders.getByToken, { token });
  const generateUploadUrl = useMutation(api.orders.generateUploadUrl);
  const setLogo = useMutation(api.orders.setLogo);
  const addExtraFile = useMutation(api.orders.addExtraFile);
  const updateDestination = useMutation(api.orders.updateDestination);
  const updateWifiConfig = useMutation(api.orders.updateWifiConfig);
  const rotateWifiSlug = useMutation(api.orders.rotateWifiSlug);

  const [destination, setDestination] = useState<string | null>(null);
  const [pixForm, setPixForm] = useState<PixFormValue | null>(null);
  const [wifiForm, setWifiForm] = useState<WifiFormValue | null>(null);
  const [wifiEnabled, setWifiEnabled] = useState<boolean | null>(null);
  const [nfcStatus, setNfcStatus] = useState<string | null>(null);
  const [nfcError, setNfcError] = useState<string | null>(null);
  const [nfcBusy, setNfcBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (order === undefined) return <section className="container"><p>Carregando…</p></section>;
  if (order === null) {
    return (
      <section className="container narrow">
        <h1>Pedido não encontrado</h1>
        <p>Confira o link que enviamos para o seu e-mail.</p>
        <Link to="/">Voltar ao início</Link>
      </section>
    );
  }

  const qrUrl = qrUrlFor(order.slug);
  const currentDestination = destination ?? order.destinationUrl;
  const isWifiOrder = order.destinationType === "wifi" || Boolean(order.wifiConfig);
  const activeWifiForm: WifiFormValue =
    wifiForm ??
    (order.wifiConfig
      ? {
          ssid: order.wifiConfig.ssid,
          security: order.wifiConfig.security,
          password: order.wifiConfig.password,
          hidden: order.wifiConfig.hidden,
          showPassword: order.wifiConfig.showPassword,
          captivePortalUrl: order.wifiConfig.captivePortalUrl,
        }
      : EMPTY_WIFI_FORM);
  const activeWifiEnabled = wifiEnabled ?? order.wifiConfig?.enabled ?? true;
  const activeWifiResult = isWifiOrder
    ? validateAndBuildWifiPayload(activeWifiForm)
    : null;
  const effectiveQrValue = isWifiOrder
    ? activeWifiResult?.ok
      ? activeWifiResult.payload
      : qrUrl
    : currentDestination;
  const wifiGuestUrl = `${window.location.origin}/wifi/${order.slug}`;
  const webNfcAvailable = isWebNfcSupported();
  const isPixDestination =
    !isWifiOrder &&
    (order.destinationType === "pix" || isPixPayload(currentDestination));
  const activePixForm =
    pixForm ??
    pixInitialValueFromPayload(order.destinationUrl, {
      name: order.businessName === "Seu Negócio" ? "" : order.businessName,
    });
  const activePixResult = isPixDestination
    ? evaluatePixForm(activePixForm, {
        name: order.businessName === "Seu Negócio" ? undefined : order.businessName,
      })
    : null;

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage(success);
    } catch (err) {
      setMessage(
        err instanceof Error
          ? err.message.replace(/^.*Uncaught Error: /s, "").split("\n")[0]
          : "Algo deu errado.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function onFile(file: File | undefined, kind: "logo" | "extra") {
    if (!file) return;
    const problem = validateFile(file, kind === "logo" ? LOGO_TYPES : EXTRA_TYPES, kind === "logo" ? 5 : 15);
    if (problem) {
      setMessage(problem);
      return;
    }
    await run(async () => {
      const storageId = await uploadFile(await generateUploadUrl(), file);
      if (kind === "logo") await setLogo({ token, storageId });
      else await addExtraFile({ token, storageId });
    }, kind === "logo" ? "Logo atualizada." : "Arquivo enviado.");
  }

  async function copyPixCode() {
    try {
      await navigator.clipboard.writeText(currentDestination);
      setMessage("Código Pix copiado.");
    } catch {
      setMessage("Não foi possível copiar automaticamente. Selecione o código abaixo.");
    }
  }

  async function payNow() {
    await run(async () => {
      const response = await fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order!._id, token }),
      });
      if (!response.ok) throw new Error("Não foi possível iniciar o pagamento.");
      const { checkoutUrl } = (await response.json()) as { checkoutUrl: string };
      window.location.href = checkoutUrl;
    }, "");
  }

  async function downloadQr() {
    try {
      const dataUrl = await QRCode.toDataURL(effectiveQrValue, {
        errorCorrectionLevel: isPixDestination || isWifiOrder ? "M" : "H",
        width: 1200,
        margin: 4,
      });
      const response = await fetch(dataUrl);
      if (!response.ok) throw new Error("A criação do PNG falhou.");
      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = `qr-${order!.slug}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível gerar o QR code.");
    }
  }

  function downloadQrSvg() {
    const svgEl = document.getElementById("qr-download");
    if (!svgEl) return;
    const cloned = svgEl.cloneNode(true) as SVGSVGElement;
    cloned.setAttribute("width", "1200");
    cloned.setAttribute("height", "1200");
    const blob = new Blob([new XMLSerializer().serializeToString(cloned)], {
      type: "image/svg+xml;charset=utf-8",
    });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = `qr-${order!.slug}.svg`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  async function copyWifiNfcUrl() {
    try {
      await navigator.clipboard.writeText(wifiGuestUrl);
      setNfcError(null);
      setNfcStatus("URL da página Wi-Fi copiada.");
    } catch {
      setNfcStatus(null);
      setNfcError("Não foi possível copiar automaticamente. Copie o link exibido.");
    }
  }

  async function programWifiNfc() {
    setNfcBusy(true);
    setNfcError(null);
    setNfcStatus(null);
    try {
      await writeWifiUrlToNfcTag(wifiGuestUrl);
      setNfcStatus("Etiqueta NFC programada com sucesso.");
    } catch (err) {
      setNfcError(
        err instanceof Error ? err.message : "Não foi possível programar a etiqueta NFC.",
      );
    } finally {
      setNfcBusy(false);
    }
  }

  return (
    <section className="container customize">
      <div className="customize-preview">
        <div className="sticky">
          <DisplayPreview
            designKey={order.designTemplate ?? order.designKey}
            businessName={order.businessName}
            tagline={
              isWifiOrder && activeWifiResult?.ok
                ? activeWifiResult.ssid
                : order.tagline
            }
            callToAction={order.callToAction}
            primaryColor={order.primaryColor}
            secondaryColor={order.secondaryColor}
            logoUrl={order.logoUrl}
            qrUrl={effectiveQrValue}
            withNfc={order.withNfc}
          />
        </div>
      </div>

      <div className="form">
        <h1>Seu pedido</h1>
        <p className="status">
          <strong>{STATUS_LABEL[order.status] ?? order.status}</strong> · {order.quantity}x ·{" "}
          {brl(order.totalCents)}
        </p>
        {order.selectedDesignImageUrl && (
          <div className="ordered-product-image">
            <strong>Photo/version commandée</strong>
            <img src={order.selectedDesignImageUrl} alt="Photo du produit commandé" />
          </div>
        )}
        {order.personalizationNotes && (
          <div className="notice">
            <strong>Vos instructions de personnalisation</strong>
            <p>{order.personalizationNotes}</p>
          </div>
        )}

        {order.status === "aguardando_pagamento" && (
          <p>
            <button className="btn" onClick={payNow} disabled={busy}>
              Pagar com Mercado Pago
            </button>
          </p>
        )}
        {message && <p className="notice">{message}</p>}

        <fieldset>
          <legend>QR code e NFC</legend>
          <p>
            Acessos pela tag NFC e links de acompanhamento: <strong>{order.scans}</strong>
          </p>
          {order.cartaoSlug && order.cartaoEditToken && (
            <div className="wifi-nfc-box">
              <strong>Cartão Digital vinculado</strong>
              <div className="qr-actions">
                <a
                  className="btn secondary"
                  href={`/p/${order.cartaoSlug}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir Cartão Digital
                </a>
                <Link
                  className="btn secondary"
                  to={`/cartao/editar/${order.cartaoEditToken}`}
                >
                  Editar meu Cartão Digital
                </Link>
              </div>
            </div>
          )}
          {isWifiOrder ? (
            <>
              <WifiFields
                value={activeWifiForm}
                onChange={setWifiForm}
                disabled={busy}
              />
              <label className="admin-checkbox">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={activeWifiEnabled}
                  onChange={(event) => setWifiEnabled(event.target.checked)}
                />
                <span>Ativar página pública do hóspede e QR Code Wi-Fi</span>
              </label>
              <div className="qr-actions">
                <button
                  className="btn secondary"
                  type="button"
                  disabled={busy || !activeWifiResult?.ok}
                  onClick={() => {
                    if (!activeWifiResult?.ok) return;
                    void run(async () => {
                      await updateWifiConfig({
                        token,
                        ssid: activeWifiResult.ssid,
                        security: activeWifiResult.security,
                        password:
                          activeWifiResult.security === "nopass"
                            ? undefined
                            : activeWifiResult.password,
                        hidden: activeWifiResult.hidden,
                        showPassword: activeWifiForm.showPassword,
                        captivePortalUrl: activeWifiResult.captivePortalUrl,
                        enabled: activeWifiEnabled,
                      });
                      setWifiForm(null);
                      setWifiEnabled(null);
                    }, "Configurações de Wi-Fi salvas.");
                  }}
                >
                  Salvar Wi-Fi
                </button>
                <a
                  className="btn secondary"
                  href={`/wifi/${order.slug}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir página do hóspede
                </a>
              </div>
              <div className="wifi-nfc-box">
                <strong>Programação da etiqueta NFC</strong>
                <p className="hint">
                  URL pública do hóspede (sem senha na URL):{" "}
                  <code>{wifiGuestUrl}</code>
                </p>
                <div className="qr-actions">
                  <button
                    className="btn secondary"
                    type="button"
                    disabled={busy}
                    onClick={() => void copyWifiNfcUrl()}
                  >
                    Copiar URL NFC
                  </button>
                  {webNfcAvailable && (
                    <button
                      className="btn secondary"
                      type="button"
                      disabled={busy || nfcBusy}
                      onClick={() => void programWifiNfc()}
                    >
                      {nfcBusy ? "Aproxime a etiqueta NFC…" : "Programar NFC"}
                    </button>
                  )}
                  <button
                    className="btn secondary"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !window.confirm(
                          "Gerar um novo link NFC? O link anterior será revogado imediatamente.",
                        )
                      ) {
                        return;
                      }
                      void run(async () => {
                        await rotateWifiSlug({ token });
                        setNfcStatus("Novo link NFC gerado. Atualize suas etiquetas NFC.");
                      }, "Link público atualizado.");
                    }}
                  >
                    Revogar e gerar novo link
                  </button>
                </div>
                {!webNfcAvailable && (
                  <p className="hint">
                    Gravação direta Web NFC indisponível neste navegador. Copie a URL acima
                    e grave-a como registro URI (NDEF) em um app de gravação NFC compatível.
                  </p>
                )}
                {nfcStatus && <p className="notice">{nfcStatus}</p>}
                {nfcError && <p className="error">{nfcError}</p>}
              </div>
            </>
          ) : isPixDestination ? (
            <>
              <PixFields
                value={activePixForm}
                onChange={setPixForm}
                fallbackName={order.businessName === "Seu Negócio" ? undefined : order.businessName}
                disabled={busy}
              />
              <button
                className="btn secondary"
                type="button"
                disabled={
                  busy ||
                  !activePixResult?.ok ||
                  activePixResult.payload === order.destinationUrl
                }
                onClick={() => {
                  if (!activePixResult?.ok) return;
                  void run(async () => {
                    await updateDestination({ token, destinationUrl: activePixResult.payload });
                    setPixForm(null);
                  }, "Código Pix atualizado.");
                }}
              >
                Salvar Pix
              </button>
              <p className="hint">
                O QR code codifica o Pix copia e cola diretamente. A tag NFC abre uma página rápida para o cliente copiar o código Pix.
              </p>
            </>
          ) : (
            <>
              <label>
                Destino atual
                <input
                  type="text"
                  inputMode="url"
                  value={currentDestination}
                  onChange={(e) => setDestination(e.target.value)}
                />
              </label>
              <button
                className="btn secondary"
                disabled={busy || destination === null || destination === order.destinationUrl}
                onClick={() =>
                  run(async () => {
                    await updateDestination({ token, destinationUrl: destination ?? "" });
                    setDestination(null);
                  }, "Endereço atualizado.")
                }
              >
                Salvar destino
              </button>
              <p className="hint">
                O QR code abre diretamente o endereço acima. A tag NFC continua usando o link de acompanhamento DisplayJá.
              </p>
            </>
          )}
          <div className="qr-box">
            <svg id="qr-download" viewBox="0 0 43 43" xmlns="http://www.w3.org/2000/svg" width={160} height={160}>
              <rect width={43} height={43} fill="#ffffff" />
              <QrSvg value={effectiveQrValue} x={5} y={5} size={33} color="#000000" />
            </svg>
            <div>
              <p className="hint">
                {isWifiOrder
                  ? "QR Code Wi-Fi (a conexão automática depende da compatibilidade do aparelho):"
                  : isPixPayload(currentDestination)
                    ? "Pix copia e cola codificado no QR code:"
                    : "Endereço codificado no QR code:"}
              </p>
              {!isWifiOrder && <code className="pix-payload">{currentDestination}</code>}
              <p className="qr-actions">
                <button className="btn secondary" type="button" onClick={downloadQr}>
                  Baixar QR code (PNG)
                </button>
                <button className="btn secondary" type="button" onClick={downloadQrSvg}>
                  Baixar QR code (SVG)
                </button>
                {isWifiOrder && (
                  <button className="btn secondary" type="button" onClick={() => window.print()}>
                    Imprimir
                  </button>
                )}
                {!isWifiOrder && isPixPayload(currentDestination) && (
                  <button className="btn secondary" type="button" onClick={() => void copyPixCode()}>
                    Copiar código Pix
                  </button>
                )}
              </p>
            </div>
          </div>
          {order.withNfc && (
            <p className="hint">
              Pour une tag NFC, gravez le lien de suivi DisplayJá comme URL (NDEF) : {qrUrl}
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>Logo e artes</legend>
          <label>
            Trocar logo
            <input
              type="file"
              accept={IMAGE_ACCEPT}
              disabled={busy}
              onChange={(e) => onFile(e.target.files?.[0], "logo")}
            />
          </label>
          <label>
            Enviar outros arquivos (artes, fotos, PDF — até 15 MB cada)
            <input
              type="file"
              accept={EXTRA_ACCEPT}
              disabled={busy}
              onChange={(e) => onFile(e.target.files?.[0], "extra")}
            />
          </label>
          {order.extraFiles.length > 0 && (
            <ul className="files">
              {order.extraFiles.map((f, i) => (
                <li key={f.id}>
                  {f.url ? (
                    <a href={f.url} target="_blank" rel="noreferrer">
                      Arquivo {i + 1}
                    </a>
                  ) : (
                    `Arquivo ${i + 1}`
                  )}
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        <p className="hint">
          Guarde esta página: o link é a sua chave de acesso ao pedido.
        </p>
      </div>
    </section>
  );
}
