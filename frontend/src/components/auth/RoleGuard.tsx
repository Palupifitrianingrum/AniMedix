"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/useAuthStore";
import { getDashboardPathByRole } from "@/lib/auth-redirect";
import { getAccessToken } from "@/lib/api";
import { useMounted } from "@/hooks/useMounted";
import type { User } from "@/types/auth";

interface RoleGuardProps {
  allowedRoles: Array<User["role"]>;
  children: React.ReactNode;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const router = useRouter();
  const mounted = useMounted();
  const { user, isLoggedIn } = useAuthStore();
  const [storeHydrated, setStoreHydrated] = React.useState(() =>
    Boolean(useAuthStore.persist?.hasHydrated())
  );

  React.useEffect(() => {
    if (useAuthStore.persist?.hasHydrated()) {
      setStoreHydrated(true);
      return;
    }
    const unsub = useAuthStore.persist?.onFinishHydration(() => {
      setStoreHydrated(true);
    });
    const timer = setTimeout(() => setStoreHydrated(true), 50);
    return () => {
      unsub?.();
      clearTimeout(timer);
    };
  }, []);

  const hydrated = mounted && storeHydrated;

  const hasToken = hydrated ? Boolean(getAccessToken()) : false;
  const authenticated = hydrated && isLoggedIn && Boolean(user) && hasToken;
  const authorized = authenticated && user ? allowedRoles.includes(user.role) : false;

  React.useEffect(() => {
    if (!hydrated) return;
    if (!authenticated || !user) {
      if (isLoggedIn || user) {
        useAuthStore.setState({
          user: null,
          token: null,
          refreshToken: null,
          isLoggedIn: false,
        });
      }
      router.replace("/login");
      return;
    }
    if (!authorized) {
      router.replace(getDashboardPathByRole(user.role));
    }
  }, [hydrated, authenticated, authorized, isLoggedIn, user, router]);

  if (!hydrated || !authorized) {
    return null;
  }

  return <>{children}</>;
}

