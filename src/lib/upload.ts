import type { Id } from "../../convex/_generated/dataModel";

export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
export const EXTRA_TYPES = [...LOGO_TYPES, "application/pdf"];

export function validateFile(file: File, allowed: string[], maxMb: number): string | null {
  if (!allowed.includes(file.type)) {
    return "Formato não aceito. Use PNG, JPG, WEBP, SVG" + (allowed.includes("application/pdf") ? " ou PDF." : ".");
  }
  if (file.size > maxMb * 1024 * 1024) {
    return `Arquivo muito grande (máximo ${maxMb} MB).`;
  }
  return null;
}

// Envia o arquivo para o armazenamento do Convex e devolve o storageId
export async function uploadFile(uploadUrl: string, file: File): Promise<Id<"_storage">> {
  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!response.ok) throw new Error("Falha no envio do arquivo. Tente novamente.");
  const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
  return storageId;
}
