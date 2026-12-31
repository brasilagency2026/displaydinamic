import { v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

const appointmentStatusValidator = v.union(
  v.literal("pendente"),
  v.literal("confirmado"),
  v.literal("cancelado"),
  v.literal("concluido"),
);

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

function parseTimeToMinutes(time: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (!match) throw new Error(`Horário inválido: ${time}`);
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    throw new Error(`Horário inválido: ${time}`);
  }
  return hours * 60 + minutes;
}

function minutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function isValidDateStr(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function getDayOfWeek(dateStr: string): number {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function getTodaySaoPaulo(): string {
  // UTC-3 offset for Brazil (America/Sao_Paulo)
  const now = new Date(Date.now() - 3 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function computeSlotsForDay(params: {
  rule: Doc<"availabilityRules"> | null;
  exception: Doc<"availabilityExceptions"> | null;
  stepMinutes: number;
  durationMinutes: number;
  bookedAppointments: Doc<"appointments">[];
}): Array<{ startTime: string; endTime: string }> {
  const { rule, exception, stepMinutes, durationMinutes, bookedAppointments } = params;
  if (!rule || !rule.enabled || exception?.closed) {
    return [];
  }

  const dayStart = parseTimeToMinutes(rule.startTime);
  const dayEnd = parseTimeToMinutes(rule.endTime);
  if (dayEnd <= dayStart) return [];

  const hasBreak = Boolean(rule.breakStart && rule.breakEnd);
  const breakStart = hasBreak && rule.breakStart ? parseTimeToMinutes(rule.breakStart) : -1;
  const breakEnd = hasBreak && rule.breakEnd ? parseTimeToMinutes(rule.breakEnd) : -1;

  const activeBookings = bookedAppointments
    .filter((a) => a.status !== "cancelado")
    .map((a) => ({
      start: parseTimeToMinutes(a.startTime),
      end: parseTimeToMinutes(a.endTime),
    }));

  const slots: Array<{ startTime: string; endTime: string }> = [];
  for (let start = dayStart; start + durationMinutes <= dayEnd; start += stepMinutes) {
    const end = start + durationMinutes;
    if (hasBreak && breakEnd > breakStart && intervalsOverlap(start, end, breakStart, breakEnd)) {
      continue;
    }
    const overlapsBooking = activeBookings.some((b) =>
      intervalsOverlap(start, end, b.start, b.end),
    );
    if (!overlapsBooking) {
      slots.push({
        startTime: minutesToTime(start),
        endTime: minutesToTime(end),
      });
    }
  }
  return slots;
}

async function getAuthenticatedProvider(
  ctx: QueryCtx | MutationCtx,
): Promise<{ tokenIdentifier: string; provider: Doc<"providers"> | null }> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Autenticação necessária.");
  }
  const provider = await ctx.db
    .query("providers")
    .withIndex("by_token_identifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique();
  return { tokenIdentifier: identity.tokenIdentifier, provider };
}

async function requireProvider(ctx: QueryCtx | MutationCtx): Promise<Doc<"providers">> {
  const { provider } = await getAuthenticatedProvider(ctx);
  if (!provider) {
    throw new Error("Configure seu perfil de prestador antes de continuar.");
  }
  return provider;
}

export const getMyProviderDashboard = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const provider = await ctx.db
      .query("providers")
      .withIndex("by_token_identifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();

    if (!provider) {
      return {
        provider: null,
        services: [],
        rules: [],
        exceptions: [],
        appointments: [],
      };
    }

    const [services, rules, exceptions, appointments] = await Promise.all([
      ctx.db
        .query("bookingServices")
        .withIndex("by_provider", (q) => q.eq("providerId", provider._id))
        .take(50),
      ctx.db
        .query("availabilityRules")
        .withIndex("by_provider_and_day", (q) => q.eq("providerId", provider._id))
        .take(7),
      ctx.db
        .query("availabilityExceptions")
        .withIndex("by_provider_and_date", (q) => q.eq("providerId", provider._id))
        .take(100),
      ctx.db
        .query("appointments")
        .withIndex("by_provider_and_date", (q) => q.eq("providerId", provider._id))
        .order("desc")
        .take(200),
    ]);

    return {
      provider,
      services,
      rules,
      exceptions,
      appointments,
    };
  },
});

export const upsertProviderProfile = mutation({
  args: {
    slug: v.string(),
    businessName: v.string(),
    description: v.optional(v.string()),
    whatsappNumber: v.string(),
    slotDurationMinutes: v.number(),
    active: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { tokenIdentifier, provider } = await getAuthenticatedProvider(ctx);
    const slug = normalizeSlug(args.slug);
    if (slug.length < 3 || slug.length > 50) {
      throw new Error("O link da agenda deve ter entre 3 e 50 caracteres.");
    }
    const businessName = args.businessName.trim();
    if (businessName.length < 2) {
      throw new Error("Informe o nome do negócio ou prestador.");
    }
    const whatsappNumber = normalizeWhatsapp(args.whatsappNumber);
    if (whatsappNumber.length < 10 || whatsappNumber.length > 15) {
      throw new Error("Informe um número de WhatsApp válido com DDD.");
    }
    if (args.slotDurationMinutes < 10 || args.slotDurationMinutes > 240) {
      throw new Error("A duração padrão deve ficar entre 10 e 240 minutos.");
    }

    const existingSlug = await ctx.db
      .query("providers")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (existingSlug && existingSlug._id !== provider?._id) {
      throw new Error("Este endereço de agenda já está em uso. Escolha outro.");
    }

    const now = Date.now();
    const description = args.description?.trim() || undefined;

    if (provider) {
      await ctx.db.patch(provider._id, {
        slug,
        businessName,
        description,
        whatsappNumber,
        slotDurationMinutes: args.slotDurationMinutes,
        active: args.active,
        updatedAt: now,
      });
      return provider._id;
    }

    const providerId = await ctx.db.insert("providers", {
      tokenIdentifier,
      slug,
      businessName,
      description,
      whatsappNumber,
      slotDurationMinutes: args.slotDurationMinutes,
      active: args.active,
      updatedAt: now,
    });

    // Seed default weekly availability (Mon–Fri 09:00–18:00, Sat 09:00–13:00, Sun off)
    for (let day = 0; day <= 6; day++) {
      const isWeekday = day >= 1 && day <= 5;
      const isSaturday = day === 6;
      await ctx.db.insert("availabilityRules", {
        providerId,
        dayOfWeek: day,
        enabled: isWeekday || isSaturday,
        startTime: "09:00",
        endTime: isSaturday ? "13:00" : "18:00",
        breakStart: isWeekday ? "12:00" : undefined,
        breakEnd: isWeekday ? "13:00" : undefined,
      });
    }

    await ctx.db.insert("bookingServices", {
      providerId,
      name: "Atendimento padrão",
      durationMinutes: args.slotDurationMinutes,
      active: true,
    });

    return providerId;
  },
});

export const upsertService = mutation({
  args: {
    serviceId: v.optional(v.id("bookingServices")),
    name: v.string(),
    durationMinutes: v.number(),
    priceCents: v.optional(v.number()),
    active: v.boolean(),
  },
  handler: async (ctx, args) => {
    const provider = await requireProvider(ctx);
    const name = args.name.trim();
    if (name.length < 2) {
      throw new Error("Informe o nome do serviço.");
    }
    if (args.durationMinutes < 10 || args.durationMinutes > 480) {
      throw new Error("A duração deve ficar entre 10 e 480 minutos.");
    }
    if (args.priceCents !== undefined && args.priceCents < 0) {
      throw new Error("O valor não pode ser negativo.");
    }

    if (args.serviceId) {
      const existing = await ctx.db.get(args.serviceId);
      if (!existing || existing.providerId !== provider._id) {
        throw new Error("Serviço não encontrado.");
      }
      await ctx.db.patch(existing._id, {
        name,
        durationMinutes: args.durationMinutes,
        priceCents: args.priceCents,
        active: args.active,
      });
      return existing._id;
    }

    return await ctx.db.insert("bookingServices", {
      providerId: provider._id,
      name,
      durationMinutes: args.durationMinutes,
      priceCents: args.priceCents,
      active: args.active,
    });
  },
});

export const deleteService = mutation({
  args: { serviceId: v.id("bookingServices") },
  handler: async (ctx, args) => {
    const provider = await requireProvider(ctx);
    const existing = await ctx.db.get(args.serviceId);
    if (!existing || existing.providerId !== provider._id) {
      throw new Error("Serviço não encontrado.");
    }
    await ctx.db.delete(existing._id);
    return null;
  },
});

export const saveAvailabilityRules = mutation({
  args: {
    rules: v.array(
      v.object({
        dayOfWeek: v.number(),
        enabled: v.boolean(),
        startTime: v.string(),
        endTime: v.string(),
        breakStart: v.optional(v.string()),
        breakEnd: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const provider = await requireProvider(ctx);
    const existingRules = await ctx.db
      .query("availabilityRules")
      .withIndex("by_provider_and_day", (q) => q.eq("providerId", provider._id))
      .take(7);

    const byDay = new Map<number, Doc<"availabilityRules">>();
    for (const r of existingRules) byDay.set(r.dayOfWeek, r);

    for (const item of args.rules) {
      if (!Number.isInteger(item.dayOfWeek) || item.dayOfWeek < 0 || item.dayOfWeek > 6) {
        throw new Error("Dia da semana inválido.");
      }
      const startMin = parseTimeToMinutes(item.startTime);
      const endMin = parseTimeToMinutes(item.endTime);
      if (item.enabled && endMin <= startMin) {
        throw new Error("O horário final deve ser maior que o inicial.");
      }
      if (item.breakStart && item.breakEnd) {
        const bStart = parseTimeToMinutes(item.breakStart);
        const bEnd = parseTimeToMinutes(item.breakEnd);
        if (bEnd <= bStart) {
          throw new Error("O fim do intervalo deve ser maior que o início.");
        }
      }

      const existing = byDay.get(item.dayOfWeek);
      const doc = {
        providerId: provider._id,
        dayOfWeek: item.dayOfWeek,
        enabled: item.enabled,
        startTime: item.startTime,
        endTime: item.endTime,
        breakStart: item.breakStart || undefined,
        breakEnd: item.breakEnd || undefined,
      };
      if (existing) {
        await ctx.db.patch(existing._id, doc);
      } else {
        await ctx.db.insert("availabilityRules", doc);
      }
    }
    return null;
  },
});

export const addAvailabilityException = mutation({
  args: {
    date: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const provider = await requireProvider(ctx);
    if (!isValidDateStr(args.date)) {
      throw new Error("Data inválida.");
    }
    const existing = await ctx.db
      .query("availabilityExceptions")
      .withIndex("by_provider_and_date", (q) =>
        q.eq("providerId", provider._id).eq("date", args.date),
      )
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        closed: true,
        note: args.note?.trim() || undefined,
      });
      return existing._id;
    }
    return await ctx.db.insert("availabilityExceptions", {
      providerId: provider._id,
      date: args.date,
      closed: true,
      note: args.note?.trim() || undefined,
    });
  },
});

export const removeAvailabilityException = mutation({
  args: { exceptionId: v.id("availabilityExceptions") },
  handler: async (ctx, args) => {
    const provider = await requireProvider(ctx);
    const existing = await ctx.db.get(args.exceptionId);
    if (!existing || existing.providerId !== provider._id) {
      throw new Error("Bloqueio não encontrado.");
    }
    await ctx.db.delete(existing._id);
    return null;
  },
});

export const updateAppointmentStatus = mutation({
  args: {
    appointmentId: v.id("appointments"),
    status: appointmentStatusValidator,
  },
  handler: async (ctx, args) => {
    const provider = await requireProvider(ctx);
    const appointment = await ctx.db.get(args.appointmentId);
    if (!appointment || appointment.providerId !== provider._id) {
      throw new Error("Agendamento não encontrado.");
    }
    await ctx.db.patch(appointment._id, {
      status: args.status,
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const getPublicProviderBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const slug = normalizeSlug(args.slug);
    if (!slug) return null;

    const provider = await ctx.db
      .query("providers")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();

    if (!provider || !provider.active) return null;

    const [services, rules, exceptions] = await Promise.all([
      ctx.db
        .query("bookingServices")
        .withIndex("by_provider", (q) => q.eq("providerId", provider._id))
        .take(50),
      ctx.db
        .query("availabilityRules")
        .withIndex("by_provider_and_day", (q) => q.eq("providerId", provider._id))
        .take(7),
      ctx.db
        .query("availabilityExceptions")
        .withIndex("by_provider_and_date", (q) => q.eq("providerId", provider._id))
        .take(100),
    ]);

    return {
      _id: provider._id,
      slug: provider.slug,
      businessName: provider.businessName,
      description: provider.description,
      whatsappNumber: provider.whatsappNumber,
      slotDurationMinutes: provider.slotDurationMinutes,
      services: services.filter((s) => s.active),
      enabledDays: rules.filter((r) => r.enabled).map((r) => r.dayOfWeek),
      closedDates: exceptions.filter((e) => e.closed).map((e) => e.date),
    };
  },
});

export const getAvailableSlots = query({
  args: {
    slug: v.string(),
    date: v.string(),
    serviceId: v.optional(v.id("bookingServices")),
  },
  handler: async (ctx, args) => {
    const slug = normalizeSlug(args.slug);
    if (!slug || !isValidDateStr(args.date)) return [];

    const provider = await ctx.db
      .query("providers")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!provider || !provider.active) return [];

    let durationMinutes = provider.slotDurationMinutes;
    if (args.serviceId) {
      const service = await ctx.db.get(args.serviceId);
      if (service && service.providerId === provider._id && service.active) {
        durationMinutes = service.durationMinutes;
      }
    }

    const dayOfWeek = getDayOfWeek(args.date);
    const [rule, exception, appointments] = await Promise.all([
      ctx.db
        .query("availabilityRules")
        .withIndex("by_provider_and_day", (q) =>
          q.eq("providerId", provider._id).eq("dayOfWeek", dayOfWeek),
        )
        .unique(),
      ctx.db
        .query("availabilityExceptions")
        .withIndex("by_provider_and_date", (q) =>
          q.eq("providerId", provider._id).eq("date", args.date),
        )
        .unique(),
      ctx.db
        .query("appointments")
        .withIndex("by_provider_and_date", (q) =>
          q.eq("providerId", provider._id).eq("date", args.date),
        )
        .take(100),
    ]);

    return computeSlotsForDay({
      rule,
      exception,
      stepMinutes: provider.slotDurationMinutes,
      durationMinutes,
      bookedAppointments: appointments,
    });
  },
});

export const createAppointment = mutation({
  args: {
    slug: v.string(),
    date: v.string(),
    startTime: v.string(),
    serviceId: v.optional(v.id("bookingServices")),
    customerName: v.string(),
    customerWhatsapp: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const slug = normalizeSlug(args.slug);
    const provider = await ctx.db
      .query("providers")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();

    if (!provider || !provider.active) {
      throw new Error("Agenda indisponível no momento.");
    }
    if (!isValidDateStr(args.date)) {
      throw new Error("Data inválida.");
    }
    const today = getTodaySaoPaulo();
    if (args.date < today) {
      throw new Error("Não é possível agendar em datas passadas.");
    }

    const customerName = args.customerName.trim();
    if (customerName.length < 2) {
      throw new Error("Informe seu nome completo.");
    }
    const customerWhatsapp = normalizeWhatsapp(args.customerWhatsapp);
    if (customerWhatsapp.length < 10 || customerWhatsapp.length > 15) {
      throw new Error("Informe um número de WhatsApp válido com DDD.");
    }

    let durationMinutes = provider.slotDurationMinutes;
    let serviceName = "Atendimento";
    let resolvedServiceId: Id<"bookingServices"> | undefined;

    if (args.serviceId) {
      const service = await ctx.db.get(args.serviceId);
      if (!service || service.providerId !== provider._id || !service.active) {
        throw new Error("Serviço selecionado indisponível.");
      }
      durationMinutes = service.durationMinutes;
      serviceName = service.name;
      resolvedServiceId = service._id;
    }

    const dayOfWeek = getDayOfWeek(args.date);
    const [rule, exception, existingAppointments] = await Promise.all([
      ctx.db
        .query("availabilityRules")
        .withIndex("by_provider_and_day", (q) =>
          q.eq("providerId", provider._id).eq("dayOfWeek", dayOfWeek),
        )
        .unique(),
      ctx.db
        .query("availabilityExceptions")
        .withIndex("by_provider_and_date", (q) =>
          q.eq("providerId", provider._id).eq("date", args.date),
        )
        .unique(),
      ctx.db
        .query("appointments")
        .withIndex("by_provider_and_date", (q) =>
          q.eq("providerId", provider._id).eq("date", args.date),
        )
        .take(100),
    ]);

    const availableSlots = computeSlotsForDay({
      rule,
      exception,
      stepMinutes: provider.slotDurationMinutes,
      durationMinutes,
      bookedAppointments: existingAppointments,
    });

    const chosenSlot = availableSlots.find((s) => s.startTime === args.startTime);
    if (!chosenSlot) {
      throw new Error("Este horário não está mais disponível. Escolha outro.");
    }

    const now = Date.now();
    const appointmentId = await ctx.db.insert("appointments", {
      providerId: provider._id,
      serviceId: resolvedServiceId,
      serviceName,
      date: args.date,
      startTime: chosenSlot.startTime,
      endTime: chosenSlot.endTime,
      customerName,
      customerWhatsapp,
      notes: args.notes?.trim() || undefined,
      status: "pendente",
      createdAt: now,
      updatedAt: now,
    });

    return {
      appointmentId,
      businessName: provider.businessName,
      providerWhatsapp: provider.whatsappNumber,
      serviceName,
      date: args.date,
      startTime: chosenSlot.startTime,
      endTime: chosenSlot.endTime,
      customerName,
    };
  },
});
