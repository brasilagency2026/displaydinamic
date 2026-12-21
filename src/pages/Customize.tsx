import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import DisplayPreview from "../components/DisplayPreview";
import CartaoDigitalFields, {
  EMPTY_CARTAO_FORM,
  validateCartaoForm,
  type CartaoDigitalFormValue,
} from "../components/CartaoDigitalFields";
import PixFields, { EMPTY_PIX_FORM, evaluatePixForm, type PixFormValue } from "../components/PixFields";
import WifiFields, { EMPTY_WIFI_FORM, type WifiFormValue } from "../components/WifiFields";
import { validateAndBuildWifiPayload } from "../lib/wifi";
import { brl } from "../lib/format";
import {
  EXTRA_ACCEPT,
  EXTRA_TYPES,
  isImageFile,
  uploadFile,
  validateFile,
} from "../lib/upload";

const BRAZILIAN_STATES = [
  ["AC", "Acre"],
  ["AL", "Alagoas"],
  ["AP", "Amapá"],
  ["AM", "Amazonas"],
  ["BA", "Bahia"],
  ["CE", "Ceará"],
  ["DF", "Distrito Federal"],
  ["ES", "Espírito Santo"],
  ["GO", "Goiás"],
  ["MA", "Maranhão"],
  ["MT", "Mato Grosso"],
  ["MS", "Mato Grosso do Sul"],
  ["MG", "Minas Gerais"],
  ["PA", "Pará"],
  ["PB", "Paraíba"],
  ["PR", "Paraná"],
  ["PE", "Pernambuco"],
  ["PI", "Piauí"],
  ["RJ", "Rio de Janeiro"],
  ["RN", "Rio Grande do Norte"],
  ["RS", "Rio Grande do Sul"],
  ["RO", "Rondônia"],
  ["RR", "Roraima"],
  ["SC", "Santa Catarina"],
  ["SP", "São Paulo"],
  ["SE", "Sergipe"],
  ["TO", "Tocantins"],
] as const;

type DestinationType =
  | "url"
  | "payment_link"
  | "pix"
  | "google_review"
  | "whatsapp"
  | "instagram"
  | "facebook"
  | "youtube"
  | "tiktok"
  | "wifi"
  | "cartao_digital";
type BusinessCategory = { _id: string; name: string; linkTypes: DestinationType[] };

const DESTINATION_TYPES: { value: DestinationType; label: string }[] = [
  { value: "url", label: "Link URL" },
  { value: "payment_link", label: "Link de pagamento" },
  { value: "pix", label: "Pagamento Pix" },
  { value: "google_review", label: "Avaliação Google" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "instagram", label: "Instagram" },
  { value: "facebook", label: "Facebook" },
  { value: "youtube", label: "YouTube" },
  { value: "tiktok", label: "TikTok" },
  { value: "wifi", label: "Wi-Fi" },
  { value: "cartao_digital", label: "Cartão digital" },
];

function isDestinationType(value: string): value is DestinationType {
  return DESTINATION_TYPES.some((type) => type.value === value);
}

function parseDestinationUrl(value: string): URL {
  const withProtocol = /^https?:\/\//i.test(value)
    ? value
    : `https://${value}`;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new Error("Informe um link válido.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Informe um link HTTP ou HTTPS válido.");
  }
  return url;
}

