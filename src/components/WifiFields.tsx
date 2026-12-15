import { useMemo, useState } from "react";
import { QrSvg } from "./DisplayPreview";
import { validateAndBuildWifiPayload, type WifiSecurity } from "../lib/wifi";

export type WifiFormValue = {
  ssid: string;
  security: WifiSecurity;
  password: string;
  hidden: boolean;
  showPassword: boolean;
  captivePortalUrl: string;
};

export const EMPTY_WIFI_FORM: WifiFormValue = {
  ssid: "",
  security: "WPA",
  password: "",
  hidden: false,
  showPassword: true,
  captivePortalUrl: "",
};

export default function WifiFields({
  value,
  onChange,
  disabled,
}: {
  value: WifiFormValue;
  onChange: (next: WifiFormValue) => void;
  disabled?: boolean;
}) {
  const [revealPassword, setRevealPassword] = useState(false);

  const result = useMemo(
    () =>
      validateAndBuildWifiPayload({
        ssid: value.ssid,
        security: value.security,
        password: value.password,
        hidden: value.hidden,
        showPassword: value.showPassword,
        captivePortalUrl: value.captivePortalUrl,
      }),
    [value],
  );

  const hasInput = value.ssid.trim().length > 0;

  return (
    <div className="pix-fields">
      <div className="pix-grid">
        <label>
          Nome da rede Wi-Fi (SSID)
          <input
            required
            type="text"
            maxLength={32}
            disabled={disabled}
            value={value.ssid}
            onChange={(event) => onChange({ ...value, ssid: event.target.value })}
            placeholder="Ex.: Hotel Sol Hospedes"
          />
          {hasInput && !result.ok && result.field === "ssid" && (
            <span className="field-error">{result.error}</span>
          )}
        </label>
        <label>
          Tipo de segurança
          <select
            disabled={disabled}
            value={value.security}
            onChange={(event) => {
              const security = event.target.value as WifiSecurity;
              onChange({
                ...value,
                security,
                password: security === "nopass" ? "" : value.password,
              });
            }}
          >
            <option value="WPA">WPA / WPA2 / WPA3</option>
            <option value="WEP">WEP</option>
            <option value="nopass">Rede aberta (sem senha)</option>
          </select>
        </label>
      </div>

      {value.security !== "nopass" && (
        <label>
          Senha do Wi-Fi
          <div className="wifi-password-row">
            <input
              required
              type={revealPassword ? "text" : "password"}
              maxLength={63}
              disabled={disabled}
              value={value.password}
              onChange={(event) => onChange({ ...value, password: event.target.value })}
              placeholder="Digite a senha exata da rede"
              autoComplete="new-password"
            />
            <button
              type="button"
              className="btn secondary"
              disabled={disabled}
              onClick={() => setRevealPassword((current) => !current)}
            >
              {revealPassword ? "Ocultar" : "Mostrar"}
            </button>
          </div>
          {hasInput && !result.ok && result.field === "password" && (
            <span className="field-error">{result.error}</span>
          )}
        </label>
      )}

      <div className="wifi-toggles">
        <label className="admin-checkbox">
          <input
            type="checkbox"
            disabled={disabled}
            checked={value.hidden}
            onChange={(event) => onChange({ ...value, hidden: event.target.checked })}
          />
          <span>Rede oculta (SSID não visível na busca)</span>
        </label>
        {value.security !== "nopass" && (
          <label className="admin-checkbox">
            <input
              type="checkbox"
              disabled={disabled}
              checked={value.showPassword}
              onChange={(event) =>
                onChange({ ...value, showPassword: event.target.checked })
              }
            />
            <span>Exibir e permitir copiar a senha na página do hóspede</span>
          </label>
        )}
      </div>

      <label>
        URL do portal de acesso / captive portal (opcional)
        <input
          type="text"
          inputMode="url"
          disabled={disabled}
          value={value.captivePortalUrl}
          onChange={(event) =>
            onChange({ ...value, captivePortalUrl: event.target.value })
          }
          placeholder="Ex.: https://portal.seuhotel.com.br"
        />
        {!result.ok && result.field === "captivePortalUrl" && (
          <span className="field-error">{result.error}</span>
        )}
        <span className="hint">
          O QR Code fornece apenas os parâmetros de conexão à rede Wi-Fi e não ignora
          portais de autenticação (número do quarto, voucher ou aceite de termos).
        </span>
      </label>

      {result.ok && (
        <div className="pix-preview">
          <svg
            viewBox="0 0 45 45"
            xmlns="http://www.w3.org/2000/svg"
            width={116}
            height={116}
            role="img"
            aria-label={`Prévia do QR Code Wi-Fi ${result.ssid}`}
          >
            <rect width={45} height={45} fill="#ffffff" />
            <QrSvg value={result.payload} x={6} y={6} size={33} color="#000000" />
          </svg>
          <div className="pix-preview-info">
            <strong>QR Code Wi-Fi pronto</strong>
            <p className="hint">
              Rede: <strong>{result.ssid}</strong> ·{" "}
              {result.security === "nopass" ? "Rede aberta" : result.security}
              {result.hidden ? " · Oculta" : ""}
            </p>
            <p className="hint">
              A conexão automática depende da compatibilidade do aparelho. A tag NFC
              abrirá a página pública de conexão com instruções para iPhone e Android.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
