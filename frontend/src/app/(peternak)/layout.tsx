"use client";

import * as React from "react";
import { Navbar, Footer, FarmerSidebar, MobileNav } from "@/components/layout";
import { RoleGuard } from "@/components/auth/RoleGuard";

export default function FarmerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RoleGuard allowedRoles={["peternak"]}>
      <div className="min-h-screen flex flex-col bg-surface-bg text-teal-dark font-body">
        <Navbar />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
          <div className="flex flex-col lg:flex-row items-start gap-7">
            <div className="w-full lg:w-68 lg:sticky lg:top-24 shrink-0">
              <FarmerSidebar />
            </div>

            <main className="flex-1 w-full min-w-0">{children}</main>
          </div>
        </div>

        <Footer />
        <MobileNav />
      </div>
    </RoleGuard>
  );
}
