"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuthStore } from "@/store/useAuthStore";
import { getDashboardPathByRole } from "@/lib/auth-redirect";
import { getAccessToken } from "@/lib/api";
import type { User } from "@/types/auth";

interface RoleGuardProps {
  allowedRoles: Array<User["role"]>;
  children: React.ReactNode;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const router = useRouter();
  const { user, isLoggedIn } = useAuthStore();
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    if (useAuthStore.persist?.hasHydrated()) {
      setHydrated(true);
      return;
    }
    const unsub = useAuthStore.persist?.onFinishHydration(() => {
      setHydrated(true);
    });
    // Fallback in case persist hook fires synchronously
    const timer = setTimeout(() => setHydrated(true), 50);
    return () => {
      unsub?.();
      clearTimeout(timer);
    };
  }, []);

  const hasToken = hydrated ? Boolean(getAccessToken()) : false;
  const authenticated = hydrated && isLoggedIn && Boolean(user) && hasToken;
  const authorized = authenticated && user ? allowedRoles.includes(user.role) : false;

  React.useEffect(() => {
    if (!hydrated) return;
    if (!authenticated || !user) {
      router.replace("/login");
      return;
    }
    if (!authorized) {
      router.replace(getDashboardPathByRole(user.role));
    }
  }, [hydrated, authenticated, authorized, user, router]);

  if (!hydrated || !authorized) {
    return (
      <div className="flex min-h-[60vh] w-full flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-teal-primary" />
        <p className="text-xs font-semibold">Memeriksa akses akun...</p>
      </div>
    );
  }

  return <>{children}</>;
}

