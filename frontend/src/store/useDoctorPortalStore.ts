import { create } from "zustand";
import {
  ApiConsultation,
  ApiNotification,
  ApiVetEarnings,
  VerificationStatus,
  VetVerificationStatus,
  doctorPortalService,
} from "@/services/doctorPortal";

export interface DoctorMeProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  bio: string;
  avatar: string | null;
  specialization: string;
  city: string;
  experience_years: number | null;
  fee: number | null;
  rating_avg: number;
  total_consultations: number;
}

interface DoctorPortalState {
  isHydrating: boolean;
  hasHydrated: boolean;
  sessionMinutes: number;
  verification: VetVerificationStatus;
  doctorProfile: DoctorMeProfile;
  consultations: ApiConsultation[];
  notifications: ApiNotification[];
  earnings: ApiVetEarnings | null;
  globalQuery: string;

  setGlobalQuery: (q: string) => void;
  hydrateAll: () => Promise<void>;
  refreshVerification: () => Promise<void>;
  refreshConsultations: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  refreshEarnings: () => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  setVerificationState: (v: VetVerificationStatus) => void;
  updateLocalDoctorProfile: (patch: Partial<DoctorMeProfile>) => void;
}

const DEFAULT_VERIFICATION: VetVerificationStatus = {
  str_number: "",
  sip_number: "",
  verification_status: "pending",
  rejection_reason: "",
  revision_note: "",
  submitted_at: null,
  documents: [],
};

const DEFAULT_PROFILE: DoctorMeProfile = {
  id: "",
  full_name: "Dokter Hewan",
  email: "",
  phone: "",
  address: "",
  bio: "",
  avatar: null,
  specialization: "Ruminansia",
  city: "",
  experience_years: null,
  fee: null,
  rating_avg: 0,
  total_consultations: 0,
};

export const useDoctorPortalStore = create<DoctorPortalState>((set, get) => ({
  isHydrating: false,
  hasHydrated: false,
  sessionMinutes: 30,
  verification: DEFAULT_VERIFICATION,
  doctorProfile: DEFAULT_PROFILE,
  consultations: [],
  notifications: [],
  earnings: null,
  globalQuery: "",

  setGlobalQuery: (q) => set({ globalQuery: q }),

  setVerificationState: (v) => set({ verification: v }),

  updateLocalDoctorProfile: (patch) =>
    set((s) => ({ doctorProfile: { ...s.doctorProfile, ...patch } })),

  hydrateAll: async () => {
    if (get().isHydrating) return;
    set({ isHydrating: true });
    try {
      const [me, verif, cons, notifs, earnings] = await Promise.all([
        doctorPortalService.getMe(),
        doctorPortalService.getVerification(),
        doctorPortalService.listConsultations(),
        doctorPortalService.listNotifications(),
        doctorPortalService.getEarnings(),
      ]);

      const vp = (me?.vet_profile as Record<string, unknown> | undefined) ?? undefined;
      const mergedProfile: DoctorMeProfile = {
        id: String(me?.id ?? get().doctorProfile.id),
        full_name: String(me?.full_name ?? get().doctorProfile.full_name),
        email: String(me?.email ?? get().doctorProfile.email),
        phone: String(me?.phone ?? ""),
        address: String(me?.address ?? ""),
        bio: String(me?.bio ?? ""),
        avatar: (me?.avatar as string | null) ?? null,
        specialization: String(vp?.specialization ?? "Ruminansia"),
        city: String(vp?.city ?? ""),
        experience_years:
          typeof vp?.experience_years === "number" ? vp.experience_years : null,
        fee: vp?.fee !== null && vp?.fee !== undefined ? Number(vp.fee) : null,
        rating_avg: Number(vp?.rating_avg ?? vp?.average_rating ?? 0),
        total_consultations: Number(vp?.total_consultations ?? 0),
      };

      const mergedVerification: VetVerificationStatus = verif
        ? {
            str_number: verif.str_number || "",
            sip_number: verif.sip_number || "",
            verification_status: (verif.verification_status || "pending") as VerificationStatus,
            rejection_reason: verif.rejection_reason || "",
            revision_note: verif.revision_note || "",
            submitted_at: verif.submitted_at ?? null,
            documents: verif.documents ?? [],
          }
        : vp
          ? {
              str_number: String(vp.str_number ?? ""),
              sip_number: String(vp.sip_number ?? ""),
              verification_status: (vp.verification_status ?? "pending") as VerificationStatus,
              rejection_reason: String(vp.rejection_reason ?? ""),
              revision_note: String(vp.revision_note ?? ""),
              submitted_at: (vp.submitted_at as string | null) ?? null,
              documents: [],
            }
          : DEFAULT_VERIFICATION;

      set({
        doctorProfile: mergedProfile,
        verification: mergedVerification,
        consultations: cons,
        notifications: notifs,
        earnings,
        hasHydrated: true,
        isHydrating: false,
      });
    } catch {
      set({ isHydrating: false, hasHydrated: true });
    }
  },

  refreshVerification: async () => {
    const verif = await doctorPortalService.getVerification();
    if (verif) {
      set({
        verification: {
          str_number: verif.str_number || "",
          sip_number: verif.sip_number || "",
          verification_status: verif.verification_status,
          rejection_reason: verif.rejection_reason || "",
          revision_note: verif.revision_note || "",
          submitted_at: verif.submitted_at ?? null,
          documents: verif.documents ?? [],
        },
      });
    }
  },

  refreshConsultations: async () => {
    const cons = await doctorPortalService.listConsultations();
    set({ consultations: cons });
  },

  refreshNotifications: async () => {
    const notifs = await doctorPortalService.listNotifications();
    set({ notifications: notifs });
  },

  refreshEarnings: async () => {
    const earnings = await doctorPortalService.getEarnings();
    if (earnings) set({ earnings });
  },

  markAllNotificationsRead: async () => {
    await doctorPortalService.markAllNotificationsRead();
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, is_read: true })),
    }));
  },
}));
