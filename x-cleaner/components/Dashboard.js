"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const CATEGORY_LABELS = {
  originals: "أصلية",
  replies: "ردود",
  reposts: "إعادات نشر",
  likes: "إعجابات",
  ghosts: "تاريخية/شبحية",
};

function flattenItems(inventory) {
  if (!inventory?.items) return [];
  return [
    ...inventory.items.originals,
    ...inventory.items.replies,
    ...inventory.items.reposts,
    ...inventory.items.likes,
    ...inventory.items.ghostCandidates,
  ];
}

export function Dashboard() {
  const [status, setStatus] = useState(null);
  const [inventory, setInventory] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [categories, setCategories] = useState({
    originals: true,
    replies: true,
    reposts: true,
    likes: true,
    ghosts: true,
  });
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);
  const [job, setJob] = useState(null);
  const [verify, setVerify] = useState(null);
  const [confirmSpend, setConfirmSpend] = useState(false);

  const loadStatus = useCallback(async () => {
    const res = await fetch("/api/status", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "status_failed");
    setStatus(data);
    return data;
  }, []);

  const loadInventory = useCallback(async () => {
    setBusy("inventory");
    setMessage(null);
    try {
      const res = await fetch("/api/inventory", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "inventory_failed");
      setInventory(data);
      const all = flattenItems(data).map((i) => i.id);
      setSelected(new Set(all));
      setMessage({
        type: data.sampleData ? "warn" : "ok",
        text: data.sampleData
          ? "وضع المعاينة: بيانات عيّنة لأن بيانات اعتماد X API غير مهيأة أو لم يُربط الحساب بعد."
          : "تم جلب الجرد الحي من X API.",
      });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    } finally {
      setBusy("");
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await loadStatus();
        const params = new URLSearchParams(window.location.search);
        const auth = params.get("auth");
        if (auth === "ok") {
          setMessage({ type: "ok", text: "تم ربط حساب X بنجاح عبر OAuth 2.0." });
          window.history.replaceState({}, "", "/");
        } else if (auth === "error") {
          setMessage({
            type: "danger",
            text: `فشل الربط: ${params.get("reason") || "unknown"}`,
          });
          window.history.replaceState({}, "", "/");
        }
        await loadInventory();
      } catch (err) {
        setMessage({ type: "danger", text: err.message });
      }
    })();
  }, [loadInventory, loadStatus]);

  const visibleItems = useMemo(() => {
    if (!inventory?.items) return [];
    const out = [];
    if (categories.originals) out.push(...inventory.items.originals);
    if (categories.replies) out.push(...inventory.items.replies);
    if (categories.reposts) out.push(...inventory.items.reposts);
    if (categories.likes) out.push(...inventory.items.likes);
    if (categories.ghosts) out.push(...inventory.items.ghostCandidates);
    return out;
  }, [inventory, categories]);

  const estimatedCost = useMemo(() => {
    const n = visibleItems.filter((i) => selected.has(i.id)).length;
    return (n * 0.01).toFixed(2);
  }, [visibleItems, selected]);

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectVisible(all) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const item of visibleItems) {
        if (all) next.add(item.id);
        else next.delete(item.id);
      }
      return next;
    });
  }

  async function connectX() {
    setBusy("auth");
    try {
      const res = await fetch("/api/auth/start", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "auth_start_failed");
      window.location.href = data.authorizeUrl;
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
      setBusy("");
    }
  }

  async function logoutX() {
    setBusy("logout");
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      await loadStatus();
      setMessage({ type: "ok", text: "تم فصل جلسة X من هذا التطبيق." });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    } finally {
      setBusy("");
    }
  }

  async function runJob({ previewOnly, mode }) {
    setBusy(previewOnly ? "preview" : "delete");
    setMessage(null);
    try {
      const selectedIds = visibleItems
        .filter((i) => selected.has(i.id))
        .map((i) => i.id);

      if (!selectedIds.length && mode !== "all") {
        throw new Error("حدّد عنصراً واحداً على الأقل.");
      }

      if (!previewOnly && !confirmSpend) {
        throw new Error("فعّل تأكيد التكلفة قبل الحذف الفعلي.");
      }

      const res = await fetch("/api/jobs/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          previewOnly,
          mode,
          selectedIds,
          categories,
          confirmSpend: previewOnly ? false : confirmSpend,
          estimatedCostUsd: Number(estimatedCost),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "job_failed");
      setJob(data.job);
      setMessage({
        type: previewOnly ? "ok" : data.demo ? "warn" : "ok",
        text: previewOnly
          ? `معاينة جاهزة: ${data.planCount} عنصراً — تقدير التكلفة $${data.estimatedCostUsd}`
          : data.demo
            ? `تشغيل تجريبي فقط (بدون حذف حقيقي): ${data.planCount} عنصراً.`
            : `اكتمل التنفيذ: ${data.planCount} عنصراً.`,
      });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    } finally {
      setBusy("");
    }
  }

  async function runVerify() {
    setBusy("verify");
    try {
      const res = await fetch("/api/verify", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "verify_failed");
      setVerify(data);
      setMessage({ type: "ok", text: "تم التحقق من المحتوى المتبقي." });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    } finally {
      setBusy("");
    }
  }

  const progress = job?.progress || null;
  const pct =
    progress?.total > 0 ? Math.round((100 * (progress.done || 0)) / progress.total) : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <strong>منظّف حساب X</strong>
          <span>خاص بـ @{status?.capability?.targetUsername || "c2shm7"} — واجهات رسمية فقط</span>
        </div>
        <span className={`pill ${status?.xConnected ? "ok" : "warn"}`}>
          {status?.xConnected
            ? `مرتبط: @${status.xUser?.username}`
            : status?.credentialsConfigured
              ? "بانتظار OAuth"
              : "وضع معاينة / بلا اعتمادات"}
        </span>
      </header>

      <section className="hero">
        <h1>نظّف المحتوى مع الإبقاء على الحساب</h1>
        <p>
          جرد المنشورات والردود والإعادات والإعجابات، معاينة قبل الحذف، دفعات مع تتبّع وحدود المعدّل،
          ثم تحقق مما تبقّى — دون تعطيل الحساب أو المساس بالمتابعين أو الاسم أو Premium+ أو الصورة أو النبذة.
        </p>
        <div className="hero-actions">
          {!status?.xConnected ? (
            <button className="btn btn-primary" disabled={!!busy} onClick={connectX}>
              ربط X عبر OAuth
            </button>
          ) : (
            <button className="btn btn-ghost" disabled={!!busy} onClick={logoutX}>
              فصل الجلسة
            </button>
          )}
          <button className="btn btn-ghost" disabled={!!busy} onClick={loadInventory}>
            {busy === "inventory" ? "جارٍ الجرد…" : "تحديث الجرد"}
          </button>
          <button className="btn btn-ghost" disabled={!!busy} onClick={runVerify}>
            التحقق مما تبقّى
          </button>
        </div>
      </section>

      {message ? <div className={`banner ${message.type}`}>{message.text}</div> : null}

      <div className="banner warn">
        <strong>حالة الأمان والتشغيل:</strong>
        <ul className="req-list">
          <li>
            واجهات مدفوعة:{" "}
            {status?.capability?.paidApiEnabled ? "مفعّلة" : "مقفل (PAID_X_API_ENABLED≠true)"}
          </li>
          <li>
            الحذف الحقيقي:{" "}
            {status?.capability?.liveDeletesEnabled
              ? "مفعّل"
              : "مقفل (LIVE_DELETES_ENABLED≠true) — لن يُحذف شيء حتى توافق على المعاينة النهائية"}
          </li>
          <li>
            OAuth مع جلسة موجودة: ممكن فقط إن كان متصفح الموافقة يملك كوكيز x.com لـ @c2shm7؛ جلسة تطبيق iOS وحدها لا تكفي. إن طُلب تسجيل دخول جديد وبريد التحقق غير متاح، يتوقف المسار.
          </li>
        </ul>
        <ol className="req-list">
          {(status?.capability?.blockers || []).map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ol>
      </div>

      <div className="grid">
        <div className="stat">
          <b>{inventory?.counts?.originals ?? "—"}</b>
          <span>منشورات أصلية</span>
        </div>
        <div className="stat">
          <b>{inventory?.counts?.replies ?? "—"}</b>
          <span>ردود وتعليقات</span>
        </div>
        <div className="stat">
          <b>{inventory?.counts?.reposts ?? "—"}</b>
          <span>إعادات نشر</span>
        </div>
        <div className="stat">
          <b>{inventory?.counts?.likes ?? "—"}</b>
          <span>إعجابات</span>
        </div>
      </div>

      <section className="panel">
        <h2>الحفاظ على الحساب</h2>
        <p className="sub">
          التطبيق يستدعي فقط حذف المحتوى / إلغاء الإعجاب / إلغاء إعادة النشر. لا توجد مسارات لتعطيل الحساب أو تغيير الملف الشخصي.
        </p>
        <div className="checks">
          {Object.entries(status?.preservation || {}).map(([k, v]) => (
            <label key={k}>
              <input type="checkbox" checked readOnly /> {k}: {v}
            </label>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>الجرد والمعاينة</h2>
        <p className="sub">
          حدّد الفئات والعناصر، شغّل المعاينة أولاً، ثم الحذف بعد تأكيد التكلفة المقدّرة
          (${estimatedCost} تقريباً بـ $0.01 لكل عملية حذف تفاعل).
        </p>

        <div className="checks">
          {Object.keys(CATEGORY_LABELS).map((key) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={categories[key]}
                onChange={(e) =>
                  setCategories((c) => ({ ...c, [key]: e.target.checked }))
                }
              />
              {CATEGORY_LABELS[key]}
              {key === "ghosts" && inventory?.counts?.ghostCandidates != null
                ? ` (${inventory.counts.ghostCandidates})`
                : ""}
            </label>
          ))}
        </div>

        <div className="toolbar">
          <button className="btn btn-ghost" onClick={() => selectVisible(true)}>
            تحديد الظاهر
          </button>
          <button className="btn btn-ghost" onClick={() => selectVisible(false)}>
            إلغاء تحديد الظاهر
          </button>
          <button
            className="btn btn-primary"
            disabled={!!busy}
            onClick={() => runJob({ previewOnly: true, mode: "selected" })}
          >
            {busy === "preview" ? "معاينة…" : "معاينة قبل الحذف"}
          </button>
          <button
            className="btn btn-danger"
            disabled={!!busy || !confirmSpend}
            onClick={() => runJob({ previewOnly: false, mode: "selected" })}
          >
            {busy === "delete" ? "تنفيذ…" : "حذف المحدّد"}
          </button>
          <button
            className="btn btn-danger"
            disabled={!!busy || !confirmSpend}
            onClick={() => runJob({ previewOnly: false, mode: "all" })}
          >
            حذف كل الفئات المفعّلة
          </button>
        </div>

        <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", marginBottom: "0.9rem" }}>
          <input
            type="checkbox"
            checked={confirmSpend}
            onChange={(e) => setConfirmSpend(e.target.checked)}
          />
          <span>
            أوافق على استهلاك أرصدة X API pay-per-use للحذف الفعلي (تقدير ${estimatedCost}). لن يُنفَّذ الحذف دون هذا التأكيد.
          </span>
        </label>

        {progress ? (
          <>
            <div className="progress">
              <i style={{ width: `${pct}%` }} />
            </div>
            <div className="sub">
              التقدم: {progress.done}/{progress.total} — نجح {progress.ok} / فشل {progress.failed} / تخطّي{" "}
              {progress.skipped} — الحالة: {job?.status}
            </div>
          </>
        ) : null}

        <div className="list">
          {visibleItems.map((item) => (
            <label className="item" key={item.id}>
              <input
                type="checkbox"
                checked={selected.has(item.id)}
                onChange={() => toggleOne(item.id)}
              />
              <div>
                <div>{item.text || "(بدون نص)"}</div>
                <div className="meta">
                  {item.createdAt ? new Date(item.createdAt).toLocaleString("ar-SA") : "—"}
                  {" · "}
                  <a href={item.url} target="_blank" rel="noreferrer">
                    فتح
                  </a>
                  {item.reason ? ` · ${item.reason}` : ""}
                </div>
              </div>
              <span className="tag">{item.category}</span>
            </label>
          ))}
          {!visibleItems.length ? (
            <div className="banner">لا عناصر في الفئات المحددة بعد. حدّث الجرد أو فعّل فئات أخرى.</div>
          ) : null}
        </div>
      </section>

      {inventory?.notes?.length ? (
        <section className="panel">
          <h2>ملاحظات الجرد</h2>
          <ul className="req-list">
            {inventory.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          {inventory.counts?.profileTweetCountReported != null ? (
            <p className="sub">
              عداد الملف المُبلَّغ: {inventory.counts.profileTweetCountReported} — المجلوب من الخط الزمني:{" "}
              {inventory.counts.timelineFetched}
              {inventory.counts.unresolvedGapEstimate
                ? ` — فجوة تقديرية غير محلولة: ${inventory.counts.unresolvedGapEstimate}`
                : ""}
            </p>
          ) : null}
        </section>
      ) : null}

      {verify ? (
        <section className="panel">
          <h2>تقرير المتبقي</h2>
          <p className="sub">آخر تحقق: {new Date(verify.fetchedAt).toLocaleString("ar-SA")}</p>
          <div className="grid">
            <div className="stat">
              <b>{verify.remaining?.originals ?? 0}</b>
              <span>أصلية متبقية</span>
            </div>
            <div className="stat">
              <b>{verify.remaining?.replies ?? 0}</b>
              <span>ردود متبقية</span>
            </div>
            <div className="stat">
              <b>{verify.remaining?.reposts ?? 0}</b>
              <span>إعادات متبقية</span>
            </div>
            <div className="stat">
              <b>{verify.remaining?.likes ?? 0}</b>
              <span>إعجابات متبقية</span>
            </div>
          </div>
        </section>
      ) : null}

      <p className="footer-note">
        دعم الحالة PSDM-1123206 خارج نطاق هذا التطبيق. لا يُعاد فتح استكشاف البريد/الأرشيف غير الناجح هنا.
        المسار الوحيد للتنفيذ: Developer Console → OAuth 2.0 PKCE → أرصدة pay-per-use بموافقتك.
        {status?.viewer?.simulated ? " المعاينة المحلية تعرض هوية Cursor محاكاة." : ""}
      </p>
    </div>
  );
}
