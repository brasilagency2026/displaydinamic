import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import DisplayPreview, { QrSvg } from "../components/DisplayPreview";
import { brl } from "../lib/format";
import { IMAGE_ACCEPT, LOGO_TYPES, uploadFile, validateFile } from "../lib/upload";

const ADMIN_EMAIL = "glwebagency2@gmail.com";
const TEMPLATES = [
  { value: "classico", label: "Classique" },
  { value: "faixa", label: "Bande latérale" },
  { value: "foodtruck", label: "Food truck" },
  { value: "minimal", label: "Minimaliste" },
  { value: "evento", label: "Événement" },
  { value: "tag-nfc", label: "Tag NFC" },
  { value: "hotel-wifi", label: "Hotel Wi-Fi (Preto & Dourado)" },
];
const LINK_TYPES = [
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
] as const;
type LinkType = (typeof LINK_TYPES)[number]["value"];

type BusinessCategory = {
  _id: string;
  name: string;
  linkTypes: LinkType[];
};

type AdminDesign = {
  _id: string;
  key: string;
  name: string;
  description: string;
  longDescription?: string;
  category: string;
  priceCents: number;
  template?: string;
  imageStorageId?: string;
  imageStorageIds?: string[];
  imageLinkTypes?: string[];
  imageAltTexts?: string[];
  galleryImageStorageIds?: string[];
  galleryImageAltTexts?: string[];
  imageUrl?: string | null;
  images?: Array<{ storageId: string; url: string | null; linkType?: LinkType; alt?: string }>;
  galleryImages?: Array<{ storageId: string; url: string | null; alt?: string }>;
  active: boolean;
};

type ModelImage =
  | { storageId: string; url: string; linkType: LinkType | ""; alt: string }
  | { file: File; url: string; linkType: LinkType | ""; alt: string };
type GalleryImage =
  | { storageId: string; url: string; alt: string }
  | { file: File; url: string; alt: string };

type AdminOrder = {
  id: string;
  createdAt: number;
  designKey: string;
  designName: string;
  selectedDesignImageUrl: string | null;
  customerName: string;
  customerDocumentType: string;
  customerDocument: string;
  email: string;
  phone: string;
  businessName: string;
  businessCategory: string;
  destinationType: string;
  personalizationNotes: string;
  shippingAddress: string;
  logoUrl: string | null;
  extraFiles: Array<{ id: string; url: string | null }>;
  quantity: number;
  totalCents: number;
  status: string;
  paymentId: string;
  preferenceId: string;
  qrSlug: string;
  destinationUrl: string;
  scans: number;
  wifiSummary?: {
    ssid: string;
    security: "WPA" | "WEP" | "nopass";
    hidden: boolean;
    showPassword: boolean;
    enabled: boolean;
  } | null;
};

type OrderPage = {
  page: AdminOrder[];
  continueCursor: string;
  isDone: boolean;
};

type ModelForm = {
  key: string;
  name: string;
  shortDescription: string;
  longDescription: string;
  category: string;
  price: string;
  template: string;
  active: boolean;
};

type CategoryForm = {
  name: string;
  linkTypes: LinkType[];
};

const EMPTY_CATEGORY: CategoryForm = { name: "", linkTypes: [] };

const EMPTY_MODEL: ModelForm = {
  key: "",
  name: "",
  shortDescription: "",
  longDescription: "",
  category: "",
  price: "",
  template: "classico",
  active: true,
};

const STATUS_LABELS: Record<string, string> = {
  aguardando_pagamento: "En attente de paiement",
  pago: "Payée",
  em_producao: "En production",
  enviado: "Expédiée",
  cancelado: "Annulée",
};

async function responseError(response: Response): Promise<string> {
  const text = await response.text();
  if (!text) return `Erreur ${response.status}`;
  try {
    const body = JSON.parse(text) as { error?: unknown };
    if (typeof body.error === "string") return body.error;
  } catch {
    return `Erreur ${response.status}`;
  }
  return `Erreur ${response.status}`;
}

