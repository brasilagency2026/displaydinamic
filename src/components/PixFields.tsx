import { useMemo } from "react";
import { QrSvg } from "./DisplayPreview";
import {
  detectKeyType,
  generate,
  isPixPayload,
  parsePayload,
  type PixGenerateResult,
  type PixKeyType,
} from "../lib/pix";

export type PixFormValue = {
  keyType: "" | PixKeyType;
  key: string;
  name: string;
  city: string;
  amount: string;
  txid: string;
};

export const EMPTY_PIX_FORM: PixFormValue = {
  keyType: "",
  key: "",
  name: "",
  city: "",
  amount: "",
  txid: "",
};

const KEY_TYPE_OPTIONS: Array<{ value: "" | PixKeyType; label: string }> = [
  { value: "", label: "Detecção automática" },
  { value: "phone", label: "Telefone" },
  { value: "email", label: "E-mail" },
  { value: "cpf", label: "CPF" },
  { value: "cnpj", label: "CNPJ" },
  { value: "random", label: "Chave aleatória (EVP)" },
];

export function pixInitialValueFromPayload(
  payload?: string,
  defaults?: { name?: string; city?: string },
): PixFormValue {
  if (payload && isPixPayload(payload)) {
    const parsed = parsePayload(payload);
    const key = parsed.fields.sub26?.["01"] ?? "";
    const merchantName = parsed.fields["59"] ?? "";
    const merchantCity = parsed.fields["60"] ?? "";
    const amount = parsed.fields["54"] ?? "";
    const txid = parsed.fields.sub62?.["05"] ?? "";
    return {
      keyType: detectKeyType(key) ?? "",
      key,
      name: merchantName === "PIX" ? defaults?.name ?? "" : merchantName,
      city: merchantCity === "BRASILIA" ? defaults?.city ?? "" : merchantCity,
      amount: amount ? amount.replace(".", ",") : "",
      txid: txid === "***" ? "" : txid,
    };
  }
  return {
    ...EMPTY_PIX_FORM,
    name: defaults?.name ?? "",
    city: defaults?.city ?? "",
  };
}

export function evaluatePixForm(
  value: PixFormValue,
  fallback?: { name?: string; city?: string },
): PixGenerateResult {
  return generate({
    key: value.key,
    type: value.keyType || undefined,
    name: value.name.trim() || fallback?.name,
    city: value.city.trim() || fallback?.city,
    amount: value.amount,
    txid: value.txid,
  });
}

export default function PixFields({
  value,
  onChange,
  fallbackName,
  fallbackCity,
  disabled,
}: {
  value: PixFormValue;
  onChange: (next: PixFormValue) => void;
  fallbackName?: string;
  fallbackCity?: string;
  disabled?: boolean;
}) {
  const result = useMemo(
    () => evaluatePixForm(value, { name: fallbackName, city: fallbackCity }),
    [value, fallbackName, fallbackCity],
  );
  const hasInput = value.key.trim().length > 0;
  const detectedType = useMemo(() => detectKeyType(value.key), [value.key]);

  return (
    <div className="pix-fields">
      <div className="pix-grid">
        <label>
          Tipo de chave
          <select
            disabled={disabled}
            value={value.keyType}
            onChange={(event) =>
              onChange({ ...value, keyType: event.target.value as "" | PixKeyType })
            }
          >
            {KEY_TYPE_OPTIONS.map((option) => (
              <option key={option.value || "auto"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Chave Pix
          <input
            required
            type="text"
            disabled={disabled}
            value={value.key}
            onChange={(event) => onChange({ ...value, key: event.target.value })}
            placeholder="Telefone, e-mail, CPF, CNPJ ou chave aleatória"
          />
          {!value.keyType && detectedType && (
            <span className="hint">
              Tipo detectado:{" "}
              {KEY_TYPE_OPTIONS.find((item) => item.value === detectedType)?.label ??
                detectedType}
            </span>
          )}
          {hasInput && !result.ok && result.field === "key" && (
            <span className="field-error">{result.error}</span>
          )}
        </label>
      </div>

      <div className="pix-grid">
        <label>
          Nome do beneficiário
          <input
            type="text"
            maxLength={25}
            disabled={disabled}
            value={value.name}
            onChange={(event) => onChange({ ...value, name: event.target.value })}
            placeholder={fallbackName ? fallbackName.slice(0, 25) : "Opcional (máx. 25)"}
          />
        </label>
        <label>
          Cidade
          <input
            type="text"
            maxLength={15}
            disabled={disabled}
            value={value.city}
            onChange={(event) => onChange({ ...value, city: event.target.value })}
            placeholder={fallbackCity ? fallbackCity.slice(0, 15) : "Opcional (máx. 15)"}
          />
        </label>
      </div>

      <div className="pix-grid">
        <label>
          Valor (opcional)
          <input
            type="text"
            inputMode="decimal"
            disabled={disabled}
            value={value.amount}
            onChange={(event) => onChange({ ...value, amount: event.target.value })}
            placeholder="Em aberto (ou ex.: 25,90)"
          />
          {hasInput && !result.ok && result.field === "amount" && (
            <span className="field-error">{result.error}</span>
          )}
        </label>
        <label>
          Identificador da transferência (opcional)
          <input
            type="text"
            maxLength={25}
            disabled={disabled}
            value={value.txid}
            onChange={(event) => onChange({ ...value, txid: event.target.value })}
            placeholder="Ex.: BALCAO01"
          />
          {hasInput && !result.ok && result.field === "txid" && (
            <span className="field-error">{result.error}</span>
          )}
        </label>
      </div>

      {result.ok && (
        <div className="pix-preview">
          <svg
            viewBox="0 0 45 45"
            xmlns="http://www.w3.org/2000/svg"
            width={116}
            height={116}
            role="img"
            aria-label="Prévia do QR Code Pix"
          >
            <rect width={45} height={45} fill="#ffffff" />
            <QrSvg value={result.payload} x={6} y={6} size={33} color="#000000" />
          </svg>
          <div className="pix-preview-info">
            <strong>Pix copia e cola gerado</strong>
            <code className="pix-payload">{result.payload}</code>
            <p className="hint">
              Confira a chave Pix ({result.key}) antes de finalizar: o pagamento vai direto
              para ela. Código Pix estático gerado no padrão BR Code do Banco Central.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
