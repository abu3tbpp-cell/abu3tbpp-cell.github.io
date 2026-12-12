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
  const [confirmPaidReads, setConfirmPaidReads] = useState(false);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [loginPassword, setLoginPassword] = useState("");

  const loadStatus = useCallback(async () => {
    const res = await fetch("/api/status", { cache: "no-store" });
    const data = await res.json();
    if (res.status === 401 && data.error === "login_required") {
      setNeedsLogin(true);
      throw new Error("login_required");
    }
    if (!res.ok) throw new Error(data.error || "status_failed");
    setNeedsLogin(false);
    setStatus(data);
    return data;
  }, []);

  const loadInventory = useCallback(async (paid = false) => {
    setBusy("inventory");
    setMessage(null);
    try {
      const q = paid ? "?confirmPaidReads=true" : "";
      const res = await fetch(`/api/inventory${q}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "inventory_failed");
      setInventory(data);
      const all = flattenItems(data).map((i) => i.id);
      setSelected(new Set(all));
      setMessage({
        type: data.sampleData || data.paidReadsSkipped ? "warn" : "ok",
        text:
          data.sampleData || data.paidReadsSkipped
            ? "معاينة بدون رسوم: بيانات عيّنة. فعّل تأكيد القراءة المدفوعة فقط بعد الموافقة."
            : "تم جلب الجرد الحي من X API.",
      });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    } finally {
      setBusy("");
    }
  }, []);

  useEffect(() => {
    setCallbackUrl(`${window.location.origin}/api/auth/callback`);
    (async () => {
      try {
        await loadStatus();
        const params = new URLSearchParams(window.location.search);
        const auth = params.get("auth");
        if (auth === "ok") {
          setMessage({
            type: "ok",
            text: "Connected: X account authorized via OAuth 2.0. No deletes or paid reads yet.",
          });
          window.history.replaceState({}, "", "/");
        } else if (auth === "error") {
          setMessage({
            type: "danger",
            text: `فشل الربط: ${params.get("reason") || "unknown"}`,
          });
          window.history.replaceState({}, "", "/");
        }
        await loadInventory(false);
      } catch (err) {
        if (err.message !== "login_required") {
          setMessage({ type: "danger", text: err.message });
        }
      }
    })();
  }, [loadInventory, loadStatus]);

  async function submitLogin(e) {
    e.preventDefault();
    setBusy("login");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "login_failed");
      setNeedsLogin(false);
      setLoginPassword("");
      await loadStatus();
      await loadInventory(false);
      setMessage({ type: "ok", text: "Private access granted. Deletes remain locked." });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    } finally {
      setBusy("");
    }
  }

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

  const selectedCount = useMemo(
    () => visibleItems.filter((i) => selected.has(i.id)).length,
    [visibleItems, selected],
  );

  const selectedDeleteCost = useMemo(
    () => (selectedCount * 0.01).toFixed(2),
    [selectedCount],
  );

  const totalCost = status?.totalDeletionCost;
  const liveDeletesLocked = !status?.liveDeletesEnabled;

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
      if (!status?.connectReady) {
        throw new Error(
          "Add X_CLIENT_ID (and X_CLIENT_SECRET if confidential) in App Secrets, register the callback URL in developer.x.com, then retry Connect X Account.",
        );
      }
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

      if (!previewOnly) {
        throw new Error(
          "Live deletion is locked until you approve. LIVE_DELETES_ENABLED stays off.",
        );
      }

      const res = await fetch("/api/jobs/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          previewOnly: true,
          mode,
          selectedIds,
          categories,
          confirmSpend: false,
          estimatedCostUsd: Number(selectedDeleteCost),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "job_failed");
      setJob(data.job);
      setMessage({
        type: "ok",
        text: `Preview only: ${data.planCount} items — selected delete estimate $${data.estimatedCostUsd}. Nothing deleted.`,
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
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmPaidReads }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "verify_failed");
      setVerify(data);
      setMessage({
        type: data.sampleData || data.paidReadsSkipped ? "warn" : "ok",
        text:
          data.sampleData || data.paidReadsSkipped
            ? "Verify used sample data (paid reads not confirmed)."
            : "تم التحقق من المحتوى المتبقي.",
      });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    } finally {
      setBusy("");
    }
  }

  const progress = job?.progress || null;
  const pct =
    progress?.total > 0 ? Math.round((100 * (progress.done || 0)) / progress.total) : 0;

  if (needsLogin) {
    return (
      <div className="app-shell">
        <section className="hero">
          <h1>Private access</h1>
          <p>Enter the app password to open the cleaner. Paid API and live deletes stay off.</p>
          <form onSubmit={submitLogin} className="hero-actions" style={{ flexDirection: "column", alignItems: "stretch", maxWidth: 360 }}>
            <input
              type="password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="App password"
              style={{
                padding: "0.75rem 1rem",
                borderRadius: 14,
                border: "1px solid var(--line)",
                background: "rgba(0,0,0,0.35)",
                color: "var(--text)",
              }}
              autoComplete="current-password"
            />
            <button className="btn btn-primary" type="submit" disabled={!!busy}>
              {busy === "login" ? "Opening…" : "Enter"}
            </button>
          </form>
          {message ? <div className={`banner ${message.type}`}>{message.text}</div> : null}
        </section>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <strong>منظّف حساب X</strong>
          <span>Private cleaner for @{status?.capability?.targetUsername || "c2shm7"}</span>
        </div>
        <span className={`pill ${status?.xConnected ? "ok" : "warn"}`}>
          {status?.xConnected
            ? `Connected: @${status.xUser?.username}`
            : status?.connectReady
              ? "Ready to connect"
              : "Needs X_CLIENT_ID"}
        </span>
      </header>

      <section className="hero">
        <h1>X Account Cleaner</h1>
        <p>
          Authorize @c2shm7, review the full deletion cost, then preview items.
          Nothing is deleted and no API charges run until you explicitly approve.
        </p>
        <div className="hero-actions">
          {!status?.xConnected ? (
            <button
              className="btn btn-primary"
              disabled={!!busy}
              onClick={connectX}
              type="button"
            >
              {busy === "auth" ? "Connecting…" : "Connect X Account"}
            </button>
          ) : (
            <button className="btn btn-ghost" disabled={!!busy} onClick={logoutX} type="button">
              Disconnect X
            </button>
          )}
          <button
            className="btn btn-ghost"
            disabled={!!busy}
            onClick={() => loadInventory(confirmPaidReads)}
            type="button"
          >
            {busy === "inventory" ? "Loading…" : "Refresh inventory"}
          </button>
          <button className="btn btn-ghost" disabled={!!busy} onClick={runVerify} type="button">
            Verify remaining
          </button>
        </div>
        <label
          style={{
            display: "flex",
            gap: "0.5rem",
            alignItems: "flex-start",
            marginTop: "1rem",
            color: "var(--mist)",
            fontSize: "0.92rem",
          }}
        >
          <input
            type="checkbox"
            checked={confirmPaidReads}
            onChange={(e) => setConfirmPaidReads(e.target.checked)}
          />
          <span>
            Confirm paid X API inventory/verify reads (only after you approve spend). Leave unchecked
            for free sample data.
          </span>
        </label>
      </section>

      {message ? <div className={`banner ${message.type}`}>{message.text}</div> : null}

      <section className="panel">
        <h2>Total deletion cost (before approval)</h2>
        <p className="sub">
          Based on @c2shm7 profile counters: {status?.knownMetrics?.tweetCount ?? 537} posts +{" "}
          {status?.knownMetrics?.likeCount ?? 345} likes. No credits charged yet.
        </p>
        <div className="grid">
          <div className="stat">
            <b>${totalCost?.deletionOnlyUsd?.toFixed?.(2) ?? totalCost?.deletionOnlyUsd ?? "8.82"}</b>
            <span>Deletes only ($0.01 each)</span>
          </div>
          <div className="stat">
            <b>${totalCost?.inventoryReadEstimateUsd ?? "0.89"}</b>
            <span>Inventory reads (owned)</span>
          </div>
          <div className="stat">
            <b>${totalCost?.headlineUsd ?? "9.71"}</b>
            <span>Total estimate</span>
          </div>
          <div className="stat">
            <b>{liveDeletesLocked ? "LOCKED" : "OPEN"}</b>
            <span>Live deletes</span>
          </div>
        </div>
        <div className="banner ok">
          Charged so far: $0.00 — paid reads and deletes remain locked until you approve.
        </div>
      </section>

      <section className="panel">
        <h2>Connect setup</h2>
        <p className="sub">
          Create an OAuth 2.0 app at developer.x.com, add the callback below, then set App Secrets.
          OAuth itself does not delete content and does not inventory (no paid reads while locked).
        </p>
        <ol className="req-list">
          <li>
            Callback URL to register:{" "}
            <code style={{ color: "var(--steel)" }}>{callbackUrl || "…/api/auth/callback"}</code>
          </li>
          <li>
            Secrets: <code>X_CLIENT_ID</code>, optional <code>X_CLIENT_SECRET</code>, optional{" "}
            <code>APP_BASE_URL</code> = this site origin
          </li>
          <li>
            Keep <code>PAID_X_API_ENABLED</code> and <code>LIVE_DELETES_ENABLED</code> unset until you
            approve the final preview
          </li>
          <li>
            Open Connect X Account in a browser already signed into x.com as @c2shm7 if possible
          </li>
        </ol>
        {!status?.connectReady ? (
          <div className="banner warn">
            Connect X Account is wired, but needs <code>X_CLIENT_ID</code> in{" "}
            <a href="https://cursor.com/dashboard/apps/security/secrets" target="_blank" rel="noreferrer">
              Apps → App Secrets
            </a>
            . After you save it, reload and press the button.
          </div>
        ) : (
          <div className="banner ok">
            Credentials detected. Press <strong>Connect X Account</strong> to authorize.
          </div>
        )}
      </section>

      <div className="banner warn">
        <strong>Safety:</strong> paid API{" "}
        {status?.paidApiEnabled ? "ON" : "OFF"} · live deletes{" "}
        {status?.liveDeletesEnabled ? "ON" : "OFF (default)"} · selection delete estimate $
        {selectedDeleteCost}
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
        <h2>Preview only (no deletion)</h2>
        <p className="sub">
          Selected delete estimate: ${selectedDeleteCost}. Full-account total remains $
          {totalCost?.headlineUsd ?? "9.71"} until you approve.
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
          <button className="btn btn-ghost" onClick={() => selectVisible(true)} type="button">
            Select visible
          </button>
          <button className="btn btn-ghost" onClick={() => selectVisible(false)} type="button">
            Clear visible
          </button>
          <button
            className="btn btn-primary"
            disabled={!!busy}
            onClick={() => runJob({ previewOnly: true, mode: "selected" })}
            type="button"
          >
            {busy === "preview" ? "Preview…" : "Preview selection"}
          </button>
          <button className="btn btn-danger" disabled type="button" title="Locked until you approve">
            Delete selected (locked)
          </button>
          <button className="btn btn-danger" disabled type="button" title="Locked until you approve">
            Delete all (locked)
          </button>
        </div>

        <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", marginBottom: "0.9rem" }}>
          <input
            type="checkbox"
            checked={confirmSpend}
            onChange={(e) => setConfirmSpend(e.target.checked)}
            disabled
          />
          <span>
            Spend confirmation disabled until you approve the final preview (total ~$
            {totalCost?.headlineUsd ?? "9.71"}).
          </span>
        </label>

        {progress ? (
          <>
            <div className="progress">
              <i style={{ width: `${pct}%` }} />
            </div>
            <div className="sub">
              Progress: {progress.done}/{progress.total} — ok {progress.ok} / failed {progress.failed}{" "}
              / skipped {progress.skipped} — {job?.status}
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
            <div className="banner">No items in selected categories.</div>
          ) : null}
        </div>
      </section>

      {verify ? (
        <section className="panel">
          <h2>Remaining report</h2>
          <p className="sub">{new Date(verify.fetchedAt).toLocaleString("ar-SA")}</p>
          <div className="grid">
            <div className="stat">
              <b>{verify.remaining?.originals ?? 0}</b>
              <span>أصلية</span>
            </div>
            <div className="stat">
              <b>{verify.remaining?.replies ?? 0}</b>
              <span>ردود</span>
            </div>
            <div className="stat">
              <b>{verify.remaining?.reposts ?? 0}</b>
              <span>إعادات</span>
            </div>
            <div className="stat">
              <b>{verify.remaining?.likes ?? 0}</b>
              <span>إعجابات</span>
            </div>
          </div>
        </section>
      ) : null}

      <p className="footer-note">
        Private Cursor app · deletes and paid inventory locked · PSDM-1123206 out of scope here.
        {status?.viewer?.simulated ? " Local preview uses a simulated Cursor viewer." : ""}
      </p>
    </div>
  );
}
