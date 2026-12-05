export function brl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export const STATUS_LABEL: Record<string, string> = {
  aguardando_pagamento: "Aguardando pagamento",
  pago: "Pago — aguardando sua arte",
  em_producao: "Em produção",
  enviado: "Enviado",
  cancelado: "Cancelado",
};

export function qrUrlFor(slug: string): string {
  return `${window.location.origin}/q/${slug}`;
}