function createDestinationUrl(type: DestinationType, value: string): string {
  const input = value.trim();
  if (!input) throw new Error("Informe o link ou contato de destino.");

  if (type === "url") return parseDestinationUrl(input).toString();
  if (type === "payment_link") return parseDestinationUrl(input).toString();
  if (type === "pix") return parseDestinationUrl(input).toString();
  if (type === "google_review") return parseDestinationUrl(input).toString();

  if (type === "whatsapp") {
    let phone = input;
    if (/^(https?:\/\/)?(www\.)?(wa\.me|api\.whatsapp\.com|whatsapp\.com)\//i.test(input)) {
      const url = parseDestinationUrl(input);
      const host = url.hostname.toLowerCase();
      if (!["wa.me", "www.wa.me", "api.whatsapp.com", "www.whatsapp.com", "whatsapp.com"].includes(host)) {
        throw new Error("Informe um link oficial do WhatsApp ou o número com DDI e DDD.");
      }
      phone = host.endsWith("wa.me")
        ? url.pathname.replace(/^\/+|\/+$/g, "")
        : url.searchParams.get("phone") ?? "";
    } else if (!/^[+\d\s().-]+$/.test(input)) {
      throw new Error("Informe o número do WhatsApp com DDI e DDD, ou um link wa.me.");
    }

    const rawDigits = phone.replace(/\D/g, "");
    const hasPlus = phone.trim().startsWith("+") || input.startsWith("+");
    const digits = hasPlus
      ? rawDigits
      : rawDigits.startsWith("0") && (rawDigits.length === 11 || rawDigits.length === 12)
        ? `55${rawDigits.slice(1)}`
        : rawDigits.length === 10 || rawDigits.length === 11
          ? `55${rawDigits}`
          : rawDigits;
    if (digits.length < 10 || digits.length > 15) {
      throw new Error("Confira o número do WhatsApp com DDD (ex.: (11) 99999-9999).");
    }
    return `https://wa.me/${digits}`;
  }
  if (type === "wifi") {
    throw new Error("Informe os dados da rede Wi-Fi.");
  }
  if (type === "cartao_digital") {
    throw new Error("Informe os dados do Cartão Digital.");
  }

  const socialDomains: Record<
    Exclude<DestinationType, "url" | "payment_link" | "pix" | "google_review" | "whatsapp" | "wifi" | "cartao_digital">,
    string[]
  > = {
    instagram: [
      "instagram.com",
      "www.instagram.com",
      "m.instagram.com",
      "instagr.am",
      "www.instagr.am",
      "ig.me",
    ],
    facebook: ["facebook.com", "www.facebook.com", "m.facebook.com", "fb.com", "www.fb.com"],
    youtube: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be"],
    tiktok: ["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com"],
  };
  const looksLikeUrl =
    /^https?:\/\//i.test(input) ||
    /^(www\.|m\.)?(instagram\.com|instagr\.am|ig\.me|facebook\.com|fb\.com|youtube\.com|youtu\.be|tiktok\.com|vm\.tiktok\.com)(\/|$|\?)/i.test(input);

  if (looksLikeUrl) {
    const url = parseDestinationUrl(input);
    if (!socialDomains[type].includes(url.hostname.toLowerCase()) || url.pathname === "/") {
      throw new Error(`Le lien doit pointer vers ${DESTINATION_TYPES.find((item) => item.value === type)?.label}.`);
    }
    return url.toString();
  }

  const username = input.replace(/^@/, "").replace(/^\/+/, "");
  if (type === "instagram") {
    if (!/^[A-Za-z0-9._]{1,30}$/.test(username) || username.startsWith(".") || username.endsWith(".")) {
      throw new Error("Saisissez un nom d’utilisateur Instagram valide ou un lien de profil.");
    }
    return `https://www.instagram.com/${username}/`;
  }
  if (type === "facebook") {
    if (/^share\/[A-Za-z0-9._-]+\/?$/i.test(username)) {
      return `https://www.facebook.com/${username}`;
    }
    if (!/^[A-Za-z0-9.]{3,50}$/.test(username)) {
      throw new Error("Saisissez le nom de la page Facebook ou son lien.");
    }
    return `https://www.facebook.com/${username}`;
  }
  if (type === "youtube") {
    if (!/^[A-Za-z0-9._-]{3,30}$/.test(username)) {
      throw new Error("Saisissez le nom de la chaîne YouTube ou son lien.");
    }
    return `https://www.youtube.com/@${username}`;
  }
  if (type === "tiktok") {
    if (!/^[A-Za-z0-9._]{2,24}$/.test(username)) {
      throw new Error("Informe um nome de usuário válido do TikTok ou o link do perfil.");
    }
    return `https://www.tiktok.com/@${username}`;
  }

  throw new Error("Choisissez un type de lien valide.");
}

