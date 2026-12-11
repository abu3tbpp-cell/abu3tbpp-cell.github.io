"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { StatusChart } from "@/components/charts/StatusChart";
import Link from "next/link";

type Task = { id: string; title: string; status: string; priority: number; risk_level: string };
type IntegrationLive = {
  website?: { ok: boolean; source: string; data?: { status?: number }; reason?: string };
  x?: {
    ok: boolean;
    source: string;
    data?: { username: string; followers: number; tweets: number };
    cachedPublic?: { username: string; followers: number; tweets: number; label: string };
    requirements?: string[];
  };
  github?: { ok: boolean; reason?: string; requirements?: string[] };
};

export function DashboardHome() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [approvals, setApprovals] = useState<unknown[]>([]);
  const [live, setLive] = useState<IntegrationLive>({});
  const [mode, setMode] = useState("AUTONOMOUS");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [sys, taskRes, appr, integ] = await Promise.all([
          fetch("/api/system").then((r) => r.json()),
          fetch("/api/tasks").then((r) => r.json()),
          fetch("/api/approvals").then((r) => r.json()),
          fetch("/api/integrations").then((r) => r.json()),
        ]);
        setMode(sys.mode);
        setTasks(taskRes.tasks ?? []);
        setApprovals(appr.approvals ?? []);
        setLive(integ.live ?? {});
      } catch (e) {
        setError(e instanceof Error ? e.message : "load_failed");
      }
    }
    load();
  }, []);

  const chartData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of tasks) map[t.status] = (map[t.status] ?? 0) + 1;
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [tasks]);

  const pendingApprovals = approvals.filter(
    (a) => (a as { status?: string }).status === "pending",
  ).length;

  const xBlock = live.x?.ok
    ? live.x.data
    : live.x?.cachedPublic
      ? live.x.cachedPublic
      : null;

  return (
    <div className="space-y-4">
      <section className="nada-panel nada-glow relative overflow-hidden p-5 md:p-7">
        <div className="pointer-events-none absolute -left-10 top-0 h-40 w-40 rounded-full bg-cyan/10 blur-3xl" />
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="font-display text-3xl text-cyan md:text-5xl"
        >
          NADA SOVEREIGN ∞
        </motion.p>
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mt-2 max-w-2xl text-sm text-muted md:text-base"
        >
          نظام تشغيل تنفيذي شخصي لـ BL3OS — بيانات حقيقية، موافقات للمخاطر، بدون تعديل
          لإنتاج bl3os.com.
        </motion.p>
        <div className="mt-5 flex flex-wrap gap-2 text-xs">
          <span className="rounded border border-[var(--line)] px-3 py-1 text-cyan">MODE {mode}</span>
          <span className="rounded border border-[var(--line)] px-3 py-1 text-ok">
            مهام {tasks.length}
          </span>
          <span className="rounded border border-[var(--line)] px-3 py-1 text-warn">
            موافقات معلّقة {pendingApprovals}
          </span>
        </div>
      </section>

      {error && (
        <p className="rounded border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <div className="nada-panel p-4 md:col-span-2">
          <p className="mb-3 font-display text-sm text-cyan">TASK ANALYTICS</p>
          <StatusChart data={chartData} />
        </div>
        <div className="nada-panel space-y-3 p-4">
          <p className="font-display text-sm text-cyan">LIVE SIGNALS</p>
          <div className="text-sm">
            <p className="text-muted">الموقع</p>
            <p>
              {live.website?.ok
                ? `bl3os.com · HTTP ${live.website.data?.status ?? "OK"}`
                : live.website?.reason || "جارٍ الفحص"}
            </p>
          </div>
          <div className="text-sm">
            <p className="text-muted">X @c2shm7</p>
            {xBlock ? (
              <p>
                متابعون {xBlock.followers} · تغريدات {xBlock.tweets}
                {!live.x?.ok && (
                  <span className="mt-1 block text-[11px] text-warn">
                    بيانات عامة مخزّنة (يتطلب X_BEARER_TOKEN للبث الحي داخل التطبيق)
                  </span>
                )}
              </p>
            ) : (
              <p className="text-xs text-muted">
                {(live.x?.requirements || []).join(" · ") || "غير متاح"}
              </p>
            )}
          </div>
          <div className="text-sm">
            <p className="text-muted">GitHub</p>
            <p className="text-xs">
              {live.github?.ok
                ? "متصل"
                : (live.github?.requirements || ["GITHUB_TOKEN"]).join(" · ")}
            </p>
          </div>
        </div>
      </div>

      <div className="nada-panel p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="font-display text-sm text-cyan">QUEUE</p>
          <Link href="/tasks" className="text-xs text-cyan underline">
            مدير المهام
          </Link>
        </div>
        <div className="space-y-2">
          {tasks.slice(0, 6).map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between gap-3 border-b border-white/5 pb-2 text-sm"
            >
              <div>
                <p>{t.title}</p>
                <p className="text-[11px] text-muted">
                  {t.status} · أولوية {t.priority} · خطر {t.risk_level}
                </p>
              </div>
            </div>
          ))}
          {tasks.length === 0 && <p className="text-sm text-muted">لا مهام بعد — استخدم الطرفية.</p>}
        </div>
      </div>
    </div>
  );
}
