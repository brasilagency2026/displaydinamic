/*!
 * Wi-Fi QR Code (WIFI:T:...;S:...;P:...;H:...;;) and Web NFC helpers.
 */

export type WifiSecurity = "WPA" | "WEP" | "nopass";

export type WifiConfigInput = {
  ssid: string;
  security: WifiSecurity;
  password?: string;
  hidden: boolean;
  showPassword?: boolean;
  captivePortalUrl?: string;
};

export type WifiValidationResult =
  | {
      ok: true;
      ssid: string;
      security: WifiSecurity;
      password: string;
      hidden: boolean;
      captivePortalUrl?: string;
      payload: string;
    }
  | {
      ok: false;
      field: "ssid" | "password" | "captivePortalUrl";
      error: string;
    };

/**
 * Escapes reserved characters (\, ;, ,, :, ") for standard Wi-Fi QR payloads.
 */
export function escapeWifiValue(value: string): string {
  return value.replace(/([\\;,:"])/g, "\\$1");
}

/**
 * Normalizes and validates a Wi-Fi configuration, returning the standard QR payload.
 * Trims only accidental leading/trailing whitespace on SSID; preserves password verbatim.
 */
export function validateAndBuildWifiPayload(input: WifiConfigInput): WifiValidationResult {
  const ssid = input.ssid.trim();
  if (!ssid) {
    return { ok: false, field: "ssid", error: "Informe o nome da rede Wi-Fi (SSID)." };
  }
  if (ssid.length > 32) {
    return {
      ok: false,
      field: "ssid",
      error: "O nome da rede (SSID) deve ter no máximo 32 caracteres.",
    };
  }

  const security = input.security;
  const rawPassword = input.password ?? "";
  if (security !== "nopass") {
    if (!rawPassword) {
      return {
        ok: false,
        field: "password",
        error: "Informe a senha da rede Wi-Fi ou selecione rede aberta.",
      };
    }
    if (rawPassword.length > 63) {
      return {
        ok: false,
        field: "password",
        error: "A senha do Wi-Fi deve ter no máximo 63 caracteres.",
      };
    }
  }

  let captivePortalUrl: string | undefined;
  const rawPortal = input.captivePortalUrl?.trim() ?? "";
  if (rawPortal) {
    try {
      const parsed = new URL(/^https?:\/\//i.test(rawPortal) ? rawPortal : `https://${rawPortal}`);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Invalid protocol");
      }
      captivePortalUrl = parsed.toString();
    } catch {
      return {
        ok: false,
        field: "captivePortalUrl",
        error: "Informe uma URL válida (HTTP/HTTPS) para o portal de acesso.",
      };
    }
  }

  const hiddenFlag = input.hidden ? "true" : "false";
  const escapedSsid = escapeWifiValue(ssid);
  const payload =
    security === "nopass"
      ? `WIFI:T:nopass;S:${escapedSsid};H:${hiddenFlag};;`
      : `WIFI:T:${security};S:${escapedSsid};P:${escapeWifiValue(rawPassword)};H:${hiddenFlag};;`;

  return {
    ok: true,
    ssid,
    security,
    password: security === "nopass" ? "" : rawPassword,
    hidden: Boolean(input.hidden),
    captivePortalUrl,
    payload,
  };
}

export function isWebNfcSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    "NDEFReader" in window
  );
}

type NdefReaderLike = {
  write: (message: {
    records: Array<{ recordType: string; data: string }>;
  }) => Promise<void>;
};

export async function writeWifiUrlToNfcTag(url: string): Promise<void> {
  if (!isWebNfcSupported()) {
    throw new Error(
      "Web NFC não é compatível com este navegador ou dispositivo. Use a cópia da URL e grave manualmente em um aplicativo NFC.",
    );
  }
  const NdefCtor = (window as unknown as { NDEFReader: new () => NdefReaderLike }).NDEFReader;
  const reader = new NdefCtor();
  try {
    await reader.write({
      records: [{ recordType: "url", data: url }],
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "NotAllowedError") {
        throw new Error("Permissão NFC negada. Autorize o acesso NFC e tente novamente.");
      }
      if (error.name === "NotSupportedError") {
        throw new Error("Este aparelho não suporta gravação NFC neste navegador.");
      }
      if (error.name === "AbortError") {
        throw new Error("Gravação NFC cancelada antes de concluir.");
      }
      if (error.name === "NetworkError" || error.name === "NotReadableError") {
        throw new Error("Não foi possível gravar na etiqueta NFC. Mantenha o celular próximo até concluir.");
      }
    }
    throw new Error("Falha ao gravar a etiqueta NFC. Use um aplicativo de gravação NFC com a URL copiada.");
  }
}
