import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { brl } from "../lib/format";
import {
  buildProviderConfirmWhatsappMessage,
  buildWhatsappUrl,
  formatDateBr,
} from "../lib/whatsapp";

const WEEKDAYS = [
  { day: 0, label: "Domingo" },
  { day: 1, label: "Segunda-feira" },
  { day: 2, label: "Terça-feira" },
  { day: 3, label: "Quarta-feira" },
  { day: 4, label: "Quinta-feira" },
  { day: 5, label: "Sexta-feira" },
  { day: 6, label: "Sábado" },
];

type DayRuleDraft = {
  dayOfWeek: number;
  enabled: boolean;
  startTime: string;
  endTime: string;
  breakStart: string;
  breakEnd: string;
};

type AppointmentStatus = "pendente" | "confirmado" | "cancelado" | "concluido";

const STATUS_LABEL: Record<AppointmentStatus, string> = {
  pendente: "Pendente",
  confirmado: "Confirmado",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

function defaultWeeklyRules(): DayRuleDraft[] {
  return WEEKDAYS.map(({ day }) => ({
    dayOfWeek: day,
    enabled: day >= 1 && day <= 6,
    startTime: "09:00",
    endTime: day === 6 ? "13:00" : "18:00",
    breakStart: day >= 1 && day <= 5 ? "12:00" : "",
    breakEnd: day >= 1 && day <= 5 ? "13:00" : "",
  }));
}

function DashboardContent() {
  const { isLoading: authLoading, isAuthenticated } = useConvexAuth();
  const dashboard = useQuery(
    api.booking.getMyProviderDashboard,
    isAuthenticated ? {} : "skip",
  );

  const upsertProfile = useMutation(api.booking.upsertProviderProfile);
  const upsertService = useMutation(api.booking.upsertService);
  const deleteService = useMutation(api.booking.deleteService);
  const saveRules = useMutation(api.booking.saveAvailabilityRules);
  const addException = useMutation(api.booking.addAvailabilityException);
  const removeException = useMutation(api.booking.removeAvailabilityException);
  const updateStatus = useMutation(api.booking.updateAppointmentStatus);

  const [tab, setTab] = useState<"appointments" | "availability" | "services" | "profile">(
    "appointments",
  );
  const [statusFilter, setStatusFilter] = useState<"all" | AppointmentStatus>("all");

  // Profile form state
  const [businessName, setBusinessName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [slotDurationMinutes, setSlotDurationMinutes] = useState(30);
  const [active, setActive] = useState(true);

  // Service form state
  const [serviceName, setServiceName] = useState("");
  const [serviceDuration, setServiceDuration] = useState(30);
  const [servicePriceReais, setServicePriceReais] = useState("");

  // Weekly availability draft
  const [rulesDraft, setRulesDraft] = useState<DayRuleDraft[]>(defaultWeeklyRules);

  // Exception form
  const [blockDate, setBlockDate] = useState("");
  const [blockNote, setBlockNote] = useState("");

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!dashboard?.provider) return;
    const p = dashboard.provider;
    setBusinessName(p.businessName);
    setSlug(p.slug);
    setDescription(p.description ?? "");
    setWhatsappNumber(p.whatsappNumber);
    setSlotDurationMinutes(p.slotDurationMinutes);
    setActive(p.active);

    if (dashboard.rules.length > 0) {
      const byDay = new Map(dashboard.rules.map((r) => [r.dayOfWeek, r]));
      setRulesDraft(
        WEEKDAYS.map(({ day }) => {
          const existing = byDay.get(day);
          if (!existing) {
            return {
              dayOfWeek: day,
              enabled: false,
              startTime: "09:00",
              endTime: "18:00",
              breakStart: "",
              breakEnd: "",
            };
          }
          return {
            dayOfWeek: day,
            enabled: existing.enabled,
            startTime: existing.startTime,
            endTime: existing.endTime,
            breakStart: existing.breakStart ?? "",
            breakEnd: existing.breakEnd ?? "",
          };
        }),
      );
    }
  }, [dashboard]);

  if (authLoading || (isAuthenticated && dashboard === undefined)) {
    return <p>Carregando seu painel…</p>;
  }

  if (!isAuthenticated) {
    return (
      <p className="notice">
        Sessão Clerk ativa, mas o token JWT para o Convex não foi validado. Verifique{" "}
        <code>CLERK_JWT_ISSUER_DOMAIN</code> no Convex e o JWT template <code>convex</code> no
        painel do Clerk.
      </p>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      await upsertProfile({
        slug,
        businessName,
        description: description.trim() || undefined,
        whatsappNumber,
        slotDurationMinutes: Number(slotDurationMinutes),
        active,
      });
      setFeedback("Perfil da agenda salvo com sucesso!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar perfil.");
    } finally {
      setSaving(false);
    }
  };

  if (!dashboard?.provider) {
    return (
      <article className="booking-card">
        <h2>Configure sua agenda</h2>
        <p className="hint">
          Preencha os dados abaixo para gerar seu link de agendamento e receber confirmações no
          WhatsApp.
        </p>
        <form className="form" onSubmit={handleSaveProfile}>
          <label>
            Nome do negócio ou profissional
            <input
              type="text"
              placeholder="Ex.: Barbearia do João"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              required
            />
          </label>
          <label>
            Link personalizado (slug)
            <input
              type="text"
              placeholder="Ex.: barbearia-do-joao"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              required
            />
          </label>
          <label>
            WhatsApp para confirmações (com DDD)
            <input
              type="tel"
              placeholder="Ex.: (11) 99999-9999"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              required
            />
          </label>
          <label>
            Duração padrão de cada horário (minutos)
            <input
              type="number"
              min={10}
              max={240}
              value={slotDurationMinutes}
              onChange={(e) => setSlotDurationMinutes(Number(e.target.value))}
              required
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" className="btn" disabled={saving}>
            {saving ? "Criando agenda…" : "Criar minha agenda"}
          </button>
        </form>
      </article>
    );
  }

  const publicPath = `/agendar/${dashboard.provider.slug}`;
  const publicFullUrl = `${window.location.origin}${publicPath}`;

  const filteredAppointments = dashboard.appointments.filter((a) =>
    statusFilter === "all" ? true : a.status === statusFilter,
  );

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      const parsedPrice = servicePriceReais.trim()
        ? Math.round(Number(servicePriceReais.replace(",", ".")) * 100)
        : undefined;
      await upsertService({
        name: serviceName,
        durationMinutes: Number(serviceDuration),
        priceCents: Number.isFinite(parsedPrice) ? parsedPrice : undefined,
        active: true,
      });
      setServiceName("");
      setServicePriceReais("");
      setFeedback("Serviço adicionado!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao adicionar serviço.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      await saveRules({
        rules: rulesDraft.map((r) => ({
          dayOfWeek: r.dayOfWeek,
          enabled: r.enabled,
          startTime: r.startTime,
          endTime: r.endTime,
          breakStart: r.breakStart || undefined,
          breakEnd: r.breakEnd || undefined,
        })),
      });
      setFeedback("Horários de atendimento atualizados!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar horários.");
    } finally {
      setSaving(false);
    }
  };

  const handleBlockDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockDate) return;
    setError(null);
    setFeedback(null);
    try {
      await addException({ date: blockDate, note: blockNote.trim() || undefined });
      setBlockDate("");
      setBlockNote("");
      setFeedback("Data bloqueada.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao bloquear data.");
    }
  };

  const handleStatusChange = async (
    appointmentId: Id<"appointments">,
    status: AppointmentStatus,
  ) => {
    setError(null);
    try {
      await updateStatus({ appointmentId, status });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar status.");
    }
  };

  return (
    <div className="booking-dashboard">
      <div className="booking-share-banner">
        <div>
          <strong>Seu link de agendamento:</strong>{" "}
          <Link to={publicPath} target="_blank">
            {publicFullUrl}
          </Link>
        </div>
        <div className="demo-actions">
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              void navigator.clipboard.writeText(publicFullUrl);
              setFeedback("Link copiado para a área de transferência!");
            }}
          >
            Copiar link
          </button>
          <Link to={publicPath} className="btn" target="_blank">
            Abrir agenda
          </Link>
        </div>
      </div>

      <div className="booking-tabs">
        <button
          type="button"
          className={`booking-pill ${tab === "appointments" ? "active" : ""}`}
          onClick={() => setTab("appointments")}
        >
          Agendamentos ({dashboard.appointments.length})
        </button>
        <button
          type="button"
          className={`booking-pill ${tab === "availability" ? "active" : ""}`}
          onClick={() => setTab("availability")}
        >
          Horários & Datas
        </button>
        <button
          type="button"
          className={`booking-pill ${tab === "services" ? "active" : ""}`}
          onClick={() => setTab("services")}
        >
          Serviços ({dashboard.services.length})
        </button>
        <button
          type="button"
          className={`booking-pill ${tab === "profile" ? "active" : ""}`}
          onClick={() => setTab("profile")}
        >
          Configurações
        </button>
      </div>

      {feedback && <p className="notice">{feedback}</p>}
      {error && <p className="error">{error}</p>}

      {tab === "appointments" && (
        <div className="booking-panel">
          <div className="booking-filter-row">
            <h2>Agendamentos recebidos</h2>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | AppointmentStatus)}
            >
              <option value="all">Todos os status</option>
              <option value="pendente">Pendentes</option>
              <option value="confirmado">Confirmados</option>
              <option value="concluido">Concluídos</option>
              <option value="cancelado">Cancelados</option>
            </select>
          </div>

          {filteredAppointments.length === 0 ? (
            <p className="hint">Nenhum agendamento encontrado.</p>
          ) : (
            <div className="booking-appointments-list">
              {filteredAppointments.map((appt) => {
                const waMsg = buildProviderConfirmWhatsappMessage({
                  businessName: dashboard.provider!.businessName,
                  serviceName: appt.serviceName,
                  date: appt.date,
                  startTime: appt.startTime,
                  endTime: appt.endTime,
                  customerName: appt.customerName,
                  status: appt.status,
                });
                const waHref = buildWhatsappUrl(appt.customerWhatsapp, waMsg);

                return (
                  <article key={appt._id} className="booking-appt-card">
                    <div className="booking-appt-top">
                      <div>
                        <strong>
                          {formatDateBr(appt.date)} · {appt.startTime}–{appt.endTime}
                        </strong>
                        <h3>{appt.customerName}</h3>
                        <p className="hint">
                          {appt.serviceName} · WhatsApp: {appt.customerWhatsapp}
                        </p>
                        {appt.notes && <p className="hint">Obs.: {appt.notes}</p>}
                      </div>
                      <span className={`booking-status status-${appt.status}`}>
                        {STATUS_LABEL[appt.status]}
                      </span>
                    </div>

                    <div className="booking-appt-actions">
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn booking-wa-btn"
                      >
                        WhatsApp do cliente
                      </a>
                      {appt.status !== "confirmado" && (
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleStatusChange(appt._id, "confirmado")}
                        >
                          Confirmar
                        </button>
                      )}
                      {appt.status !== "concluido" && appt.status !== "cancelado" && (
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={() => handleStatusChange(appt._id, "concluido")}
                        >
                          Concluir
                        </button>
                      )}
                      {appt.status !== "cancelado" && (
                        <button
                          type="button"
                          className="btn danger"
                          onClick={() => handleStatusChange(appt._id, "cancelado")}
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "availability" && (
        <div className="booking-panel">
          <h2>Horários semanais</h2>
          <form className="form" onSubmit={handleSaveRules}>
            <div className="booking-rules-grid">
              {rulesDraft.map((rule, idx) => {
                const dayName = WEEKDAYS.find((w) => w.day === rule.dayOfWeek)?.label ?? "";
                return (
                  <div key={rule.dayOfWeek} className="booking-rule-row">
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) => {
                          const next = [...rulesDraft];
                          next[idx] = { ...rule, enabled: e.target.checked };
                          setRulesDraft(next);
                        }}
                      />
                      <strong>{dayName}</strong>
                    </label>
                    <div className="booking-rule-times">
                      <label>
                        Início
                        <input
                          type="time"
                          disabled={!rule.enabled}
                          value={rule.startTime}
                          onChange={(e) => {
                            const next = [...rulesDraft];
                            next[idx] = { ...rule, startTime: e.target.value };
                            setRulesDraft(next);
                          }}
                        />
                      </label>
                      <label>
                        Fim
                        <input
                          type="time"
                          disabled={!rule.enabled}
                          value={rule.endTime}
                          onChange={(e) => {
                            const next = [...rulesDraft];
                            next[idx] = { ...rule, endTime: e.target.value };
                            setRulesDraft(next);
                          }}
                        />
                      </label>
                      <label>
                        Pausa início
                        <input
                          type="time"
                          disabled={!rule.enabled}
                          value={rule.breakStart}
                          onChange={(e) => {
                            const next = [...rulesDraft];
                            next[idx] = { ...rule, breakStart: e.target.value };
                            setRulesDraft(next);
                          }}
                        />
                      </label>
                      <label>
                        Pausa fim
                        <input
                          type="time"
                          disabled={!rule.enabled}
                          value={rule.breakEnd}
                          onChange={(e) => {
                            const next = [...rulesDraft];
                            next[idx] = { ...rule, breakEnd: e.target.value };
                            setRulesDraft(next);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? "Salvando…" : "Salvar horários"}
            </button>
          </form>

          <hr />

          <h2>Datas bloqueadas (feriados ou folgas)</h2>
          <form className="form" onSubmit={handleBlockDate}>
            <div className="address-grid">
              <label>
                Data
                <input
                  type="date"
                  value={blockDate}
                  onChange={(e) => setBlockDate(e.target.value)}
                  required
                />
              </label>
              <label>
                Motivo (opcional)
                <input
                  type="text"
                  placeholder="Ex.: Feriado"
                  value={blockNote}
                  onChange={(e) => setBlockNote(e.target.value)}
                />
              </label>
            </div>
            <button type="submit" className="btn secondary">
              Bloquear data
            </button>
          </form>

          {dashboard.exceptions.length > 0 && (
            <ul className="booking-exceptions-list">
              {dashboard.exceptions.map((ex) => (
                <li key={ex._id}>
                  <span>
                    <strong>{formatDateBr(ex.date)}</strong>
                    {ex.note ? ` — ${ex.note}` : ""}
                  </span>
                  <button
                    type="button"
                    className="btn danger"
                    onClick={() => removeException({ exceptionId: ex._id })}
                  >
                    Remover
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "services" && (
        <div className="booking-panel">
          <h2>Serviços oferecidos</h2>
          <form className="form" onSubmit={handleAddService}>
            <div className="booking-service-form-grid">
              <label>
                Nome do serviço
                <input
                  type="text"
                  placeholder="Ex.: Consulta, Corte + Barba"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  required
                />
              </label>
              <label>
                Duração (min)
                <input
                  type="number"
                  min={10}
                  max={480}
                  value={serviceDuration}
                  onChange={(e) => setServiceDuration(Number(e.target.value))}
                  required
                />
              </label>
              <label>
                Valor em R$ (opcional)
                <input
                  type="text"
                  placeholder="Ex.: 80,00"
                  value={servicePriceReais}
                  onChange={(e) => setServicePriceReais(e.target.value)}
                />
              </label>
            </div>
            <button type="submit" className="btn" disabled={saving}>
              Adicionar serviço
            </button>
          </form>

          <div className="booking-services-list">
            {dashboard.services.map((s) => (
              <div key={s._id} className="booking-appt-card">
                <div className="booking-appt-top">
                  <div>
                    <strong>{s.name}</strong>
                    <p className="hint">
                      {s.durationMinutes} min
                      {s.priceCents !== undefined ? ` · ${brl(s.priceCents)}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn danger"
                    onClick={() => deleteService({ serviceId: s._id })}
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "profile" && (
        <div className="booking-panel">
          <h2>Configurações da agenda</h2>
          <form className="form" onSubmit={handleSaveProfile}>
            <label>
              Nome do negócio ou profissional
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                required
              />
            </label>
            <label>
              Link personalizado (slug)
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                required
              />
            </label>
            <label>
              Descrição (opcional)
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <label>
              WhatsApp para confirmações (com DDD)
              <input
                type="tel"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                required
              />
            </label>
            <label>
              Intervalo da grade de horários (minutos)
              <input
                type="number"
                min={10}
                max={240}
                value={slotDurationMinutes}
                onChange={(e) => setSlotDurationMinutes(Number(e.target.value))}
                required
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              Agenda aberta para novos agendamentos
            </label>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? "Salvando…" : "Salvar alterações"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default function BookingDashboard() {
  const hasClerk = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

  return (
    <section className="container">
      <div className="booking-dashboard-header">
        <div>
          <span className="tag">Painel do Prestador</span>
          <h1>Agendamentos</h1>
        </div>
        {hasClerk && (
          <Show when="signed-in">
            <UserButton />
          </Show>
        )}
      </div>

      <p className="notice" style={{ marginBottom: 18 }}>
        O serviço de Agenda é gratuito para clientes que encomendaram um display em acrílico com a
        funcionalidade Agendamento ou Cartão Digital.
      </p>

      {!hasClerk ? (
        <div className="booking-card">
          <h2>Configuração do Clerk pendente</h2>
          <p className="hint">
            Para habilitar o login dos prestadores de serviço, defina{" "}
            <code>VITE_CLERK_PUBLISHABLE_KEY</code> no arquivo <code>.env.local</code> (e na
            Vercel) e configure <code>CLERK_JWT_ISSUER_DOMAIN</code> no Convex.
          </p>
        </div>
      ) : (
        <>
          <Show when="signed-out">
            <div className="booking-card">
              <h2>Acesse sua agenda</h2>
              <p className="hint">
                Entre com sua conta para configurar seus horários disponíveis, serviços e
                confirmar agendamentos pelo WhatsApp.
              </p>
              <div className="demo-actions">
                <SignInButton mode="modal">
                  <button type="button" className="btn">
                    Entrar como prestador
                  </button>
                </SignInButton>
                <SignUpButton mode="modal">
                  <button type="button" className="btn secondary">
                    Criar conta grátis
                  </button>
                </SignUpButton>
              </div>
            </div>
          </Show>
          <Show when="signed-in">
            <DashboardContent />
          </Show>
        </>
      )}
    </section>
  );
}
