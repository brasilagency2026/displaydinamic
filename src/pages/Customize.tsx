import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import DisplayPreview from "../components/DisplayPreview";
import { brl } from "../lib/format";
import { LOGO_TYPES, uploadFile, validateFile } from "../lib/upload";

export default function Customize() {
  const { key = "" } = useParams();
  const navigate = useNavigate();
  const designs = useQuery(api.designs.list);
  const createOrder = useMutation(api.orders.create);
  const generateUploadUrl = useMutation(api.orders.generateUploadUrl);

  const design = designs?.find((d) => d.key === key);

  const [businessName, setBusinessName] = useState("");
  const [tagline, setTagline] = useState("");
  const [callToAction, setCallToAction] = useState("Escaneie e peça");
  const [primaryColor, setPrimaryColor] = useState("#e8590c");
  const [secondaryColor, setSecondaryColor] = useState("#ffd43b");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [destinationUrl, setDestinationUrl] = useState("");
  const [withNfc, setWithNfc] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview);
    };
  }, [logoPreview]);

  const total = useMemo(() => {
    if (!design) return 0;
    const unit = design.priceCents + (withNfc ? design.nfcExtraCents : 0);
    return unit * Math.max(1, quantity);
  }, [design, withNfc, quantity]);

  function onLogoChange(file: File | null) {
    setError(null);
    if (!file) {
      setLogoFile(null);
      setLogoPreview(null);
      return;
    }
    const problem = validateFile(file, LOGO_TYPES, 5);
    if (problem) {
      setError(problem);
      return;
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!design) return;
    setError(null);
    setSubmitting(true);
    try {
      let logoStorageId;
      if (logoFile) {
        const uploadUrl = await generateUploadUrl();
        logoStorageId = await uploadFile(uploadUrl, logoFile);
      }

      const order = await createOrder({
        designKey: design.key,
        customerName,
        email,
        phone: phone || undefined,
        businessName,
        tagline,
        callToAction,
        primaryColor,
        secondaryColor,
        quantity,
        withNfc,
        destinationUrl,
        shippingAddress,
        logoStorageId,
      });

      const response = await fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.orderId, token: order.token }),
      });

      if (response.ok) {
        const { checkoutUrl } = (await response.json()) as { checkoutUrl: string };
        window.location.href = checkoutUrl;
        return;
      }
      // Pedido criado, mas o pagamento não iniciou: o cliente paga pela página do pedido
      navigate(`/pedido/${order.token}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.replace(/^.*Uncaught Error: /s, "").split("\n")[0]
          : "Não foi possível finalizar o pedido.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (designs === undefined) return <section className="container"><p>Carregando…</p></section>;
  if (!design) {
    return (
      <section className="container narrow">
        <h1>Modelo não encontrado</h1>
        <p>
          <Link to="/">Ver todos os modelos</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="container customize">
      <div className="customize-preview">
        <div className="sticky">
          <DisplayPreview
            designKey={design.key}
            businessName={businessName}
            tagline={tagline}
            callToAction={callToAction}
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}
            logoUrl={logoPreview}
            qrUrl={`${window.location.origin}/q/exemplo`}
            withNfc={withNfc}
          />
          <p className="hint">O QR real é gerado após o pedido.</p>
        </div>
      </div>

      <form className="form" onSubmit={onSubmit}>
        <h1>Personalizar — {design.name}</h1>

        <fieldset>
          <legend>Sua marca</legend>
          <label>
            Nome do negócio
            <input
              required
              maxLength={30}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
            />
          </label>
          <label>
            Frase de apoio
            <input
              maxLength={70}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Ex.: Lanches artesanais"
            />
          </label>
          <label>
            Chamada para ação
            <input
              maxLength={40}
              value={callToAction}
              onChange={(e) => setCallToAction(e.target.value)}
            />
          </label>
          <div className="row">
            <label>
              Cor principal
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
              />
            </label>
            <label>
              Cor de apoio
              <input
                type="color"
                value={secondaryColor}
                onChange={(e) => setSecondaryColor(e.target.value)}
              />
            </label>
          </div>
          <label>
            Logo (PNG, JPG, WEBP ou SVG, até 5 MB)
            <input
              type="file"
              accept={LOGO_TYPES.join(",")}
              onChange={(e) => onLogoChange(e.target.files?.[0] ?? null)}
            />
          </label>
          <p className="hint">
            Depois do pedido você ainda pode enviar outros arquivos e artes pela página
            do seu pedido.
          </p>
        </fieldset>

        <fieldset>
          <legend>QR code dinâmico</legend>
          <label>
            Para onde o QR deve levar?
            <input
              required
              type="text"
              inputMode="url"
              placeholder="https://seusite.com.br/cardapio"
              value={destinationUrl}
              onChange={(e) => setDestinationUrl(e.target.value)}
            />
          </label>
          <p className="hint">Você poderá trocar esse destino a qualquer momento.</p>
          <label className="check">
            <input
              type="checkbox"
              checked={withNfc}
              onChange={(e) => setWithNfc(e.target.checked)}
            />
            Incluir chip NFC (+ {brl(design.nfcExtraCents)} por unidade) — usa o mesmo
            link do QR code
          </label>
        </fieldset>

        <fieldset>
          <legend>Pedido e entrega</legend>
          <label>
            Quantidade
            <input
              type="number"
              min={1}
              max={500}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
            />
          </label>
          <label>
            Seu nome
            <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          </label>
          <label>
            E-mail
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            WhatsApp (opcional)
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label>
            Endereço de entrega
            <textarea
              required
              rows={3}
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
            />
          </label>
        </fieldset>

        {error && <p className="error">{error}</p>}

        <div className="total">
          <span>Total</span>
          <strong>{brl(total)}</strong>
        </div>
        <button className="btn" type="submit" disabled={submitting}>
          {submitting ? "Enviando…" : "Ir para o pagamento"}
        </button>
        <p className="hint">Pagamento seguro pelo Mercado Pago.</p>
      </form>
    </section>
  );
}
