"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";

type ToastListener = (message: string) => void;
const listeners = new Set<ToastListener>();

export function toast(message: string) {
  listeners.forEach((fn) => fn(message));
}

export function DoctorToastHost() {
  const [items, setItems] = React.useState<Array<{ id: number; text: string }>>([]);

  React.useEffect(() => {
    const onToast: ToastListener = (text) => {
      const id = Date.now() + Math.random();
      setItems((prev) => [...prev, { id, text }]);
      setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, 3200);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[100] flex max-w-sm flex-col gap-2 print:hidden">
      {items.map((item) => (
        <div
          key={item.id}
          className="flex items-center gap-2.5 rounded-xl bg-teal-dark px-4 py-3 text-xs font-semibold text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#77e0e4]" />
          <span>{item.text}</span>
        </div>
      ))}
    </div>
  );
}

