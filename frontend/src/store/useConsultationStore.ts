import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { Doctor, PAY_MINUTES, SESSION_MINUTES } from "@/data/doctors";
import { apiFetch, getAccessToken } from "@/lib/api";

/*
 * Alur Tanya Dokter -> Pembayaran -> Chat (lihat guidline.md, useConsultationStore).
 * Disimpan di sessionStorage supaya bertahan saat refresh, hilang saat tab ditutup.
 */

export interface SelectedDoctor {
  id: string;
  name: string;
  specialization: string;
  fee: number;
  senior?: boolean;
}

export interface ConsultationContextPayload {
  animalMode: "registered" | "unregistered";
  animalId?: string | null;
  animalLabel?: string;
  scanId?: string | null;
  scanLabel?: string;
  notes: string;
}

export type PaymentStatus = "pending" | "paid" | "failed";

interface ConsultationState {
  orderId: string | null;
  consultationId: string | null;
  qrisUrl: string | null;
  doctor: SelectedDoctor | null;
  consultationContext: ConsultationContextPayload | null;
  payMinutes: number;
  sessionMinutes: number;
  paymentStatus: PaymentStatus;
  payDeadline: number | null;
  failReason: string | null;
  chatStartedAt: number | null;
  chatEnded: boolean;

  fetchConfig: () => Promise<void>;
  selectDoctor: (doctor: Doctor, context?: ConsultationContextPayload | null) => string;
  setBackendSession: (consultationId: string, qrisUrl?: string | null) => void;
  ensureDeadline: () => number;
  markPaid: () => void;
  markFailed: (reason?: string) => void;
  retryPayment: () => void;
  startChat: () => number;
  endChat: () => void;
  reset: () => void;
}

const newOrderId = () => "TRX-" + Date.now().toString(36).toUpperCase();

const empty = {
  orderId: null,
  consultationId: null,
  qrisUrl: null,
  doctor: null,
  consultationContext: null as ConsultationContextPayload | null,
  payMinutes: PAY_MINUTES,
  sessionMinutes: SESSION_MINUTES,
  paymentStatus: "pending" as PaymentStatus,
  payDeadline: null,
  failReason: null,
  chatStartedAt: null,
  chatEnded: false,
};

export const useConsultationStore = create<ConsultationState>()(
  persist(
    (set, get) => ({
      ...empty,

      fetchConfig: async () => {
        if (!getAccessToken()) return;
        try {
          const cfg = await apiFetch<{
            session_minutes?: number;
            payment_minutes?: number;
          }>("/api/config/");
          set({
            ...(typeof cfg.session_minutes === "number"
              ? { sessionMinutes: cfg.session_minutes }
              : {}),
            ...(typeof cfg.payment_minutes === "number"
              ? { payMinutes: cfg.payment_minutes }
              : {}),
          });
        } catch {
          // Fallback ke nilai default
        }
      },

      selectDoctor: (d, context = null) => {
        const orderId = newOrderId();
        const { payMinutes, sessionMinutes } = get();
        set({
          ...empty,
          payMinutes,
          sessionMinutes,
          orderId,
          doctor: {
            id: d.id,
            name: d.name,
            specialization: "Spesialis " + d.specialization,
            fee: d.fee,
            senior: d.senior,
          },
          consultationContext: context,
        });
        return orderId;
      },

      setBackendSession: (consultationId, qrisUrl = null) =>
        set({ consultationId, qrisUrl }),

      ensureDeadline: () => {
        const current = get().payDeadline;
        if (current) return current;
        const deadline = Date.now() + get().payMinutes * 60_000;
        set({ payDeadline: deadline });
        return deadline;
      },

      markPaid: () => set({ paymentStatus: "paid", failReason: null }),

      markFailed: (reason) =>
        set({ paymentStatus: "failed", failReason: reason ?? null }),

      retryPayment: () =>
        set((s) => ({
          paymentStatus: "pending",
          failReason: null,
          payDeadline: Date.now() + s.payMinutes * 60_000,
        })),

      startChat: () => {
        const current = get().chatStartedAt;
        if (current) return current;
        const now = Date.now();
        set({ chatStartedAt: now });
        return now;
      },

      endChat: () => set({ chatEnded: true }),

      reset: () => set({ ...empty }),
    }),
    {
      name: "animedix_consultation",
      storage: createJSONStorage(() => sessionStorage),
    }
  )
);

export const sessionEndsAt = (startedAt: number, minutes = SESSION_MINUTES) =>
  startedAt + minutes * 60_000;
