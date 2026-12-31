import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { brl } from "../lib/format";
import {
  buildClientBookingWhatsappMessage,
  buildWhatsappUrl,
  formatDateBr,
} from "../lib/whatsapp";

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getUpcomingOpenDates(
  enabledDays: number[],
  closedDates: string[],
  count = 6,
): Array<{ iso: string; label: string }> {
  const closedSet = new Set(closedDates);
  const enabledSet = new Set(enabledDays);
  const result: Array<{ iso: string; label: string }> = [];
  const weekdayShort = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  const cursor = new Date();
  for (let i = 0; i < 30 && result.length < count; i++) {
    const d = new Date(cursor);
    d.setDate(cursor.getDate() + i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const iso = `${y}-${m}-${day}`;
    const dow = d.getDay();
    if (enabledSet.has(dow) && !closedSet.has(iso)) {
      const label = i === 0 ? "Hoje" : i === 1 ? "Amanhã" : `${weekdayShort[dow]} ${day}/${m}`;
      result.push({ iso, label });
    }
  }
  return result;
}

interface BookingResult {
  businessName: string;
  providerWhatsapp: string;
  serviceName: string;
  date: string;
  startTime: string;
  endTime: string;
  customerName: string;
  notes?: string;
}

export default function BookingPublic() {
  const { slug = "" } = useParams();
  const normalizedSlug = slug.trim().toLowerCase();

  const provider = useQuery(
    api.booking.getPublicProviderBySlug,
    normalizedSlug ? { slug: normalizedSlug } : "skip",
  );

  const [selectedServiceId, setSelectedServiceId] = useState<Id<"bookingServices"> | undefined>(
    undefined,
  );
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIsoLocal);
  const [selectedTime, setSelectedTime] = useState<string>("");
  const [customerName, setCustomerName] = useState("");
  const [customerWhatsapp, setCustomerWhatsapp] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState<BookingResult | null>(null);

  const createAppointment = useMutation(api.booking.createAppointment);

  const quickDates = useMemo(() => {
    if (!provider) return [];
    return getUpcomingOpenDates(provider.enabledDays, provider.closedDates);
  }, [provider]);

  useEffect(() => {
    if (!provider) return;
    if (provider.services.length > 0 && !selectedServiceId) {
      setSelectedServiceId(provider.services[0]._id);
    }
  }, [provider, selectedServiceId]);

  useEffect(() => {
    if (quickDates.length > 0 && !quickDates.some((d) => d.iso === selectedDate)) {
      setSelectedDate(quickDates[0].iso);
    }
  }, [quickDates, selectedDate]);

  useEffect(() => {
    setSelectedTime("");
  }, [selectedDate, selectedServiceId]);

  const slots = useQuery(
    api.booking.getAvailableSlots,
    provider && selectedDate
      ? {
          slug: provider.slug,
          date: selectedDate,
          serviceId: selectedServiceId,
        }
      : "skip",
  );

  if (!normalizedSlug || provider === undefined) {
    return (
      <section className="container narrow link-public-wrap">
        <p>Carregando agenda…</p>
      </section>
    );
  }

  if (provider === null) {
    return (
      <section className="container narrow link-public-wrap">
        <article className="booking-card">
          <h1>Agenda indisponível</h1>
          <p className="hint">
            Esta página de agendamento não foi encontrada ou está temporariamente desativada.
          </p>
        </article>
      </section>
    );
  }

  if (booked) {
    const waMessage = buildClientBookingWhatsappMessage(booked);
    const waUrl = buildWhatsappUrl(booked.providerWhatsapp, waMessage);

    return (
      <section className="container narrow link-public-wrap">
        <article className="booking-card booking-success">
          <span className="tag">Pré-agendamento registrado</span>
          <h1>Falta só confirmar no WhatsApp</h1>
          <p className="hint">
            Seu horário foi reservado na agenda de <strong>{booked.businessName}</strong>. Clique
            abaixo para enviar os detalhes pelo WhatsApp e receber a confirmação.
          </p>

          <div className="booking-summary">
            <div>
              <span>Serviço</span>
              <strong>{booked.serviceName}</strong>
            </div>
            <div>
              <span>Data</span>
              <strong>{formatDateBr(booked.date)}</strong>
            </div>
            <div>
              <span>Horário</span>
              <strong>
                {booked.startTime} às {booked.endTime}
              </strong>
            </div>
            <div>
              <span>Cliente</span>
              <strong>{booked.customerName}</strong>
            </div>
          </div>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn booking-wa-btn"
          >
            Confirmar pelo WhatsApp
          </a>

          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              setBooked(null);
              setSelectedTime("");
              setNotes("");
            }}
          >
            Fazer outro agendamento
          </button>
        </article>
      </section>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTime) {
      setError("Escolha um horário disponível.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await createAppointment({
        slug: provider.slug,
        date: selectedDate,
        startTime: selectedTime,
        serviceId: selectedServiceId,
        customerName,
        customerWhatsapp,
        notes: notes.trim() || undefined,
      });
      setBooked({
        businessName: res.businessName,
        providerWhatsapp: res.providerWhatsapp,
        serviceName: res.serviceName,
        date: res.date,
        startTime: res.startTime,
        endTime: res.endTime,
        customerName: res.customerName,
        notes: notes.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível concluir o agendamento.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="container narrow link-public-wrap">
      <article className="booking-card">
        <header className="booking-header">
          <span className="tag">Agendamento online</span>
          <h1>{provider.businessName}</h1>
          {provider.description && <p className="hint">{provider.description}</p>}
        </header>

        <form className="form" onSubmit={handleSubmit}>
          {provider.services.length > 0 && (
            <fieldset>
              <legend>1. Escolha o serviço</legend>
              <div className="booking-services-list">
                {provider.services.map((service) => (
                  <label key={service._id} className="booking-service-option">
                    <input
                      type="radio"
                      name="service"
                      checked={selectedServiceId === service._id}
                      onChange={() => setSelectedServiceId(service._id)}
                    />
                    <div>
                      <strong>{service.name}</strong>
                      <span className="hint">
                        {service.durationMinutes} min
                        {service.priceCents !== undefined
                          ? ` · ${brl(service.priceCents)}`
                          : ""}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend>2. Escolha a data</legend>
            {quickDates.length > 0 && (
              <div className="booking-pills">
                {quickDates.map((d) => (
                  <button
                    key={d.iso}
                    type="button"
                    className={`booking-pill ${selectedDate === d.iso ? "active" : ""}`}
                    onClick={() => setSelectedDate(d.iso)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            )}
            <label>
              Ou selecione outra data
              <input
                type="date"
                min={getTodayIsoLocal()}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                required
              />
            </label>
          </fieldset>

          <fieldset>
            <legend>3. Horários disponíveis</legend>
            {slots === undefined ? (
              <p className="hint">Buscando horários…</p>
            ) : slots.length === 0 ? (
              <p className="hint">
                Nenhum horário disponível para {formatDateBr(selectedDate)}. Escolha outra data.
              </p>
            ) : (
              <div className="booking-slots-grid">
                {slots.map((slot) => (
                  <button
                    key={slot.startTime}
                    type="button"
                    className={`booking-slot-btn ${selectedTime === slot.startTime ? "active" : ""}`}
                    onClick={() => setSelectedTime(slot.startTime)}
                  >
                    {slot.startTime}
                  </button>
                ))}
              </div>
            )}
          </fieldset>

          <fieldset>
            <legend>4. Seus dados</legend>
            <label>
              Seu nome
              <input
                type="text"
                placeholder="Ex.: Maria Silva"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                required
              />
            </label>
            <label>
              Seu WhatsApp (com DDD)
              <input
                type="tel"
                placeholder="Ex.: (11) 99999-9999"
                value={customerWhatsapp}
                onChange={(e) => setCustomerWhatsapp(e.target.value)}
                required
              />
            </label>
            <label>
              Observações (opcional)
              <textarea
                rows={2}
                placeholder="Algum detalhe importante para o atendimento?"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
          </fieldset>

          {error && <p className="error">{error}</p>}

          <button type="submit" className="btn" disabled={submitting || !selectedTime}>
            {submitting ? "Reservando…" : "Agendar horário"}
          </button>
        </form>
      </article>
    </section>
  );
}
