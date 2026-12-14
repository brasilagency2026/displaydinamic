/*!
 * Pix static BR Code generator (EMV QRCPS / BR Code, Banco Central do Brasil).
 * Adapted from pix-qr-code.skill (scripts/pix.js).
 */

export type PixKeyType = "phone" | "email" | "cpf" | "cnpj" | "random";

export type PixGenerateInput = {
  key: string;
  type?: PixKeyType;
  name?: string;
  city?: string;
  amount?: string | number;
  txid?: string;
};

export type PixGenerateResult =
  | {
      ok: true;
      payload: string;
      key: string;
      type: PixKeyType;
      name: string;
      city: string;
      amount: string;
      txid: string;
    }
  | {
      ok: false;
      field: "key" | "amount" | "txid";
      error: string;
    };

export type ParsedPixPayload = {
  crcOk: boolean;
  fields: Record<string, string> & {
    sub26?: Record<string, string>;
    sub62?: Record<string, string>;
  };
};

const TYPES: readonly PixKeyType[] = ["phone", "email", "cpf", "cnpj", "random"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

export function crc16(s: string): string {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
    }
  }
  return c.toString(16).toUpperCase().padStart(4, "0");
}

function tlv(id: string, value: string): string {
  if (value.length > 99) throw new Error(`Field ${id} is longer than 99 characters`);
  return id + String(value.length).padStart(2, "0") + value;
}

export function isValidCPF(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  for (let t = 9; t < 11; t++) {
    let s = 0;
    for (let i = 0; i < t; i++) s += +digits[i] * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== +digits[t]) return false;
  }
  return true;
}

export function isValidCNPJ(value: string): boolean {
  const c = String(value).toUpperCase();
  if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(c) || /^(.)\1{13}$/.test(c)) return false;
  const v = c.split("").map((ch) => ch.charCodeAt(0) - 48);
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const dv = (ws: number[]) => {
    let s = 0;
    for (let i = 0; i < ws.length; i++) s += v[i] * ws[i];
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(w1) === v[12] && dv(w2) === v[13];
}

export function detectKeyType(raw: string): PixKeyType | null {
  const v = String(raw || "").trim();
  if (!v) return null;
  if (v.includes("@")) return "email";
  if (UUID.test(v)) return "random";
  if (v[0] === "+") return "phone";
  const hasLetters = /[A-Za-z]/.test(v);
  const alnum = v.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const digits = v.replace(/\D/g, "");
  if (hasLetters && alnum.length === 14 && isValidCNPJ(alnum)) return "cnpj";
  if (!hasLetters && digits.length === 14) return "cnpj";
  if (!hasLetters && digits.length === 11) return isValidCPF(digits) ? "cpf" : "phone";
  if (
    digits.length === 10 ||
    ((digits.length === 12 || digits.length === 13) && digits.startsWith("55"))
  ) {
    return "phone";
  }
  return null;
}

export function normalizeKey(
  type: PixKeyType,
  raw: string,
): { key: string; error?: undefined } | { error: string; key?: undefined } {
  let v = String(raw || "").trim();
  if (!v) return { error: "Informe a chave Pix." };
  if (type === "email") {
    v = v.toLowerCase();
    if (!EMAIL.test(v) || v.length > 77) return { error: "E-mail inválido." };
    return { key: v };
  }
  if (type === "phone") {
    let d = v.replace(/\D/g, "");
    if (v[0] !== "+" && (d.length === 10 || d.length === 11)) d = "55" + d;
    if (!/^55\d{10,11}$/.test(d)) {
      return { error: "Telefone inválido. Use DDD + número, por exemplo (11) 91234-5678." };
    }
    return { key: "+" + d };
  }
  if (type === "cpf") {
    const c = v.replace(/\D/g, "");
    if (!isValidCPF(c)) return { error: "CPF inválido. Confira os 11 dígitos." };
    return { key: c };
  }
  if (type === "cnpj") {
    const n = v.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (!isValidCNPJ(n)) return { error: "CNPJ inválido. Confira os 14 caracteres." };
    return { key: n };
  }
  if (type === "random") {
    if (!UUID.test(v)) {
      return {
        error: "Chave aleatória inválida. Formato: 123e4567-e89b-12d3-a456-426614174000.",
      };
    }
    return { key: v.toLowerCase() };
  }
  return { error: "Tipo de chave desconhecido." };
}

