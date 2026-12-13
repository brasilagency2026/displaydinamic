import type { Id } from "../../convex/_generated/dataModel";

export const LOGO_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/avif",
  "image/svg+xml",
];
export const EXTRA_TYPES = [...LOGO_TYPES, "application/pdf"];
export const IMAGE_ACCEPT = [...LOGO_TYPES, ".avif"].join(",");
export const EXTRA_ACCEPT = [...EXTRA_TYPES, ".avif"].join(",");

export function resolveFileType(file: File): string {
  if (file.type) return file.type;
  if (file.name.toLowerCase().endsWith(".avif")) return "image/avif";
  return "";
}

export function isImageFile(file: File): boolean {
  return LOGO_TYPES.includes(resolveFileType(file));
}

export function validateFile(file: File, allowed: string[], maxMb: number): string | null {
  const fileType = resolveFileType(file);
  if (!allowed.includes(fileType)) {
    return (
      "Formato não aceito. Use PNG, JPG, WEBP, AVIF, SVG" +
      (allowed.includes("application/pdf") ? " ou PDF." : ".")
    );
  }
  if (file.size > maxMb * 1024 * 1024) {
    return `Arquivo muito grande (máximo ${maxMb} MB).`;
  }
  return null;
}

// Envia o arquivo para o armazenamento do Convex e devolve o storageId
export async function uploadFile(uploadUrl: string, file: File): Promise<Id<"_storage">> {
  const contentType = resolveFileType(file) || "application/octet-stream";
  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!response.ok) throw new Error("Falha no envio do arquivo. Tente novamente.");
  const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
  return storageId;
}
