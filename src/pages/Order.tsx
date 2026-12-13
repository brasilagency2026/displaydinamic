import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import QRCode from "qrcode";
import { api } from "../../convex/_generated/api";
import DisplayPreview, { QrSvg } from "../components/DisplayPreview";
import { brl, qrUrlFor, STATUS_LABEL } from "../lib/format";
import { EXTRA_ACCEPT, EXTRA_TYPES, IMAGE_ACCEPT, LOGO_TYPES, uploadFile, validateFile } from "../lib/upload";

export default function Order() {
  const { token = "" } = useParams();
  const order = useQuery(api.orders.getByToken, { token });
  const generateUploadUrl = useMutation(api.orders.generateUploadUrl);
  const setLogo = useMutation(api.orders.setLogo);
  const addExtraFile = useMutation(api.orders.addExtraFile);
  const updateDestination = useMutation(api.orders.updateDestination);

  const [destination, setDestination] = useState<string | null>(null);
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
      const dataUrl = await QRCode.toDataURL(currentDestination, {
        errorCorrectionLevel: "H",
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

  return (
    <section className="container customize">
      <div className="customize-preview">
        <div className="sticky">
          <DisplayPreview
            designKey={order.designTemplate ?? order.designKey}
            businessName={order.businessName}
            tagline={order.tagline}
            callToAction={order.callToAction}
            primaryColor={order.primaryColor}
            secondaryColor={order.secondaryColor}
            logoUrl={order.logoUrl}
            qrUrl={currentDestination}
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
          <div className="qr-box">
            <svg id="qr-download" viewBox="0 0 37 37" xmlns="http://www.w3.org/2000/svg" width={160} height={160}>
              <rect width={37} height={37} fill="#ffffff" />
              <QrSvg value={currentDestination} x={2} y={2} size={33} />
            </svg>
            <div>
              <p className="hint">Endereço codificado no QR code:</p>
              <code>{currentDestination}</code>
              <p>
                <button className="btn secondary" onClick={downloadQr}>
                  Baixar QR code (PNG)
                </button>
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
