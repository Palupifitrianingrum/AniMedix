"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { RoleGuard } from "@/components/auth/RoleGuard";

export function RequireAuthExceptBlog({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  if (pathname?.startsWith("/blog")) {
    return <>{children}</>;
  }
  return (
    <RoleGuard allowedRoles={["peternak", "dokter", "admin"]}>
      {children}
    </RoleGuard>
  );
}

