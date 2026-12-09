"use client";

import { FormEvent, useEffect, useState } from "react";
import { MASTER_COMMANDS } from "@/lib/owner";
import { motion } from "framer-motion";

type LogRow = {
  id: string;
  command: string | null;
  level: string;
  message: string;
  created_at: string;
};

export function CommandTerminal() {
  const [command, setCommand] = useState("/SCAN");
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<string>("جاهز لاستقبال أوامر السيادة.");
  const [logs, setLogs] = useState<LogRow[]>([]);

  async function refreshLogs() {
    const res = await fetch("/api/commands", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setLogs(data.logs ?? []);
  }

  useEffect(() => {
    refreshLogs().catch(() => undefined);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/commands", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ command }),
      });
      const data = await res.json();
      setOutput(data.message || JSON.stringify(data));
      await refreshLogs();
    } catch (err) {
      setOutput(err instanceof Error ? err.message : "فشل الأمر");
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 }}
      className="nada-panel nada-scanline nada-glow overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
        <div>
          <p className="font-display text-sm text-cyan">COMMAND TERMINAL</p>
          <p className="text-xs text-muted">أوامر رئيسية تنفيذية — سجلات حقيقية</p>
        </div>
        <div className="hidden flex-wrap gap-1 md:flex">
          {MASTER_COMMANDS.slice(0, 6).map((c) => (
            <button
              key={c}
              type="button"
              className="rounded border border-[var(--line)] px-2 py-1 text-[10px] text-cyan/80 hover:bg-cyan/10"
              onClick={() => setCommand(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-2 p-4 sm:flex-row">
        <input
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          className="w-full flex-1 rounded-md border border-[var(--line)] bg-black/60 px-3 py-3 font-mono text-sm text-cyan outline-none focus:border-cyan"
          placeholder="/SCAN"
          aria-label="أمر"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-cyan px-5 py-3 text-sm font-semibold text-black disabled:opacity-50"
        >
          {busy ? "..." : "تنفيذ"}
        </button>
      </form>

      <div className="border-t border-[var(--line)] bg-black/50 px-4 py-3 font-mono text-xs text-ok">
        {output}
      </div>

      <div className="max-h-48 overflow-y-auto border-t border-[var(--line)] px-4 py-3">
        {logs.length === 0 ? (
          <p className="text-xs text-muted">لا سجلات بعد.</p>
        ) : (
          logs.slice(0, 20).map((log) => (
            <div key={log.id} className="mb-2 border-b border-white/5 pb-2 text-xs last:border-0">
              <span className="text-cyan/70">{new Date(log.created_at).toLocaleString("ar-SA")}</span>
              <span className="mx-2 text-muted">{log.level}</span>
              <span className="text-text">{log.message}</span>
            </div>
          ))
        )}
      </div>
    </motion.section>
  );
}
