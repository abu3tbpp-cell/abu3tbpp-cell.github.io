"use client";

import { FormEvent, useEffect, useState } from "react";
import { getModule, type ModuleDefinition } from "@/lib/modules/catalog";
import Link from "next/link";

export function ModuleView({ moduleId }: { moduleId: string }) {
  const def = getModule(moduleId);
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  async function load() {
    const res = await fetch(`/api/modules?id=${encodeURIComponent(moduleId)}`, {
      cache: "no-store",
    });
    const json = await res.json();
    setData(json);
  }

  useEffect(() => {
    load().catch((e) => setMessage(e instanceof Error ? e.message : "error"));
  }, [moduleId]);

  if (!def) {
    return (
      <div className="nada-panel p-6">
        <p>وحدة غير معروفة.</p>
        <Link href="/" className="text-cyan">
          العودة
        </Link>
      </div>
    );
  }

  async function createTaskSensitive() {
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: `عملية حساسة: ${def!.titleAr}`,
        description: "تتطلب موافقة قبل التنفيذ",
        moduleId,
        forceApproval: true,
        payload: { actionType: "publish.content" },
        priority: 90,
      }),
    });
    const json = await res.json();
    setMessage(json.duplicate ? "مهمة مكررة موجودة" : `تم إنشاء طلب موافقة: ${json.taskId}`);
  }

  async function onAddHeritage(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/modules", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        moduleId,
        action: moduleId === "files" ? "add_document" : "add_heritage",
        title,
        body,
        category: moduleId === "salihiya" ? "salihiya" : "family",
      }),
    });
    const json = await res.json();
    setMessage(json.id ? `تم الحفظ: ${json.id}` : JSON.stringify(json));
    setTitle("");
    setBody("");
    await load();
  }

  return (
    <div className="space-y-4">
      <section className="nada-panel nada-glow p-5">
        <p className="text-xs text-cyan/70">MODULE {String(def.number).padStart(2, "0")}</p>
        <h1 className="mt-1 text-2xl text-cyan md:text-3xl">{def.titleAr}</h1>
        <p className="mt-2 text-sm text-muted">{def.descriptionAr}</p>
        <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
          <Badge>الحالة: {String((data?.runtime as { status?: string })?.status ?? def.defaultStatus)}</Badge>
          {def.requiredSecrets.map((s) => (
            <Badge key={s}>سر مطلوب: {s}</Badge>
          ))}
          {def.requirements.map((r) => (
            <Badge key={r}>{r}</Badge>
          ))}
        </div>
        {message && <p className="mt-3 text-sm text-ok">{message}</p>}
      </section>

      {moduleId === "tasks" && <TasksPanel />}
      {moduleId === "approvals" && <ApprovalsPanel />}
      {moduleId === "integrations" && <IntegrationsPanel />}
      {moduleId === "security" && <AuditPanel />}
      {moduleId === "x-intel" && <XPanel data={data} />}
      {moduleId === "website" && <WebsitePanel />}
      {moduleId === "github" && <GithubPanel />}
      {moduleId === "gov-requests" && <ListPanel title="طلبات حكومية" rows={(data?.cases as unknown[]) || []} />}
      {moduleId === "spl" && <ListPanel title="مراجع SPL" rows={(data?.addresses as unknown[]) || []} />}
      {(moduleId === "heritage" || moduleId === "salihiya" || moduleId === "files") && (
        <div className="nada-panel space-y-3 p-4">
          <p className="font-display text-sm text-cyan">إضافة خاصة</p>
          <form onSubmit={onAddHeritage} className="space-y-2">
            <input
              className="w-full rounded border border-[var(--line)] bg-black/50 px-3 py-2"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="العنوان"
              required
            />
            <textarea
              className="w-full rounded border border-[var(--line)] bg-black/50 px-3 py-2"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="المحتوى"
              rows={3}
            />
            <button type="submit" className="rounded bg-cyan px-4 py-2 text-sm font-semibold text-black">
              حفظ خاص
            </button>
          </form>
          <ListPanel title="السجلات" rows={(data?.entries as unknown[]) || (data?.documents as unknown[]) || []} />
        </div>
      )}
      {moduleId === "reports" && <ReportsPanel />}
      {moduleId === "backup" && <BackupPanel />}
      {def.capabilities.includes("requires_approval") && (
        <div className="nada-panel p-4">
          <p className="mb-2 text-sm text-muted">اختبار بوابة الموافقة لعملية حساسة</p>
          <button
            type="button"
            onClick={createTaskSensitive}
            className="rounded border border-warn/40 px-4 py-2 text-sm text-warn"
          >
            إنشاء طلب موافقة
          </button>
        </div>
      )}
      {def.defaultStatus === "disabled" && (
        <div className="rounded border border-danger/30 bg-danger/10 p-4 text-sm">
          هذه الوحدة معطّلة حتى تتوفر المتطلبات: {def.requirements.join(" · ")}
        </div>
      )}
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded border border-[var(--line)] px-2 py-1 text-muted">{children}</span>
  );
}