function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function normalizeCategory(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export default function Admin() {
  const [checkingSession, setCheckingSession] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [tab, setTab] = useState<"orders" | "designs" | "categories">("orders");
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [orderCursor, setOrderCursor] = useState("");
  const [ordersDone, setOrdersDone] = useState(false);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [downloadingQrId, setDownloadingQrId] = useState<string | null>(null);
  const [copiedPixOrderId, setCopiedPixOrderId] = useState<string | null>(null);
  const [designs, setDesigns] = useState<AdminDesign[]>([]);
  const [businessCategories, setBusinessCategories] = useState<BusinessCategory[]>([]);
  const [designsLoading, setDesignsLoading] = useState(false);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoryForm, setCategoryForm] = useState<CategoryForm>(EMPTY_CATEGORY);
  const [selectedCategory, setSelectedCategory] = useState<BusinessCategory | null>(null);
  const [categoryMessage, setCategoryMessage] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null);
  const [dashboardError, setDashboardError] = useState("");
  const [search, setSearch] = useState("");
  const [businessCategoryFilter, setBusinessCategoryFilter] = useState("");
  const [destinationTypeFilter, setDestinationTypeFilter] = useState("");
  const [selectedDesign, setSelectedDesign] = useState<AdminDesign | null>(null);
  const [modelForm, setModelForm] = useState<ModelForm>(EMPTY_MODEL);
  const [modelMessage, setModelMessage] = useState("");
  const [savingModel, setSavingModel] = useState(false);
  const [deletingDesignId, setDeletingDesignId] = useState<string | null>(null);
  const [productImages, setProductImages] = useState<ModelImage[]>([]);
  const productImagesRef = useRef<ModelImage[]>([]);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const galleryImagesRef = useRef<GalleryImage[]>([]);

  useEffect(() => {
    let active = true;
    async function checkSession() {
      try {
        const response = await fetch("/api/admin-session", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (active) setAuthenticated(response.ok);
      } catch {
        if (active) setLoginError("Impossible de vérifier la session. Réessayez.");
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    void checkSession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    productImagesRef.current = productImages;
  }, [productImages]);

  useEffect(() => {
    galleryImagesRef.current = galleryImages;
  }, [galleryImages]);

  useEffect(
    () => () => {
      productImagesRef.current.forEach((image) => {
        if (image.url.startsWith("blob:")) URL.revokeObjectURL(image.url);
      });
      galleryImagesRef.current.forEach((image) => {
        if (image.url.startsWith("blob:")) URL.revokeObjectURL(image.url);
      });
    },
    [],
  );

  async function loadOrders(cursor?: string, append = false) {
    setOrdersLoading(true);
    setDashboardError("");
    try {
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
      const response = await fetch(`/api/admin-orders${query}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (response.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!response.ok) throw new Error(await responseError(response));
      const result = (await response.json()) as OrderPage;
      setOrders((current) => (append ? [...current, ...result.page] : result.page));
      setOrderCursor(result.continueCursor);
      setOrdersDone(result.isDone);
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : "Impossible de charger les commandes.");
    } finally {
      setOrdersLoading(false);
    }
  }

  async function loadDesigns() {
    setDesignsLoading(true);
    setDashboardError("");
    try {
      const response = await fetch("/api/admin-designs", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (response.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!response.ok) throw new Error(await responseError(response));
      setDesigns((await response.json()) as AdminDesign[]);
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : "Impossible de charger les modèles.");
    } finally {
      setDesignsLoading(false);
    }
  }

  async function loadBusinessCategories() {
    setCategoriesLoading(true);
    setDashboardError("");
    try {
      const response = await fetch("/api/admin-categories", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (response.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!response.ok) throw new Error(await responseError(response));
      setBusinessCategories((await response.json()) as BusinessCategory[]);
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : "Impossible de charger les catégories.",
      );
    } finally {
      setCategoriesLoading(false);
    }
  }

  function editCategory(category: BusinessCategory) {
    setSelectedCategory(category);
    setCategoryForm({ name: category.name, linkTypes: [...category.linkTypes] });
    setCategoryMessage("");
  }

  function resetCategoryForm() {
    setSelectedCategory(null);
    setCategoryForm(EMPTY_CATEGORY);
    setCategoryMessage("");
  }

  async function saveCategory(event: FormEvent) {
    event.preventDefault();
    setSavingCategory(true);
    setCategoryMessage("");
    try {
      const response = await fetch("/api/admin-categories", {
        method: selectedCategory ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryId: selectedCategory?._id,
          name: categoryForm.name,
          linkTypes: categoryForm.linkTypes,
        }),
      });
      if (response.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!response.ok) throw new Error(await responseError(response));
      await loadBusinessCategories();
      resetCategoryForm();
      setCategoryMessage(selectedCategory ? "Catégorie mise à jour." : "Catégorie créée.");
    } catch (error) {
      setCategoryMessage(
        error instanceof Error ? error.message : "Impossible d'enregistrer la catégorie.",
      );
    } finally {
      setSavingCategory(false);
    }
  }

  async function deleteCategory(category: BusinessCategory) {
    if (!window.confirm(`Supprimer la catégorie « ${category.name} » ?`)) return;
    setDeletingCategoryId(category._id);
    setCategoryMessage("");
    try {
      const response = await fetch("/api/admin-categories", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId: category._id }),
      });
      if (response.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!response.ok) throw new Error(await responseError(response));
      setBusinessCategories((current) =>
        current.filter((item) => item._id !== category._id),
      );
      if (selectedCategory?._id === category._id) resetCategoryForm();
      setCategoryMessage(
        "Catégorie supprimée. Les commandes déjà passées conservent leur catégorie.",
      );
    } catch (error) {
      setCategoryMessage(
        error instanceof Error ? error.message : "Impossible de supprimer la catégorie.",
      );
    } finally {
      setDeletingCategoryId(null);
    }
  }

  async function deleteOrder(order: AdminOrder) {
    const confirmed = window.confirm(
      `Supprimer définitivement la commande de ${order.customerName} (${order.designName}) ? ` +
      "Cela supprimera la commande, son lien QR et ses fichiers de DisplayJá. " +
      "Cela n’annule ni ne rembourse une transaction Mercado Pago.",
    );
    if (!confirmed) return;

    setDeletingOrderId(order.id);
    setDashboardError("");
    try {
      const response = await fetch("/api/admin-orders", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id }),
      });
      if (response.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!response.ok) throw new Error(await responseError(response));
      setOrders((current) => current.filter((item) => item.id !== order.id));
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : "Impossible de supprimer la commande.");
    } finally {
      setDeletingOrderId(null);
    }
  }

  useEffect(() => {
    if (!authenticated) return;
    void Promise.all([loadOrders(), loadDesigns(), loadBusinessCategories()]);
  }, [authenticated]);

  async function onLogin(event: FormEvent) {
    event.preventDefault();
    setLoginBusy(true);
    setLoginError("");
    try {
      const response = await fetch("/api/admin-login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      setPassword("");
      setAuthenticated(true);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Connexion impossible.");
    } finally {
      setLoginBusy(false);
    }
  }

  async function onLogout() {
    try {
      const response = await fetch("/api/admin-logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error(await responseError(response));
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : "La déconnexion a échoué.");
    } finally {
      setAuthenticated(false);
      setOrders([]);
      setDesigns([]);
    }
  }

  function triggerDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function downloadOrderQr(order: AdminOrder) {
    if (!order.qrSlug) {
      setDashboardError("Le QR code n’est pas disponible pour cette commande.");
      return;
    }

    setDownloadingQrId(order.id);
    setDashboardError("");
    try {
      let qrValue = order.destinationUrl;
      if (order.wifiSummary) {
        const wifiResponse = await fetch(
          `/api/admin-orders?wifiQrOrderId=${encodeURIComponent(order.id)}`,
          { credentials: "same-origin" },
        );
        if (wifiResponse.status === 401) {
          setAuthenticated(false);
          return;
        }
        if (!wifiResponse.ok) throw new Error(await responseError(wifiResponse));
        const { qrPayload } = (await wifiResponse.json()) as { qrPayload: string };
        qrValue = qrPayload;
      }
      const dataUrl = await QRCode.toDataURL(qrValue, {
        errorCorrectionLevel: order.wifiSummary ? "M" : "H",
        width: 1200,
        margin: 4,
      });
      const response = await fetch(dataUrl);
      if (!response.ok) throw new Error("La création du PNG a échoué.");
      triggerDownload(await response.blob(), `qr-${order.qrSlug}.png`);
    } catch (error) {
      setDashboardError(error instanceof Error
        ? error.message
        : "Impossible de générer le QR code.");
    } finally {
      setDownloadingQrId(null);
    }
  }

  async function downloadProductImage(design: AdminDesign, format: "png" | "svg") {
    setDashboardError("");
    if (design.imageUrl) {
      try {
        const response = await fetch(design.imageUrl);
        if (!response.ok) throw new Error("Le téléchargement de l’image a échoué.");
        const blob = await response.blob();
        const extension: Record<string, string> = {
          "image/jpeg": "jpg",
          "image/png": "png",
          "image/svg+xml": "svg",
          "image/webp": "webp",
          "image/avif": "avif",
        };
        triggerDownload(
          blob,
          `display-${design.key}.${extension[blob.type] ?? "png"}`,
        );
      } catch {
        setDashboardError("Impossible de télécharger l’image importée du modèle.");
      }
      return;
    }
    const preview = document
      .getElementById(`admin-design-preview-${design._id}`)
      ?.querySelector("svg");
    if (!preview) {
      setDashboardError("L’image du modèle n’est pas disponible.");
      return;
    }

    const image = preview.cloneNode(true) as SVGSVGElement;
    image.setAttribute("width", "1200");
    image.setAttribute("height", "1680");
    const svgBlob = new Blob([new XMLSerializer().serializeToString(image)], {
      type: "image/svg+xml;charset=utf-8",
    });
    const filename = `display-${design.key}`;

    if (format === "svg") {
      triggerDownload(svgBlob, `${filename}.svg`);
      return;
    }

    const svgUrl = URL.createObjectURL(svgBlob);
    const renderedImage = new Image();
    renderedImage.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 1680;
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(svgUrl);
        setDashboardError("Impossible de préparer l’image PNG.");
        return;
      }

      context.drawImage(renderedImage, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((pngBlob) => {
        URL.revokeObjectURL(svgUrl);
        if (!pngBlob) {
          setDashboardError("Le navigateur n’a pas pu générer l’image PNG.");
          return;
        }
        triggerDownload(pngBlob, `${filename}.png`);
      }, "image/png");
    };
    renderedImage.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      setDashboardError("Impossible de générer l’image du modèle.");
    };
    renderedImage.src = svgUrl;
  }

  function startNewModel() {
    setSelectedDesign(null);
    setModelForm(EMPTY_MODEL);
    productImagesRef.current.forEach((image) => {
      if (image.url.startsWith("blob:")) URL.revokeObjectURL(image.url);
    });
    setProductImages([]);
    galleryImagesRef.current.forEach((image) => {
      if (image.url.startsWith("blob:")) URL.revokeObjectURL(image.url);
    });
    setGalleryImages([]);
    setModelMessage("");
  }

  function editModel(design: AdminDesign) {
    setSelectedDesign(design);
    productImagesRef.current.forEach((image) => {
      if (image.url.startsWith("blob:")) URL.revokeObjectURL(image.url);
    });
    galleryImagesRef.current.forEach((image) => {
      if (image.url.startsWith("blob:")) URL.revokeObjectURL(image.url);
    });
    const category = businessCategories.find(
      (item) => normalizeCategory(item.name) === normalizeCategory(design.category),
    );
    const storedImages = design.images?.filter(
      (image): image is { storageId: string; url: string; linkType?: LinkType; alt?: string } => !!image.url,
    ) ?? [];
    setProductImages(
      storedImages.length
        ? storedImages.map((image) => ({
            storageId: image.storageId,
            url: image.url,
            linkType: image.linkType && category?.linkTypes.includes(image.linkType)
              ? image.linkType!
              : "",
            alt: image.alt ?? "",
          }))
        : design.imageStorageId && design.imageUrl
          ? [{ storageId: design.imageStorageId, url: design.imageUrl, linkType: "", alt: "" }]
          : [],
    );
    setGalleryImages(
      (design.galleryImages ?? [])
        .filter((image): image is { storageId: string; url: string; alt?: string } => !!image.url)
        .map((image) => ({
          storageId: image.storageId,
          url: image.url,
          alt: image.alt ?? "",
        })),
    );
    setModelForm({
      key: design.key,
      name: design.name,
      shortDescription: design.description,
      longDescription: design.longDescription ?? design.description,
      category: category?.name ?? "",
      price: (design.priceCents / 100).toFixed(2).replace(".", ","),
      template: design.template ?? design.key,
      active: design.active,
    });
    setModelMessage("");
  }

  function onImageChange(files: FileList | null) {
    setModelMessage("");
    if (!files) return;
    const validImages: ModelImage[] = [];
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      const problem = validateFile(file, LOGO_TYPES, 5);
      if (problem) {
        errors.push(`${file.name}: ${problem}`);
      } else {
        validImages.push({ file, url: URL.createObjectURL(file), linkType: "", alt: "" });
      }
    }
    setProductImages((current) => [...current, ...validImages]);
    if (errors.length) setModelMessage(errors.join(" "));
  }

  function onGalleryImageChange(files: FileList | null) {
    setModelMessage("");
    if (!files) return;
    const validImages: GalleryImage[] = [];
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      const problem = validateFile(file, LOGO_TYPES, 5);
      if (problem) {
        errors.push(`${file.name}: ${problem}`);
      } else {
        validImages.push({ file, url: URL.createObjectURL(file), alt: "" });
      }
    }
    setGalleryImages((current) => [...current, ...validImages]);
    if (errors.length) setModelMessage(errors.join(" "));
  }

  function removeGalleryImage(index: number) {
    setGalleryImages((current) => {
      const removed = current[index];
      if (removed?.url.startsWith("blob:")) URL.revokeObjectURL(removed.url);
      return current.filter((_, imageIndex) => imageIndex !== index);
    });
  }

  function removeProductImage(index: number) {
    setProductImages((current) => {
      const removed = current[index];
      if (removed?.url.startsWith("blob:")) URL.revokeObjectURL(removed.url);
      return current.filter((_, imageIndex) => imageIndex !== index);
    });
  }

  function changeModelCategory(categoryName: string) {
    const category = businessCategories.find((item) => item.name === categoryName);
    setModelForm((current) => ({ ...current, category: categoryName }));
    setProductImages((current) =>
      current.map((image) => ({
        ...image,
        linkType:
          image.linkType && category?.linkTypes.includes(image.linkType)
            ? image.linkType
            : "",
      })),
    );
  }

  async function saveModel(event: FormEvent) {
    event.preventDefault();
    setSavingModel(true);
    setModelMessage("");
    const price = Number(modelForm.price.replace(",", "."));
    const priceCents = Math.round(price * 100);
    if (!Number.isFinite(price) || priceCents < 1) {
      setModelMessage("Saisissez un prix valide supérieur à zéro.");
      setSavingModel(false);
      return;
    }
    const category = businessCategories.find((item) => item.name === modelForm.category);
    if (!category) {
      setModelMessage("Choisissez un type de commerce dans la liste.");
      setSavingModel(false);
      return;
    }
    if (
      productImages.some(
        (image) => !image.linkType || !category.linkTypes.includes(image.linkType),
      )
    ) {
      setModelMessage("Choisissez un type de lien valide pour chaque photo.");
      setSavingModel(false);
      return;
    }

    try {
      const imageStorageIds: string[] = [];
      for (const image of productImages) {
        if ("storageId" in image) {
          imageStorageIds.push(image.storageId);
        } else {
          const uploadUrlResponse = await fetch("/api/admin-image-upload", {
            method: "POST",
            credentials: "same-origin",
          });
          if (uploadUrlResponse.status === 401) {
            setAuthenticated(false);
            return;
          }
          if (!uploadUrlResponse.ok) {
            throw new Error(await responseError(uploadUrlResponse));
          }
          const { uploadUrl } = (await uploadUrlResponse.json()) as { uploadUrl: string };
          imageStorageIds.push(await uploadFile(uploadUrl, image.file));
        }
      }
      const galleryImageStorageIds: string[] = [];
      for (const image of galleryImages) {
        if ("storageId" in image) {
          galleryImageStorageIds.push(image.storageId);
        } else {
          const uploadUrlResponse = await fetch("/api/admin-image-upload", {
            method: "POST",
            credentials: "same-origin",
          });
          if (uploadUrlResponse.status === 401) {
            setAuthenticated(false);
            return;
          }
          if (!uploadUrlResponse.ok) {
            throw new Error(await responseError(uploadUrlResponse));
          }
          const { uploadUrl } = (await uploadUrlResponse.json()) as { uploadUrl: string };
          galleryImageStorageIds.push(await uploadFile(uploadUrl, image.file));
        }
      }

      const payload = {
        key: modelForm.key,
        designId: selectedDesign?._id,
        name: modelForm.name,
        description: modelForm.shortDescription,
        longDescription: modelForm.longDescription,
        category: modelForm.category,
        priceCents,
        template: modelForm.template,
        active: modelForm.active,
        imageStorageIds,
        imageLinkTypes: productImages.map((image) => image.linkType),
        imageAltTexts: productImages.map((image) => image.alt.trim()),
        galleryImageStorageIds,
        galleryImageAltTexts: galleryImages.map((image) => image.alt.trim()),
      };
      const response = await fetch("/api/admin-designs", {
        method: selectedDesign ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (response.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!response.ok) throw new Error(await responseError(response));
      await loadDesigns();
      startNewModel();
      setModelMessage(selectedDesign ? "Modèle mis à jour." : "Modèle ajouté au catalogue.");
    } catch (error) {
      setModelMessage(error instanceof Error ? error.message : "Impossible d'enregistrer le modèle.");
    } finally {
      setSavingModel(false);
    }
  }

  async function deleteModel(design: AdminDesign) {
    if (!window.confirm(`Retirer le modèle « ${design.name} » de la bibliothèque ?`)) return;

    setDeletingDesignId(design._id);
    setModelMessage("");
    try {
      const response = await fetch("/api/admin-designs", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ designId: design._id }),
      });
      if (response.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!response.ok) throw new Error(await responseError(response));
      const result = (await response.json()) as { archived: boolean };

      setDesigns((current) => current.filter((item) => item._id !== design._id));
      if (selectedDesign?._id === design._id) {
        startNewModel();
      }
      setModelMessage(result.archived
        ? `Modèle « ${design.name} » retiré du catalogue. Les commandes historiques sont conservées.`
        : `Modèle « ${design.name} » supprimé.`);
    } catch (error) {
      setModelMessage(error instanceof Error ? error.message : "Impossible de supprimer le modèle.");
    } finally {
      setDeletingDesignId(null);
    }
  }

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((order) =>
      (!term ||
        [
          order.customerName,
          order.email,
          order.phone,
          order.businessName,
          order.businessCategory,
          order.destinationType,
          order.designName,
          order.id,
          order.paymentId,
        ].some((value) => value.toLowerCase().includes(term))) &&
      (!businessCategoryFilter || order.businessCategory === businessCategoryFilter) &&
      (!destinationTypeFilter || order.destinationType === destinationTypeFilter),
    );
  }, [orders, search, businessCategoryFilter, destinationTypeFilter]);

  const orderBusinessCategories = useMemo(
    () => [...new Set(orders.map((order) => order.businessCategory).filter(Boolean))].sort(),
    [orders],
  );
  const orderDestinationTypes = useMemo(
    () =>
      [
        ...new Set([
          ...LINK_TYPES.map((type) => type.value),
          ...orders.map((order) => order.destinationType).filter(Boolean),
        ]),
      ].sort(),
    [orders],
  );

  function linkTypeLabel(value: string) {
    return LINK_TYPES.find((type) => type.value === value)?.label ?? value;
  }

  if (checkingSession) {
    return <section className="container"><p>Vérification de la session…</p></section>;
  }

  if (!authenticated) {
    return (
      <section className="container admin-login-wrap">
        <form className="admin-login form" onSubmit={onLogin}>
          <span className="tag">Administration</span>
          <h1>Connexion administrateur</h1>
          <p className="hint">Accès réservé à {ADMIN_EMAIL}.</p>
          <label>
            Adresse e-mail
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            Mot de passe
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {loginError && <p className="error">{loginError}</p>}
          <button className="btn" type="submit" disabled={loginBusy}>
            {loginBusy ? "Connexion…" : "Se connecter"}
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="container admin-shell">
      <div className="admin-heading">
        <div>
          <span className="tag">Administration</span>
          <h1>Tableau de bord</h1>
          <p className="hint">Connecté en tant que {ADMIN_EMAIL}</p>
        </div>
        <button className="btn secondary" type="button" onClick={onLogout}>
          Déconnexion
        </button>
      </div>

      <div className="admin-tabs" role="tablist" aria-label="Sections d'administration">
        <button
          className={tab === "orders" ? "admin-tab active" : "admin-tab"}
          type="button"
          role="tab"
          aria-selected={tab === "orders"}
          onClick={() => setTab("orders")}
        >
          Commandes et paiements
        </button>
        <button
          className={tab === "designs" ? "admin-tab active" : "admin-tab"}
          type="button"
          role="tab"
          aria-selected={tab === "designs"}
          onClick={() => setTab("designs")}
        >
          Modèles
        </button>
        <button
          className={tab === "categories" ? "admin-tab active" : "admin-tab"}
          type="button"
          role="tab"
          aria-selected={tab === "categories"}
          onClick={() => setTab("categories")}
        >
          Catégories de commandes
        </button>
      </div>

      {dashboardError && <p className="error">{dashboardError}</p>}

      {tab === "orders" ? (
        <section className="admin-section" aria-label="Commandes">
          <div className="admin-section-heading">
            <div>
              <h2>Commandes</h2>
              <p className="hint">Coordonnées, paiement, URL originale du QR et destination demandée.</p>
            </div>
            <div className="admin-order-filters">
              <label className="admin-search">
                Rechercher
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Client, e-mail, modèle…"
                />
              </label>
              <label>
                Type de commerce
                <select
                  value={businessCategoryFilter}
                  onChange={(event) => setBusinessCategoryFilter(event.target.value)}
                >
                  <option value="">Tous</option>
                  {orderBusinessCategories.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </label>
              <label>
                Type de lien
                <select
                  value={destinationTypeFilter}
                  onChange={(event) => setDestinationTypeFilter(event.target.value)}
                >
                  <option value="">Tous</option>
                  {orderDestinationTypes.map((type) => (
                    <option key={type} value={type}>{linkTypeLabel(type)}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {ordersLoading && orders.length === 0 && <p>Chargement des commandes…</p>}
          {!ordersLoading && orders.length === 0 && <p className="notice">Aucune commande trouvée.</p>}

          <div className="admin-order-list">
            {filteredOrders.map((order) => {
              const qrUrl = order.qrSlug
                ? `${window.location.origin}/q/${order.qrSlug}`
                : "";
              const destinationLink = safeHttpUrl(order.destinationUrl);
              const logoLink = order.logoUrl ? safeHttpUrl(order.logoUrl) : null;
              return (
                <article className="admin-order" key={order.id}>
                  <div className="admin-order-heading">
                    <div>
                      <h3>{order.designName} · {order.quantity} unité(s)</h3>
                      <p className="hint">
                        {new Date(order.createdAt).toLocaleString("fr-FR")} · {order.id}
                      </p>
                    </div>
                    <div className="admin-order-total">
                      <strong>{brl(order.totalCents)}</strong>
                      <span className={`admin-status status-${order.status}`}>
                        {STATUS_LABELS[order.status] ?? order.status}
                      </span>
                      <button
                        className="btn danger"
                        type="button"
                        disabled={deletingOrderId !== null}
                        onClick={() => void deleteOrder(order)}
                      >
                        {deletingOrderId === order.id ? "Suppression…" : "Supprimer la commande"}
                      </button>
                    </div>
                  </div>

                  <div className="admin-order-grid">
                    <div>
                      <h4>Client</h4>
                      <p>{order.customerName}</p>
                      {order.customerDocument && (
                        <p>{order.customerDocumentType}: {order.customerDocument}</p>
                      )}
                      <p><a href={`mailto:${order.email}`}>{order.email}</a></p>
                      {order.phone && <p><a href={`tel:${order.phone}`}>{order.phone}</a></p>}
                      <p>{order.businessName}</p>
                      {order.businessCategory && <p>Type de commerce : {order.businessCategory}</p>}
                      {order.destinationType && (
                        <p>Type de lien : {linkTypeLabel(order.destinationType)}</p>
                      )}
                      <p>{order.shippingAddress}</p>
                    </div>
                    <div>
                      <h4>Paiement</h4>
                      <p>Statut : {STATUS_LABELS[order.status] ?? order.status}</p>
                      <p>ID paiement : {order.paymentId || "—"}</p>
                      <p>Référence : {order.preferenceId || "—"}</p>
                    </div>
                    <div>
                      <h4>QR code et redirection</h4>
                      {order.wifiSummary ? (
                        <div>
                          <p>
                            <strong>Wi-Fi (SSID) :</strong> {order.wifiSummary.ssid} (
                            {order.wifiSummary.security}
                            {order.wifiSummary.hidden ? ", masqué" : ""})
                          </p>
                          <p className="hint">
                            Statut : {order.wifiSummary.enabled ? "Activé" : "Désactivé"} · Mot de
                            passe visible : {order.wifiSummary.showPassword ? "Oui" : "Non"}
                          </p>
                          {qrUrl && (
                            <p className="hint">
                              Page Wi-Fi NFC :{" "}
                              <a href={`/wifi/${order.qrSlug}`} target="_blank" rel="noreferrer">
                                /wifi/{order.qrSlug}
                              </a>
                            </p>
                          )}
                          <div className="admin-qr-downloads">
                            <button
                              className="btn secondary"
                              type="button"
                              disabled={downloadingQrId !== null}
                              onClick={() => void downloadOrderQr(order)}
                            >
                              {downloadingQrId === order.id ? "Génération…" : "Télécharger QR Wi-Fi PNG"}
                            </button>
                          </div>
                        </div>
                      ) : qrUrl ? (
                        <>
                          <div className="admin-order-qr">
                            <svg
                              viewBox="0 0 100 100"
                              role="img"
                              aria-label={`QR code de la commande ${order.designName}`}
                            >
                              <rect width="100" height="100" fill="#fff" />
                              <QrSvg value={order.destinationUrl} x={4} y={4} size={92} />
                            </svg>
                            <div>
                              <p className="hint">
                                {order.destinationUrl.startsWith("000201")
                                  ? "Code Pix copia e cola encodé dans le QR code :"
                                  : "Adresse directement encodée dans le QR code :"}
                              </p>
                              {order.destinationUrl.startsWith("000201") ? (
                                <code className="pix-payload">{order.destinationUrl}</code>
                              ) : (
                                <p>
                                  <a href={destinationLink ?? order.destinationUrl} target="_blank" rel="noreferrer">
                                    {order.destinationUrl}
                                  </a>
                                </p>
                              )}
                              {qrUrl && (
                                <p className="hint">Lien de redirection DisplayJá (utilisé par la tag NFC) : {qrUrl}</p>
                              )}
                              <div className="admin-qr-downloads">
                                <button
                                  className="btn secondary"
                                  type="button"
                                  disabled={downloadingQrId !== null}
                                  onClick={() => void downloadOrderQr(order)}
                                >
                                  {downloadingQrId === order.id ? "Génération…" : "Télécharger PNG"}
                                </button>
                                {order.destinationUrl.startsWith("000201") && (
                                  <button
                                    className="btn secondary"
                                    type="button"
                                    onClick={() => {
                                      void navigator.clipboard
                                        .writeText(order.destinationUrl)
                                        .then(() => setCopiedPixOrderId(order.id))
                                        .catch(() => setDashboardError("Impossible de copier le code Pix."));
                                    }}
                                  >
                                    {copiedPixOrderId === order.id ? "Code Pix copié" : "Copier le code Pix"}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <p>QR indisponible</p>
                      )}
                      <p>Scans : {order.scans}</p>
                      <h4>{order.destinationUrl.startsWith("000201") ? "Code Pix BR Code" : "Redirection demandée"}</h4>
                      {order.destinationUrl.startsWith("000201") ? (
                        <code className="pix-payload">{order.destinationUrl}</code>
                      ) : destinationLink ? (
                        <p><a href={destinationLink} target="_blank" rel="noreferrer">{order.destinationUrl}</a></p>
                      ) : (
                        <p>{order.destinationUrl || "—"}</p>
                      )}
                    </div>
                    <div>
                      <h4>{order.designKey === "customizado" ? "Personnalisation" : "Fichiers du client"}</h4>
                      {order.selectedDesignImageUrl && (
                        <div className="admin-ordered-image">
                          <p><strong>Photo/version commandée :</strong></p>
                          <a href={order.selectedDesignImageUrl} target="_blank" rel="noreferrer">
                            <img src={order.selectedDesignImageUrl} alt={`Photo commandée pour ${order.designName}`} />
                          </a>
                        </div>
                      )}
                      {order.designKey === "customizado" && (
                        <>
                          <p><strong>Commerce :</strong> {order.businessName}</p>
                          <p>{order.personalizationNotes || "Aucune instruction particulière."}</p>
                        </>
                      )}
                      {logoLink && <p><a href={logoLink} target="_blank" rel="noreferrer">Ouvrir le logo</a></p>}
                      {order.extraFiles.map((file, index) => {
                        const fileLink = file.url ? safeHttpUrl(file.url) : null;
                        return fileLink ? (
                          <p key={file.id}>
                            <a href={fileLink} target="_blank" rel="noreferrer">
                              Ouvrir le fichier envoyé {index + 1}
                            </a>
                          </p>
                        ) : null;
                      })}
                      {order.designKey !== "customizado" &&
                        !logoLink &&
                        order.extraFiles.length === 0 && <p>—</p>}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredOrders.length === 0 && orders.length > 0 && (
            <p className="notice">Aucune commande ne correspond à cette recherche.</p>
          )}
          {!ordersDone && (
            <button
              className="btn secondary"
              type="button"
              onClick={() => void loadOrders(orderCursor, true)}
              disabled={ordersLoading}
            >
              {ordersLoading ? "Chargement…" : "Charger plus de commandes"}
            </button>
          )}
        </section>
      ) : tab === "designs" ? (
        <section className="admin-section" aria-label="Modèles de displays">
          <div className="admin-section-heading">
            <div>
              <h2>Modèles de displays</h2>
              <p className="hint">Créez un modèle de catalogue et choisissez son gabarit visuel.</p>
            </div>
            <button className="btn secondary" type="button" onClick={startNewModel}>
              Nouveau modèle
            </button>
          </div>

          <div className="admin-model-layout">
            <form className="form admin-model-form" onSubmit={saveModel}>
              <h3>{selectedDesign ? "Modifier le modèle" : "Ajouter un modèle"}</h3>
              <label>
                Clé du modèle
                <input
                  type="text"
                  required
                  pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                  maxLength={40}
                  disabled={!!selectedDesign}
                  value={modelForm.key}
                  onChange={(event) => setModelForm({ ...modelForm, key: event.target.value })}
                  placeholder="display-acrilico"
                />
              </label>
              {selectedDesign && <p className="hint">La clé ne peut pas être modifiée car des commandes peuvent y faire référence.</p>}
              <label>
                Nom
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={modelForm.name}
                  onChange={(event) => setModelForm({ ...modelForm, name: event.target.value })}
                />
              </label>
              <label>
                Type de commerce
                <select
                  required
                  value={modelForm.category}
                  disabled={categoriesLoading}
                  onChange={(event) => changeModelCategory(event.target.value)}
                >
                  <option value="">Choisir un type de commerce</option>
                  {businessCategories.map((category) => (
                    <option key={category._id} value={category.name}>{category.name}</option>
                  ))}
                </select>
              </label>
              {!categoriesLoading && businessCategories.length === 0 && (
                <p className="notice">Créez d’abord un type de commerce dans l’onglet Catégories.</p>
              )}
              <label>
                Description courte (affichée dans la bibliothèque)
                <textarea
                  required
                  maxLength={240}
                  rows={3}
                  value={modelForm.shortDescription}
                  onChange={(event) => setModelForm({ ...modelForm, shortDescription: event.target.value })}
                />
              </label>
              <label>
                Description détaillée (affichée sur la page du produit)
                <textarea
                  required
                  maxLength={700}
                  rows={5}
                  value={modelForm.longDescription}
                  onChange={(event) => setModelForm({ ...modelForm, longDescription: event.target.value })}
                />
                <span className="hint">{modelForm.longDescription.length}/700 caractères</span>
              </label>
              <div className="admin-model-image-preview">
                {productImages[0] ? (
                  <img src={productImages[0].url} alt={`Aperçu de ${modelForm.name || "ce modèle"}`} />
                ) : (
                  <DisplayPreview
                    designKey={modelForm.template}
                    businessName={modelForm.name || "Seu Negócio"}
                    tagline={modelForm.shortDescription || "Peça pelo celular"}
                    callToAction="Escaneie e peça"
                    primaryColor="#1c7ed6"
                    secondaryColor="#ffd43b"
                    qrUrl="https://exemplo.com/q/demo"
                  />
                )}
              </div>
              <label>
                Photos du produit (PNG, JPG, WEBP, AVIF ou SVG — 5 Mo max. par photo)
                <input
                  type="file"
                  accept={IMAGE_ACCEPT}
                  multiple
                  onChange={(event) => onImageChange(event.target.files)}
                />
              </label>
              {productImages.length > 0 && (
                <div className="admin-product-images">
                  {productImages.map((image, index) => (
                    <div className="admin-product-image" key={image.url}>
                      <img
                        src={image.url}
                        alt={image.alt.trim() || `Photo ${index + 1} de ${modelForm.name || "ce modèle"}`}
                      />
                      <label>
                        Sous-catégorie / type de lien
                        <select
                          required
                          value={image.linkType}
                          onChange={(event) => {
                            const linkType = event.target.value as LinkType | "";
                            setProductImages((current) =>
                              current.map((item, imageIndex) =>
                                imageIndex === index ? { ...item, linkType } : item,
                              ),
                            );
                          }}
                        >
                          <option value="">Choisir un type de lien</option>
                          {LINK_TYPES.filter((type) =>
                            businessCategories
                              .find((category) => category.name === modelForm.category)
                              ?.linkTypes.includes(type.value),
                          ).map((type) => (
                            <option key={type.value} value={type.value}>{type.label}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Texte alternatif (alt)
                        <input
                          type="text"
                          maxLength={200}
                          value={image.alt}
                          placeholder="Description de l’image (SEO / accessibilité)"
                          onChange={(event) => {
                            const alt = event.target.value;
                            setProductImages((current) =>
                              current.map((item, imageIndex) =>
                                imageIndex === index ? { ...item, alt } : item,
                              ),
                            );
                          }}
                        />
                      </label>
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={() => removeProductImage(index)}
                      >
                        Retirer
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <label>
                Photos supplémentaires de la fiche produit (sans type de lien; non affichées dans la bibliothèque ni proposées comme variantes à l’achat)
                <input
                  type="file"
                  accept={IMAGE_ACCEPT}
                  multiple
                  onChange={(event) => onGalleryImageChange(event.target.files)}
                />
              </label>
              {galleryImages.length > 0 && (
                <div className="admin-gallery-images">
                  {galleryImages.map((image, index) => (
                    <div className="admin-gallery-image" key={image.url}>
                      <img
                        src={image.url}
                        alt={
                          image.alt.trim() ||
                          `Photo complémentaire ${index + 1} de ${modelForm.name || "ce modèle"}`
                        }
                      />
                      <span>Photo complémentaire {index + 1}</span>
                      <label>
                        Texte alternatif (alt)
                        <input
                          type="text"
                          maxLength={200}
                          value={image.alt}
                          placeholder="Description de l’image"
                          onChange={(event) => {
                            const alt = event.target.value;
                            setGalleryImages((current) =>
                              current.map((item, imageIndex) =>
                                imageIndex === index ? { ...item, alt } : item,
                              ),
                            );
                          }}
                        />
                      </label>
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={() => removeGalleryImage(index)}
                      >
                        Retirer
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <label>
                Prix unitaire (R$)
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={modelForm.price}
                  onChange={(event) => setModelForm({ ...modelForm, price: event.target.value })}
                  placeholder="49,90"
                />
              </label>
              <label>
                Gabarit visuel
                <select
                  value={modelForm.template}
                  onChange={(event) => setModelForm({ ...modelForm, template: event.target.value })}
                >
                  {TEMPLATES.map((template) => (
                    <option key={template.value} value={template.value}>{template.label}</option>
                  ))}
                </select>
              </label>
              {selectedDesign && (
                <label className="admin-checkbox">
                  <input
                    type="checkbox"
                    checked={modelForm.active}
                    onChange={(event) => setModelForm({ ...modelForm, active: event.target.checked })}
                  />
                  Visible dans le catalogue
                </label>
              )}
              {modelMessage && <p className="notice">{modelMessage}</p>}
              <div className="admin-form-actions">
                <button className="btn" type="submit" disabled={savingModel}>
                  {savingModel ? "Enregistrement…" : selectedDesign ? "Enregistrer" : "Ajouter au catalogue"}
                </button>
                {selectedDesign && (
                  <button className="btn secondary" type="button" onClick={startNewModel}>
                    Annuler
                  </button>
                )}
              </div>
            </form>

            <div className="admin-design-list">
              {designsLoading && <p>Chargement des modèles…</p>}
              {!designsLoading && designs.length === 0 && <p className="notice">Aucun modèle.</p>}
              {designs.map((design) => (
                <article className="admin-design-row" key={design._id}>
                  <div className="admin-design-preview" id={`admin-design-preview-${design._id}`}>
                    {design.imageUrl ? (
                      <img src={design.imageUrl} alt={`Aperçu de ${design.name}`} />
                    ) : (
                      <DisplayPreview
                        designKey={design.template ?? design.key}
                        businessName="Seu Negócio"
                        tagline="Peça pelo celular"
                        callToAction="Escaneie e peça"
                        primaryColor="#1c7ed6"
                        secondaryColor="#ffd43b"
                        qrUrl="https://exemplo.com/q/demo"
                      />
                    )}
                  </div>
                  <div className="admin-design-info">
                    <div>
                      <strong>{design.name}</strong>
                      <span className={design.active ? "admin-status status-active" : "admin-status status-inactive"}>
                        {design.active ? "Actif" : "Désactivé"}
                      </span>
                    </div>
                    <p className="hint">{design.category} · {brl(design.priceCents)} · {design.key}</p>
                    <p>{design.description}</p>
                  </div>
                  <div className="admin-design-actions">
                    {design.imageUrl ? (
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={() => void downloadProductImage(design, "png")}
                      >
                        Télécharger l’image produit
                      </button>
                    ) : (
                      <>
                        <button
                          className="btn secondary"
                          type="button"
                          onClick={() => void downloadProductImage(design, "png")}
                        >
                          Télécharger l’aperçu PNG
                        </button>
                        <button
                          className="btn secondary"
                          type="button"
                          onClick={() => void downloadProductImage(design, "svg")}
                        >
                          Télécharger l’aperçu SVG
                        </button>
                      </>
                    )}
                    <button
                      className="btn secondary"
                      type="button"
                      disabled={categoriesLoading}
                      onClick={() => editModel(design)}
                    >
                      Modifier
                    </button>
                    <button
                      className="btn danger"
                      type="button"
                      disabled={deletingDesignId !== null}
                      onClick={() => void deleteModel(design)}
                    >
                      {deletingDesignId === design._id ? "Suppression…" : "Supprimer"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="admin-section" aria-label="Catégories de commandes">
          <div className="admin-section-heading">
            <div>
              <h2>Catégories de commandes</h2>
              <p className="hint">
                Créez des types de commerce et choisissez les types de lien autorisés pour chacun.
                Les clients choisiront ces catégories lors de la commande.
              </p>
            </div>
          </div>

          <div className="admin-model-layout">
            <form className="form admin-model-form" onSubmit={saveCategory}>
              <h3>{selectedCategory ? "Modifier la catégorie" : "Nouvelle catégorie"}</h3>
              <label>
                Type de commerce
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={categoryForm.name}
                  onChange={(event) =>
                    setCategoryForm({ ...categoryForm, name: event.target.value })
                  }
                  placeholder="Restaurant, café, loja…"
                />
              </label>
              <fieldset className="admin-link-type-options">
                <legend>Sous-catégories — types de lien</legend>
                {LINK_TYPES.map((type) => (
                  <label className="admin-checkbox" key={type.value}>
                    <input
                      type="checkbox"
                      checked={categoryForm.linkTypes.includes(type.value)}
                      onChange={(event) =>
                        setCategoryForm((current) => ({
                          ...current,
                          linkTypes: event.target.checked
                            ? [...current.linkTypes, type.value]
                            : current.linkTypes.filter((value) => value !== type.value),
                        }))
                      }
                    />
                    {type.label}
                  </label>
                ))}
              </fieldset>
              {categoryMessage && <p className="notice">{categoryMessage}</p>}
              <div className="admin-form-actions">
                <button
                  className="btn"
                  type="submit"
                  disabled={savingCategory || categoryForm.linkTypes.length === 0}
                >
                  {savingCategory ? "Enregistrement…" : selectedCategory ? "Enregistrer" : "Créer la catégorie"}
                </button>
                {selectedCategory && (
                  <button className="btn secondary" type="button" onClick={resetCategoryForm}>
                    Annuler
                  </button>
                )}
              </div>
            </form>

            <div className="admin-design-list">
              {categoriesLoading && <p>Chargement des catégories…</p>}
              {!categoriesLoading && businessCategories.length === 0 && (
                <p className="notice">Aucune catégorie créée pour le moment.</p>
              )}
              {businessCategories.map((category) => (
                <article className="admin-design-row" key={category._id}>
                  <div className="admin-design-info">
                    <strong>{category.name}</strong>
                    <p className="hint">
                      Sous-catégories :{" "}
                      {category.linkTypes.map(linkTypeLabel).join(", ")}
                    </p>
                  </div>
                  <div className="admin-design-actions">
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => editCategory(category)}
                    >
                      Modifier
                    </button>
                    <button
                      className="btn danger"
                      type="button"
                      disabled={deletingCategoryId !== null}
                      onClick={() => void deleteCategory(category)}
                    >
                      {deletingCategoryId === category._id ? "Suppression…" : "Supprimer"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </section>
  );
}