export function cleanText(s: string | undefined, max: number): string {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function parseAmount(
  raw: string | number | null | undefined,
): { amount: string; error?: undefined } | { error: string; amount?: undefined } {
  if (raw === null || raw === undefined || raw === "") return { amount: "" };
  let v = typeof raw === "number" ? raw.toFixed(2) : String(raw).replace(/R\$|\s/g, "");
  if (!v) return { amount: "" };
  if (v.includes(",")) v = v.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return { error: "Valor inválido. Exemplo: 25,90." };
  const n = parseFloat(v);
  if (!(n > 0)) return { error: "O valor precisa ser maior que zero." };
  if (n > 9999999999.99) return { error: "Valor alto demais." };
  return { amount: n.toFixed(2) };
}

export function buildPayload(o: {
  key: string;
  name: string;
  city: string;
  amount: string;
  txid: string;
  description?: string;
}): string {
  let mai = tlv("00", "br.gov.bcb.pix") + tlv("01", o.key);
  if (o.description) mai += tlv("02", o.description);
  const p =
    tlv("00", "01") +
    tlv("01", "11") +
    tlv("26", mai) +
    tlv("52", "0000") +
    tlv("53", "986") +
    (o.amount ? tlv("54", o.amount) : "") +
    tlv("58", "BR") +
    tlv("59", o.name) +
    tlv("60", o.city) +
    tlv("62", tlv("05", o.txid)) +
    "6304";
  return p + crc16(p);
}

export function generate(input: PixGenerateInput): PixGenerateResult {
  const type = input.type || detectKeyType(input.key);
  if (!type || !TYPES.includes(type)) {
    return {
      ok: false,
      field: "key",
      error: "Não reconheci essa chave. Escolha o tipo: telefone, e-mail, CPF, CNPJ ou chave aleatória.",
    };
  }
  const k = normalizeKey(type, input.key);
  if (k.error !== undefined) return { ok: false, field: "key", error: k.error };
  const a = parseAmount(input.amount);
  if (a.error !== undefined) return { ok: false, field: "amount", error: a.error };
  const tx = String(input.txid || "").replace(/\s/g, "");
  if (tx && !/^[A-Za-z0-9]{1,25}$/.test(tx)) {
    return {
      ok: false,
      field: "txid",
      error: "O identificador aceita só letras e números, até 25 caracteres.",
    };
  }
  const out = {
    key: k.key,
    type,
    name: cleanText(input.name, 25) || "PIX",
    city: cleanText(input.city, 15) || "BRASILIA",
    amount: a.amount,
    txid: tx || "***",
  };
  return {
    ok: true,
    payload: buildPayload(out),
    ...out,
  };
}

export function parsePayload(payload: string): ParsedPixPayload {
  function readTlv(s: string): Record<string, string> {
    const out: Record<string, string> = {};
    let i = 0;
    while (i < s.length) {
      const id = s.substr(i, 2);
      const len = parseInt(s.substr(i + 2, 2), 10);
      if (isNaN(len) || i + 4 + len > s.length) throw new Error(`Invalid TLV at ${i}`);
      out[id] = s.substr(i + 4, len);
      i += 4 + len;
    }
    return out;
  }
  const body = payload.slice(0, -4);
  const given = payload.slice(-4);
  const fields = readTlv(payload) as ParsedPixPayload["fields"];
  if (fields["26"]) fields.sub26 = readTlv(fields["26"]);
  if (fields["62"]) fields.sub62 = readTlv(fields["62"]);
  return { crcOk: crc16(body) === given, fields };
}

export function isPixPayload(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed.startsWith("000201") || trimmed.length < 24 || trimmed.length > 512) {
    return false;
  }
  try {
    const parsed = parsePayload(trimmed);
    return parsed.crcOk && parsed.fields.sub26?.["00"]?.toLowerCase() === "br.gov.bcb.pix";
  } catch {
    return false;
  }
}