function ListPanel({ title, rows }: { title: string; rows: unknown[] }) {
  return (
    <div className="nada-panel p-4">
      <p className="mb-3 font-display text-sm text-cyan">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">لا سجلات.</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {rows.map((row, idx) => {
            const r = row as Record<string, unknown>;
            return (
              <li key={String(r.id ?? idx)} className="border-b border-white/5 pb-2">
                <p>{String(r.title ?? r.label ?? r.reference_code ?? r.name ?? "سجل")}</p>
                <p className="text-[11px] text-muted">
                  {String(r.status ?? r.category ?? "")}
                  {r.private ? " · خاص" : ""}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function TasksPanel() {
  const [tasks, setTasks] = useState<unknown[]>([]);
  const [title, setTitle] = useState("مهمة تشغيل منخفضة المخاطر");
  useEffect(() => {
    fetch("/api/tasks")
      .then((r) => r.json())
      .then((d) => setTasks(d.tasks ?? []));
  }, []);
  async function create() {
    await fetch("/api/tasks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title,
        moduleId: "tasks",
        payload: { actionType: "system.health" },
        priority: 55,
      }),
    });
    const d = await fetch("/api/tasks").then((r) => r.json());
    setTasks(d.tasks ?? []);
  }
  async function processQueue() {
    await fetch("/api/tasks?action=process", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "noop" }),
    });
    const d = await fetch("/api/tasks").then((r) => r.json());
    setTasks(d.tasks ?? []);
  }
  return (
    <div className="nada-panel space-y-3 p-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          className="flex-1 rounded border border-[var(--line)] bg-black/50 px-3 py-2"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button type="button" onClick={create} className="rounded bg-cyan px-4 py-2 text-black">
          إنشاء
        </button>
        <button type="button" onClick={processQueue} className="rounded border border-cyan px-4 py-2 text-cyan">
          تنفيذ الطابور
        </button>
      </div>
      <ListPanel title="المهام" rows={tasks} />
    </div>
  );
}

