import * as React from "react";
import { Navbar, Footer } from "@/components/layout";
import { ToastHost, ConfirmHost } from "@/components/ui";
import { RequireAuthExceptBlog } from "@/components/auth/RequireAuthExceptBlog";

/* Shell 1: Marketing - navbar & footer sama dengan landing page.
   Dipakai: /dokter, /klinik, /klinik/[id], /komunitas, /komunitas/[id], /blog, /blog/[slug] */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] text-[#133539] font-body">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-10 sm:px-8">
        <RequireAuthExceptBlog>{children}</RequireAuthExceptBlog>
      </main>
      <Footer />
      <ToastHost />
      <ConfirmHost />
    </div>
  );
}
