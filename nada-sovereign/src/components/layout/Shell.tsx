"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { MODULES } from "@/lib/modules/catalog";
import { CommandTerminal } from "@/components/terminal/CommandTerminal";
import clsx from "clsx";

type SystemInfo = {
  system: string;
  version: string;
  mode: string;
  viewer?: { name?: string; simulated?: boolean };
  owner: { nameAr: string; brand: string; website: string };
};

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [system, setSystem] = useState<SystemInfo | null>(null);

  useEffect(() => {
    fetch("/api/system", { cache: "no-store" })
      .then((r) => r.json())
      .then(setSystem)
      .catch(() => setSystem(null));
  }, []);

  const activeId = useMemo(() => {
    if (pathname === "/") return "dashboard";
    const part = pathname.split("/").filter(Boolean)[0];
    return part || "dashboard";
  }, [pathname]);

  return (
    <div className="min-h-screen text-text" dir="rtl">
      <div className="nada-grid pointer-events-none fixed inset-0 opacity-70" />
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-black/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            className="rounded-md border border-[var(--line)] px-3 py-2 text-sm text-cyan md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label="القائمة"
          >
            وحدات
          </button>
          <div className="min-w-0">
            <p className="font-display text-lg text-cyan md:text-2xl">NADA SOVEREIGN ∞</p>
            <p className="truncate text-xs text-muted md:text-sm">
              {system?.owner.nameAr ?? "محمد ناهض صالح بن بلعوس العتيبي"} · BL3OS ·{" "}
              {system?.version ?? "V1000"}
            </p>
          </div>
          <div className="text-left text-[11px] md:text-xs">
            <p className="nada-pulse text-cyan">MODE {system?.mode ?? "…"}</p>
            <p className="text-muted">
              {system?.viewer?.simulated ? "معاينة محلية (هوية محاكاة)" : system?.viewer?.name || "موقّع"}
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-4 px-3 py-4 md:grid-cols-[260px_1fr] md:px-4">
        <motion.aside
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          className={clsx(
            "nada-panel nada-glow h-fit overflow-hidden md:sticky md:top-20",
            open ? "block" : "hidden md:block",
          )}
        >
          <div className="border-b border-[var(--line)] px-3 py-3">
            <p className="text-xs text-muted">التنقل التنفيذي</p>
            <p className="font-display text-sm text-cyan">24 MODULES</p>
          </div>
          <nav className="max-h-[60vh] overflow-y-auto p-2 md:max-h-[70vh]">
            {MODULES.map((m) => {
              const href = m.id === "dashboard" ? "/" : `/${m.id}`;
              const active = activeId === m.id;
              return (
                <Link
                  key={m.id}
                  href={href}
                  onClick={() => setOpen(false)}
                  className={clsx(
                    "mb-1 block rounded-md px-3 py-2 text-sm transition",
                    active
                      ? "bg-cyan/10 text-cyan shadow-cyan"
                      : "text-muted hover:bg-white/5 hover:text-text",
                  )}
                >
                  <span className="ml-2 inline-block w-6 text-[10px] text-cyan/70">
                    {String(m.number).padStart(2, "0")}
                  </span>
                  {m.titleAr}
                </Link>
              );
            })}
          </nav>
        </motion.aside>

        <main className="min-w-0 space-y-4">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            {children}
          </motion.div>
          <CommandTerminal />
        </main>
      </div>
    </div>
  );
}
