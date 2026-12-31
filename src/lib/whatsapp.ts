export function normalizeWhatsappDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function formatDateBr(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function buildWhatsappUrl(phone: string, message: string): string {
  const digits = normalizeWhatsappDigits(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildClientBookingWhatsappMessage(params: {
  businessName: string;
  serviceName: string;
  date: string;
  startTime: string;
  endTime: string;
  customerName: string;
  notes?: string;
}): string {
  const lines = [
    `Olá, *${params.businessName}*! Gostaria de confirmar meu agendamento:`,
    ``,
    `• *Serviço:* ${params.serviceName}`,
    `• *Data:* ${formatDateBr(params.date)}`,
    `• *Horário:* ${params.startTime} às ${params.endTime}`,
    `• *Nome:* ${params.customerName}`,
  ];
  if (params.notes?.trim()) {
    lines.push(`• *Observações:* ${params.notes.trim()}`);
  }
  lines.push(``, `Aguardo a confirmação. Obrigado(a)!`);
  return lines.join("\n");
}

export function buildProviderConfirmWhatsappMessage(params: {
  businessName: string;
  serviceName: string;
  date: string;
  startTime: string;
  endTime: string;
  customerName: string;
  status: "pendente" | "confirmado" | "cancelado" | "concluido";
}): string {
  const dateBr = formatDateBr(params.date);
  if (params.status === "cancelado") {
    return `Olá, *${params.customerName}*! Informamos que o seu agendamento de *${params.serviceName}* em *${dateBr}* às *${params.startTime}* com *${params.businessName}* foi cancelado. Caso deseje remarcar, estamos à disposição!`;
  }
  return `Olá, *${params.customerName}*! Seu agendamento com *${params.businessName}* está confirmado:\n\n• *Serviço:* ${params.serviceName}\n• *Data:* ${dateBr}\n• *Horário:* ${params.startTime} às ${params.endTime}\n\nQualquer dúvida, responda por aqui!`;
}