function ApprovalsPanel() {
  const [approvals, setApprovals] = useState<Array<Record<string, string>>>([]);
  async function load() {
    const d = await fetch("/api/approvals").then((r) => r.json());
    setApprovals(d.approvals ?? []);
  }
  useEffect(() => {
    load();
  }, []);
  async function decide(id: string, decision: "approved" | "rejected") {
    await fetch("/api/approvals", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ approvalId: id, decision }),
    });
    await load();
  }
  return (
    <div className="nada-panel space-y-3 p-4">
      {approvals.length === 0 && <p className="text-sm text-muted">لا موافقات.</p>}
      {approvals.map((a) => (
        <div key={a.id} className="border-b border-white/5 pb-3 text-sm">
          <p>{a.title}</p>
          <p className="text-[11px] text-muted">
            {a.status} · {a.risk_level}
          </p>
          {a.status === "pending" && (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                className="rounded bg-ok/20 px-3 py-1 text-ok"
                onClick={() => decide(a.id, "approved")}
              >
                موافقة
              </button>
              <button
                type="button"
                className="rounded bg-danger/20 px-3 py-1 text-danger"
                onClick={() => decide(a.id, "rejected")}
              >
                رفض
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function IntegrationsPanel() {
  const [data, setData] = useState<{ integrations?: unknown[] } | null>(null);
  useEffect(() => {
    fetch("/api/integrations")
      .then((r) => r.json())
      .then(setData);
  }, []);
  return <ListPanel title="التكاملات" rows={(data?.integrations as unknown[]) || []} />;
}

function AuditPanel() {
  const [logs, setLogs] = useState<unknown[]>([]);
  useEffect(() => {
    fetch("/api/audit")
      .then((r) => r.json())
      .then((d) => setLogs(d.logs ?? []));
  }, []);
  return (
    <div className="nada-panel p-4">
      <p className="mb-3 font-display text-sm text-cyan">AUDIT LOG</p>
      <ul className="space-y-2 text-sm">
        {logs.map((l, i) => {
          const row = l as Record<string, string>;
          return (
            <li key={row.id ?? i} className="border-b border-white/5 pb-2">
              <span className="text-cyan">{row.action}</span> · {row.severity}
              <span className="block text-[11px] text-muted">{row.created_at}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function XPanel({ data }: { data: Record<string, unknown> | null }) {
  const [live, setLive] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    fetch("/api/integrations")
      .then((r) => r.json())
      .then((d) => setLive(d.live?.x ?? null));
  }, []);
  return (
    <div className="nada-panel space-y-2 p-4 text-sm">
      <p className="font-display text-cyan">@c2shm7</p>
      <pre className="overflow-x-auto rounded bg-black/50 p-3 text-[11px] text-muted">
        {JSON.stringify(live ?? data?.runtime ?? {}, null, 2)}
      </pre>
      <p className="text-xs text-warn">
        البث الحي داخل التطبيق يتطلب X_BEARER_TOKEN. لا يتم اختلاق مقاييس.
      </p>
    </div>
  );
}

function WebsitePanel() {
  const [live, setLive] = useState<unknown>(null);
  useEffect(() => {
    fetch("/api/integrations")
      .then((r) => r.json())
      .then((d) => setLive(d.live?.website));
  }, []);
  return (
    <div className="nada-panel p-4 text-sm">
      <p className="mb-2">مراقبة https://bl3os.com/ — قراءة فقط</p>
      <pre className="overflow-x-auto rounded bg-black/50 p-3 text-[11px] text-muted">
        {JSON.stringify(live, null, 2)}
      </pre>
      <p className="mt-2 text-xs text-warn">
        سياسة حماية: لا كتابة على الإنتاج من هذه الوحدة بدون موافقة + نسخة + خطة تراجع.
      </p>
    </div>
  );
}

function GithubPanel() {
  const [live, setLive] = useState<unknown>(null);
  useEffect(() => {
    fetch("/api/integrations")
      .then((r) => r.json())
      .then((d) => setLive(d.live?.github));
  }, []);
  return (
    <div className="nada-panel p-4 text-sm">
      <pre className="overflow-x-auto rounded bg-black/50 p-3 text-[11px] text-muted">
        {JSON.stringify(live, null, 2)}
      </pre>
    </div>
  );
}

function ReportsPanel() {
  const [report, setReport] = useState<unknown>(null);
  async function generate() {
    const d = await fetch("/api/reports", { method: "POST" }).then((r) => r.json());
    setReport(d);
  }
  return (
    <div className="nada-panel space-y-3 p-4">
      <button type="button" onClick={generate} className="rounded bg-cyan px-4 py-2 text-black">
        توليد تقرير
      </button>
      <pre className="overflow-x-auto rounded bg-black/50 p-3 text-[11px] text-muted">
        {JSON.stringify(report, null, 2)}
      </pre>
    </div>
  );
}

function BackupPanel() {
  const [backups, setBackups] = useState<unknown[]>([]);
  const [msg, setMsg] = useState("");
  async function load() {
    const d = await fetch("/api/backup").then((r) => r.json());
    setBackups(d.backups ?? []);
  }
  useEffect(() => {
    load();
  }, []);
  async function create() {
    await fetch("/api/backup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "create", label: "ui-backup" }),
    });
    await load();
  }
  async function rollback() {
    const d = await fetch("/api/backup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "rollback" }),
    }).then((r) => r.json());
    setMsg(d.message ?? "");
  }
  return (
    <div className="nada-panel space-y-3 p-4">
      <div className="flex gap-2">
        <button type="button" onClick={create} className="rounded bg-cyan px-4 py-2 text-black">
          نسخ احتياطي
        </button>
        <button type="button" onClick={rollback} className="rounded border border-warn px-4 py-2 text-warn">
          خطة تراجع
        </button>
      </div>
      {msg && <p className="text-sm text-ok">{msg}</p>}
      <ListPanel title="اللقطات" rows={backups} />
    </div>
  );
}

export type { ModuleDefinition };