export default function Customize() {
  const { key = "" } = useParams();
  const navigate = useNavigate();
  const designs = useQuery(api.designs.list);
  const businessCategories = useQuery(api.categories.listPublic) as
    | BusinessCategory[]
    | undefined;
  const seedDefaultCategories = useMutation(api.categories.seedDefaults);
  const ensureCustomizado = useMutation(api.designs.ensureCustomizado);
  const ensuredCustomizadoRef = useRef(false);
  const createOrder = useMutation(api.orders.create);
  const createLinkPage = useMutation(api.linkPages.create);
  const generateUploadUrl = useMutation(api.orders.generateUploadUrl);

  const design = designs?.find((d) => d.key === key);
  const isCustomizable = design?.key === "customizado";

  const [businessName, setBusinessName] = useState("");
  const [personalizationNotes, setPersonalizationNotes] = useState("");
  const [personalizationFile, setPersonalizationFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [businessCategoryId, setBusinessCategoryId] = useState("");
  const [destinationType, setDestinationType] = useState<DestinationType | "">("");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [pixForm, setPixForm] = useState<PixFormValue>(EMPTY_PIX_FORM);
  const [wifiForm, setWifiForm] = useState<WifiFormValue>(EMPTY_WIFI_FORM);
  const [cartaoForm, setCartaoForm] = useState<CartaoDigitalFormValue>(EMPTY_CARTAO_FORM);
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState("");
  const [customerDocumentType, setCustomerDocumentType] = useState<"CPF" | "CNPJ">("CPF");
  const [customerDocument, setCustomerDocument] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [state, setState] = useState("");
  const [street, setStreet] = useState("");
  const [streetNumber, setStreetNumber] = useState("");
  const [addressComplement, setAddressComplement] = useState("");
  const [city, setCity] = useState("");
  const [selectedProductImageId, setSelectedProductImageId] = useState<Id<"_storage"> | null>(null);
  const [selectedDetailGalleryImageUrl, setSelectedDetailGalleryImageUrl] = useState<string | null>(null);
  const [expandedProductImage, setExpandedProductImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedBusinessCategory = businessCategories?.find(
    (category) => category._id === businessCategoryId,
  );
  const availableDestinationTypes = DESTINATION_TYPES.filter((type) =>
    selectedBusinessCategory?.linkTypes.includes(type.value),
  );

  useEffect(() => {
    if (businessCategories?.length !== 0) return;
    void seedDefaultCategories().catch((err: unknown) => {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar as categorias de comércio.",
      );
    });
  }, [businessCategories, seedDefaultCategories]);

  useEffect(() => {
    if (key !== "customizado" || designs === undefined || design || ensuredCustomizadoRef.current) {
      return;
    }
    ensuredCustomizadoRef.current = true;
    void ensureCustomizado().catch(() => {
      // Ignore if the backend has not deployed ensureCustomizado yet.
    });
  }, [key, designs, design, ensureCustomizado]);

  function formatCustomerDocument(value: string, type: "CPF" | "CNPJ") {
    const digits = value.replace(/\D/g, "").slice(0, type === "CPF" ? 11 : 14);
    if (type === "CPF") {
      return digits
        .replace(/^(\d{3})(\d)/, "$1.$2")
        .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
        .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d{1,2})$/, "$1.$2.$3-$4");
    }
    return digits
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3/$4")
      .replace(/^(\d{2})\.(\d{3})\.(\d{3})\/(\d{4})(\d{1,2})$/, "$1.$2.$3/$4-$5");
  }

  useEffect(() => {
    if (!filePreview) return;
    return () => URL.revokeObjectURL(filePreview);
  }, [filePreview]);

  const total = useMemo(() => {
    if (!design) return 0;
    return design.priceCents * Math.max(1, quantity);
  }, [design, quantity]);
  const productImages = design?.images?.filter(
    (image): image is typeof image & { url: string } => !!image.url,
  ) ?? [];
  const detailGalleryImages = design?.galleryImages?.filter(
    (image): image is typeof image & { url: string } => !!image.url,
  ) ?? [];
  const selectedProductImage =
    productImages.find((image) => image.storageId === selectedProductImageId) ??
    productImages[0] ??
    null;
  const selectedDetailGalleryImage = detailGalleryImages.find(
    (image) => image.url === selectedDetailGalleryImageUrl,
  );
  const mainProductImage = selectedDetailGalleryImage?.url ?? selectedProductImage?.url ?? null;
  const mainProductImageAlt =
    (selectedDetailGalleryImage
      ? selectedDetailGalleryImage.alt?.trim()
      : selectedProductImage?.alt?.trim()) || design?.name || "";

  function onPersonalizationFileChange(file: File | undefined) {
    setError(null);
    setPersonalizationFile(null);
    setFilePreview(null);
    if (!file) return;

    const isImage = isImageFile(file);
    const problem = validateFile(file, EXTRA_TYPES, isImage ? 5 : 15);
    if (problem) {
      setError(problem);
      return;
    }

    setPersonalizationFile(file);
    if (isImage) setFilePreview(URL.createObjectURL(file));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!design) return;
    setError(null);
    if (!selectedBusinessCategory || !destinationType) {
      setError("Selecione o tipo de comércio e o tipo de link.");
      return;
    }
    let normalizedDestinationUrl = "";
    let validatedWifiConfig:
      | {
          ssid: string;
          security: "WPA" | "WEP" | "nopass";
          password?: string;
          hidden: boolean;
          showPassword: boolean;
          captivePortalUrl?: string;
        }
      | undefined;
    let validatedCartao: ReturnType<typeof validateCartaoForm> | null = null;

    if (destinationType === "cartao_digital") {
      validatedCartao = validateCartaoForm(cartaoForm);
      if (!validatedCartao.ok) {
        setError(validatedCartao.error);
        return;
      }
    } else if (destinationType === "wifi") {
      const wifiResult = validateAndBuildWifiPayload(wifiForm);
      if (!wifiResult.ok) {
        setError(wifiResult.error);
        return;
      }
      validatedWifiConfig = {
        ssid: wifiResult.ssid,
        security: wifiResult.security,
        password: wifiResult.security === "nopass" ? undefined : wifiResult.password,
        hidden: wifiResult.hidden,
        showPassword: wifiForm.showPassword,
        captivePortalUrl: wifiResult.captivePortalUrl,
      };
    } else if (destinationType === "pix") {
      const pixResult = evaluatePixForm(pixForm, {
        name: isCustomizable ? businessName : undefined,
        city,
      });
      if (!pixResult.ok) {
        setError(pixResult.error);
        return;
      }
      normalizedDestinationUrl = pixResult.payload;
    } else {
      try {
        normalizedDestinationUrl = createDestinationUrl(destinationType, destinationUrl);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Confira o destino informado.");
        return;
      }
    }
    setSubmitting(true);
    try {
      let personalizationFileStorageId: Id<"_storage"> | undefined;
      let logoStorageId: Id<"_storage"> | undefined;
      if (isCustomizable && personalizationFile) {
        const uploadUrl = await generateUploadUrl();
        personalizationFileStorageId = await uploadFile(uploadUrl, personalizationFile);
        if (isImageFile(personalizationFile)) {
          logoStorageId = personalizationFileStorageId;
        }
      }

      let cartaoSlug: string | undefined;
      let cartaoEditToken: string | undefined;
      if (destinationType === "cartao_digital" && validatedCartao?.ok) {
        let cartaoLogoId: Id<"_storage"> | undefined;
        if (cartaoForm.logoFile) {
          const uploadUrl = await generateUploadUrl();
          cartaoLogoId = await uploadFile(uploadUrl, cartaoForm.logoFile);
        }
        const createdCartao = await createLinkPage({
          businessName: validatedCartao.businessName,
          logoStorageId: cartaoLogoId,
          links: validatedCartao.links,
        });
        cartaoSlug = createdCartao.slug;
        cartaoEditToken = createdCartao.editToken;
        normalizedDestinationUrl = `${window.location.origin}/p/${createdCartao.slug}`;
      }

      const shippingAddress = [
        `${street.trim()}, ${streetNumber.trim()}`,
        addressComplement.trim(),
        `${city.trim()}/${state}`,
        `CEP ${postalCode}`,
      ]
        .filter(Boolean)
        .join(" - ");

      const order = await createOrder({
        designKey: design.key,
        selectedDesignImageStorageId: selectedProductImage?.storageId,
        customerName,
        customerDocumentType,
        customerDocument,
        email,
        phone: phone || undefined,
        businessName: isCustomizable
          ? businessName
          : validatedCartao?.ok
            ? validatedCartao.businessName
            : "Seu Negócio",
        businessCategory: selectedBusinessCategory.name,
        destinationType,
        cartaoSlug,
        cartaoEditToken,
        personalizationNotes: isCustomizable ? personalizationNotes : undefined,
        tagline: "",
        callToAction: "Escaneie e peça",
        primaryColor: "#1c7ed6",
        secondaryColor: "#ffd43b",
        personalizationFileStorageId: isCustomizable
          ? personalizationFileStorageId
          : undefined,
        logoStorageId: isCustomizable ? logoStorageId : undefined,
        quantity,
        destinationUrl: normalizedDestinationUrl,
        wifiConfig: validatedWifiConfig,
        shippingAddress,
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
          {mainProductImage ? (
            <div className="product-gallery">
              <button
                className="product-gallery-main"
                type="button"
                onClick={() => setExpandedProductImage(mainProductImage)}
                aria-label={`Ampliar foto do produto ${design.name}`}
              >
                <img src={mainProductImage} alt={mainProductImageAlt} />
              </button>
              {productImages.length > 1 && (
                <div className="product-gallery-thumbnails" aria-label="Fotos do produto">
                  {productImages.map((image, index) => (
                    <button
                      className={image.url === mainProductImage ? "active" : ""}
                      type="button"
                      key={image.storageId}
                      aria-label={`Ver foto ${index + 1} de ${design.name}`}
                      aria-pressed={image.url === mainProductImage}
                      onClick={() => setSelectedProductImageId(image.storageId)}
                    >
                      <img src={image.url} alt="" />
                    </button>
                  ))}
                </div>
              )}
              <p className="hint">Clique na foto para ampliar.</p>
              <p className="hint">
                Photo sélectionnée pour cette commande :{" "}
                <strong>
                  {productImages.findIndex(
                    (image) => image.storageId === selectedProductImage?.storageId,
                  ) + 1}
                </strong>
              </p>
            </div>
          ) : (
            <DisplayPreview
              designKey={design.template ?? design.key}
              businessName={isCustomizable ? businessName || "Seu Negócio" : "Seu Negócio"}
              tagline={isCustomizable ? "" : "Peça pelo celular"}
              callToAction="Escaneie e peça"
              primaryColor="#1c7ed6"
              secondaryColor="#ffd43b"
              logoUrl={isCustomizable ? filePreview : null}
              qrUrl={`${window.location.origin}/q/exemplo`}
              withNfc
            />
          )}
          <p className="hint">O QR code final é gerado após o pedido.</p>
        </div>
      </div>
      {expandedProductImage && (
        <div className="product-image-lightbox" role="dialog" aria-modal="true" aria-label={`Foto do produto ${design.name}`}>
          <button
            className="product-image-lightbox-close"
            type="button"
            onClick={() => setExpandedProductImage(null)}
          >
            Fechar
          </button>
          <img src={expandedProductImage} alt={mainProductImageAlt} />
        </div>
      )}

      <form className="form" onSubmit={onSubmit}>
        <h1>{isCustomizable ? "Personalizar —" : "Pedir —"} {design.name}</h1>
        <p className="product-description">
          {design.longDescription ?? design.description}
        </p>
        {detailGalleryImages.length > 0 && (
          <section className="product-detail-gallery" aria-label="Photos supplémentaires du produit">
            <h2>Photos du produit</h2>
            <div className="product-detail-gallery-grid">
              {detailGalleryImages.map((image, index) => (
                <button
                  type="button"
                  className="product-detail-gallery-image"
                  key={image.storageId}
                  onClick={() => setSelectedDetailGalleryImageUrl(image.url)}
                  aria-pressed={selectedDetailGalleryImageUrl === image.url}
                  aria-label={`Afficher la photo complémentaire ${index + 1} dans l’aperçu`}
                >
                  <img
                    src={image.url}
                    alt={image.alt?.trim() || `${design.name} — photo complémentaire ${index + 1}`}
                  />
                </button>
              ))}
            </div>
          </section>
        )}
        {productImages.length > 1 && (
          <fieldset>
            <legend>Choisissez la photo/version à commander</legend>
            <div className="order-image-choices">
              {productImages.map((image, index) => (
                <label className="order-image-choice" key={image.storageId}>
                  <input
                    type="radio"
                    name="selectedProductImage"
                    checked={image.storageId === selectedProductImage?.storageId}
                    onChange={() => setSelectedProductImageId(image.storageId)}
                  />
                  <img
                    src={image.url}
                    alt={image.alt?.trim() || `${design.name}, version ${index + 1}`}
                  />
                  <span>
                    Version {index + 1}
                    {image.linkType && ` · ${DESTINATION_TYPES.find((type) => type.value === image.linkType)?.label ?? image.linkType}`}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {isCustomizable && (
          <>
            <fieldset>
              <legend>Personalização do seu display</legend>
              <label>
                Nome do seu comércio
                <input
                  required
                  maxLength={60}
                  value={businessName}
                  onChange={(event) => setBusinessName(event.target.value)}
                />
              </label>
              <label>
                Descrição do seu comércio e do grafismo desejado
                <textarea
                  required
                  maxLength={1000}
                  rows={4}
                  value={personalizationNotes}
                  onChange={(event) => setPersonalizationNotes(event.target.value)}
                  placeholder="Conte-nos sobre seu negócio e como gostaria do grafismo."
                />
              </label>
              <label>
                Logo ou arte (PNG, JPG, WEBP, AVIF, SVG ou PDF; imagens até 5 MB, PDF até 15 MB)
                <input
                  type="file"
                  accept={EXTRA_ACCEPT}
                  onChange={(event) => onPersonalizationFileChange(event.target.files?.[0])}
                />
              </label>
              {personalizationFile && (
                <p className="hint">
                  Arquivo selecionado: {personalizationFile.name}
                  {isImageFile(personalizationFile) ? " (máx. 5 MB)" : " (máx. 15 MB)"}
                </p>
              )}
            </fieldset>
            <p className="hint">
              Depois do pedido você ainda pode enviar outros arquivos e artes pela página
              do seu pedido.
            </p>
          </>
        )}

        <fieldset>
          <legend>QR code e NFC</legend>
          <label>
            Tipo de comércio
            <select
              required
              value={businessCategoryId}
              onChange={(event) => {
                const category = businessCategories?.find(
                  (item) => item._id === event.target.value,
                );
                setBusinessCategoryId(category?._id ?? "");
                setDestinationType(category?.linkTypes[0] ?? "");
                setDestinationUrl("");
                setPixForm(EMPTY_PIX_FORM);
                setWifiForm(EMPTY_WIFI_FORM);
                setCartaoForm(EMPTY_CARTAO_FORM);
              }}
            >
              <option value="">Selecione uma categoria</option>
              {businessCategories?.map((category) => (
                <option key={category._id} value={category._id}>{category.name}</option>
              ))}
            </select>
          </label>
          {businessCategories?.length === 0 && (
            <p className="notice">
              As categorias de comércio ainda não foram configuradas. Entre em contato com a equipe.
            </p>
          )}
          <label>
            Subcategoria — tipo de link
            <select
              required
              disabled={!selectedBusinessCategory}
              value={destinationType}
              onChange={(event) => {
                if (!isDestinationType(event.target.value)) return;
                setDestinationType(event.target.value);
                setDestinationUrl("");
                setPixForm(EMPTY_PIX_FORM);
                setWifiForm(EMPTY_WIFI_FORM);
                setCartaoForm(
                  event.target.value === "cartao_digital" && isCustomizable && businessName
                    ? { ...EMPTY_CARTAO_FORM, businessName }
                    : EMPTY_CARTAO_FORM,
                );
              }}
            >
              <option value="">Selecione um tipo de link</option>
              {availableDestinationTypes.map((type) => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
          </label>
          {destinationType === "cartao_digital" ? (
            <CartaoDigitalFields
              value={cartaoForm}
              onChange={setCartaoForm}
              onError={setError}
              disabled={submitting}
              showInlinePreview
            />
          ) : destinationType === "wifi" ? (
            <WifiFields value={wifiForm} onChange={setWifiForm} />
          ) : destinationType === "pix" ? (
            <PixFields
              value={pixForm}
              onChange={setPixForm}
              fallbackName={isCustomizable ? businessName : undefined}
              fallbackCity={city}
            />
          ) : (
            <label>
              {destinationType === "url" && "URL de destino"}
              {destinationType === "payment_link" && "Link de pagamento"}
              {destinationType === "google_review" && "Link para avaliação no Google"}
              {destinationType === "whatsapp" && "Número do WhatsApp com DDI e DDD"}
              {destinationType === "instagram" && "Usuário ou link do Instagram"}
              {destinationType === "facebook" && "Página ou link do Facebook"}
              {destinationType === "youtube" && "Canal ou link do YouTube"}
              {destinationType === "tiktok" && "Usuário ou link do TikTok"}
              <input
                required
                type="text"
                inputMode={destinationType === "whatsapp" ? "tel" : "url"}
                disabled={!destinationType}
                placeholder={
                  destinationType === "url"
                    ? "https://seusite.com.br/cardapio"
                    : destinationType === "payment_link"
                      ? "https://link.mercadopago.com.br/seulink"
                      : destinationType === "google_review"
                        ? "https://g.page/r/seulien/review"
                        : destinationType === "whatsapp"
                          ? "+55 11 99999-9999"
                          : destinationType === "instagram"
                            ? "@seuperfil ou instagram.com/seuperfil"
                            : destinationType === "facebook"
                              ? "nomedapagina ou facebook.com/nomedapagina"
                              : destinationType === "youtube"
                                ? "@seucanal ou youtube.com/@seucanal"
                                : "@seuperfil ou tiktok.com/@seuperfil"
                }
                value={destinationUrl}
                onChange={(e) => setDestinationUrl(e.target.value)}
              />
            </label>
          )}
          <p className="hint">O QR code e a tag NFC serão configurados para esse destino.</p>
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
            Seu nome completo
            <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          </label>
          <div className="customer-document-grid">
            <label>
              Tipo de documento
              <select
                value={customerDocumentType}
                onChange={(event) => {
                  setCustomerDocumentType(event.target.value === "CNPJ" ? "CNPJ" : "CPF");
                  setCustomerDocument("");
                }}
              >
                <option value="CPF">CPF</option>
                <option value="CNPJ">CNPJ</option>
              </select>
            </label>
            <label>
              {customerDocumentType}
              <input
                required
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={customerDocumentType === "CPF" ? 14 : 18}
                pattern={customerDocumentType === "CPF"
                  ? "[0-9]{3}\\.[0-9]{3}\\.[0-9]{3}-[0-9]{2}"
                  : "[0-9]{2}\\.[0-9]{3}\\.[0-9]{3}/[0-9]{4}-[0-9]{2}"}
                placeholder={customerDocumentType === "CPF" ? "000.000.000-00" : "00.000.000/0000-00"}
                value={customerDocument}
                onChange={(event) => setCustomerDocument(
                  formatCustomerDocument(event.target.value, customerDocumentType),
                )}
              />
            </label>
          </div>
          <label>
            E-mail
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            WhatsApp (opcional)
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label>
            CEP
            <input
              required
              type="text"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={9}
              pattern="[0-9]{5}-[0-9]{3}"
              placeholder="00000-000"
              value={postalCode}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, "").slice(0, 8);
                setPostalCode(digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits);
              }}
            />
          </label>
          <label>
            Estado
            <select
              required
              autoComplete="address-level1"
              value={state}
              onChange={(event) => setState(event.target.value)}
            >
              <option value="">Selecione o estado</option>
              {BRAZILIAN_STATES.map(([uf, name]) => (
                <option key={uf} value={uf}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Nome da rua
            <input
              required
              autoComplete="address-line1"
              maxLength={120}
              value={street}
              onChange={(event) => setStreet(event.target.value)}
            />
          </label>
          <div className="address-grid">
            <label>
              Número
              <input
                required
                maxLength={20}
                value={streetNumber}
                onChange={(event) => setStreetNumber(event.target.value)}
              />
            </label>
            <label>
              Complemento (opcional)
              <input
                autoComplete="address-line2"
                maxLength={80}
                value={addressComplement}
                onChange={(event) => setAddressComplement(event.target.value)}
              />
            </label>
          </div>
          <label>
            Cidade
            <input
              required
              autoComplete="address-level2"
              maxLength={80}
              value={city}
              onChange={(event) => setCity(event.target.value)}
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
