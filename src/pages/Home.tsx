import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import DisplayPreview from "../components/DisplayPreview";
import { brl } from "../lib/format";

type BusinessCategory = {
  _id: string;
  name: string;
  linkTypes: string[];
};

const LINK_TYPE_LABELS: Record<string, string> = {
  url: "Lien URL",
  payment_link: "Lien de paiement",
  pix: "Pagamento Pix",
  google_review: "Évaluation Google",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  tiktok: "TikTok",
  wifi: "Wi-Fi",
  cartao_digital: "Cartão digital",
};

function normalizeCategory(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export default function Home() {
  const designs = useQuery(api.designs.list);
  const businessCategories = useQuery(api.categories.listPublic) as
    | BusinessCategory[]
    | undefined;
  const seedDefaultCategories = useMutation(api.categories.seedDefaults);
  const ensureCustomizado = useMutation(api.designs.ensureCustomizado);
  const ensuredCustomizadoRef = useRef(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedLinkType, setSelectedLinkType] = useState("");
  const [categoryError, setCategoryError] = useState("");

  useEffect(() => {
    if (businessCategories === undefined || businessCategories.length > 0) return;
    void seedDefaultCategories().catch((error: unknown) => {
      setCategoryError(
        error instanceof Error ? error.message : "Não foi possível carregar as categorias.",
      );
    });
  }, [businessCategories, seedDefaultCategories]);

  useEffect(() => {
    if (designs === undefined || ensuredCustomizadoRef.current) return;
    if (designs.some((design) => design.key === "customizado")) return;
    ensuredCustomizadoRef.current = true;
    void ensureCustomizado().catch(() => {
      // Ignore if the backend has not deployed ensureCustomizado yet.
    });
  }, [designs, ensureCustomizado]);

  const selectedCategory = businessCategories?.find(
    (category) => category._id === selectedCategoryId,
  );
  const availableLinkTypes = useMemo(() => {
    if (!businessCategories) return [];
    const types = selectedCategory
      ? selectedCategory.linkTypes
      : [...new Set(businessCategories.flatMap((category) => category.linkTypes))];
    return types.sort((a, b) =>
      (LINK_TYPE_LABELS[a] ?? a).localeCompare(LINK_TYPE_LABELS[b] ?? b, "fr"),
    );
  }, [businessCategories, selectedCategory]);

  const filteredDesigns = useMemo(() => {
    if (!designs) return undefined;
    return designs.flatMap((design) => {
      const matchingCategory = businessCategories?.find(
        (category) => normalizeCategory(category.name) === normalizeCategory(design.category),
      );
      if (selectedCategoryId && matchingCategory?._id !== selectedCategoryId) return [];
      if (selectedLinkType && !matchingCategory?.linkTypes.includes(selectedLinkType)) return [];
      const images = (design.images ?? []).filter(
        (image) => Boolean(image.url) && (!selectedLinkType || image.linkType === selectedLinkType),
      );
      if (selectedLinkType && images.length === 0) return [];
      return [{ ...design, displayImages: images }];
    });
  }, [designs, businessCategories, selectedCategoryId, selectedLinkType]);

  function changeCategory(categoryId: string) {
    setSelectedCategoryId(categoryId);
    if (
      categoryId &&
      selectedLinkType &&
      !businessCategories?.find((category) => category._id === categoryId)?.linkTypes.includes(selectedLinkType)
    ) {
      setSelectedLinkType("");
    }
  }

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div>
            <h1>Displays com QR code e NFC com a cara do seu negócio</h1>
            <p className="lead">
              Escolha um modelo pronto ou selecione Customizado para enviar o nome do
              seu comércio, sua arte e as instruções do grafismo.
            </p>
            <a className="btn" href="#modelos">
              Ver modelos
            </a>
          </div>
          <div className="hero-product">
            <div className="hero-card">
              <DisplayPreview
                designKey="foodtruck"
                businessName="Seu Negócio"
                tagline=""
                callToAction=""
                primaryColor="#e8590c"
                secondaryColor="#ffd43b"
                qrUrl="https://exemplo.com/q/demo"
                heroNfcQr
              />
            </div>
          </div>
        </div>
      </section>

      <section id="modelos" className="container">
        <h2>Biblioteca de modelos</h2>
        {designs === undefined && <p>Carregando modelos…</p>}
        {designs && designs.length === 0 && (
          <p className="notice">
            Nenhum modelo cadastrado ainda. Rode <code>npx convex run designs:seed</code>.
          </p>
        )}
        {categoryError && <p className="notice">{categoryError}</p>}
        <div className="catalog-filters" aria-label="Filtros de modelos">
          <label>
            Categoria
            <select
              value={selectedCategoryId}
              onChange={(event) => changeCategory(event.target.value)}
              disabled={businessCategories === undefined}
            >
              <option value="">Todas as categorias</option>
              {businessCategories?.map((category) => (
                <option key={category._id} value={category._id}>{category.name}</option>
              ))}
            </select>
          </label>
          <label>
            Subcategoria
            <select
              value={selectedLinkType}
              onChange={(event) => setSelectedLinkType(event.target.value)}
              disabled={businessCategories === undefined}
            >
              <option value="">Todos</option>
              {availableLinkTypes.map((type) => (
                <option key={type} value={type}>{LINK_TYPE_LABELS[type] ?? type}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid">
          {filteredDesigns?.map((d) => (
            <article key={d._id} className="card">
              {d.displayImages.length > 0 ? (
                <div className="design-product-gallery">
                  {d.displayImages.map((image, index) => (
                    <img
                      className="design-product-image"
                      key={`${image.storageId}-${index}`}
                      src={image.url ?? ""}
                      alt={image.alt?.trim() || d.name}
                      loading="lazy"
                    />
                  ))}
                </div>
              ) : (
                <DisplayPreview
                  designKey={d.template ?? d.key}
                  businessName="Seu Negócio"
                  tagline="Peça pelo celular"
                  callToAction="Escaneie e peça"
                  primaryColor="#1c7ed6"
                  secondaryColor="#ffd43b"
                  qrUrl="https://exemplo.com/q/demo"
                />
              )}
              <div className="card-body">
                <span className="tag">{d.category}</span>
                <h3>{d.name}</h3>
                <p>{d.description}</p>
                <p className="price">
                  A partir de <strong>{brl(d.priceCents)}</strong>
                </p>
                <Link className="btn" to={`/personalizar/${d.key}`}>
                  {d.key === "customizado" ? "Personalizar" : "Comprar"}
                </Link>
              </div>
            </article>
          ))}
        </div>
        {filteredDesigns?.length === 0 && (
          <p className="notice">Nenhum modelo encontrado para esses filtros.</p>
        )}
      </section>

      <section id="como-funciona" className="container">
        <h2>Como funciona</h2>
        <ol className="steps">
          <li>
            <strong>Escolha o modelo.</strong> Os modelos prontos já vêm definidos; no
            Customizado, envie o nome do seu comércio, sua arte e as instruções do grafismo.
          </li>
          <li>
            <strong>Pague com Mercado Pago.</strong> Pix, cartão ou boleto.
          </li>
          <li>
            <strong>Acompanhe seu pedido.</strong> Pelo link do pedido, envie arquivos
            complementares e consulte o status da produção.
          </li>
        </ol>
      </section>
    </>
  );
}
