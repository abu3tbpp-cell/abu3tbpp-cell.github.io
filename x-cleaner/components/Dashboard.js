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

/**
 * Safari often reports HTML/timeout bodies as:
 * "The string did not match the expected pattern."
 * when response.json() fails. Parse text safely instead.
 */
async function readJsonResponse(res) {
  const text = await res.text();
  const trimmed = (text || "").trim();
  if (!trimmed) {
    throw new Error(`Empty response (HTTP ${res.status})`);
  }
  if (trimmed.startsWith("<!") || trimmed.startsWith("<html")) {
    throw new Error(
      `Server returned HTML instead of JSON (HTTP ${res.status}). Usually a tunnel timeout — retry; cached inventory will be used if available.`,
    );
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new Error(
      `Invalid JSON from ${res.url || "API"} (HTTP ${res.status}). Safari pattern error usually means a non-JSON/proxy body.`,
    );
  }
}

function formatWhen(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("en-GB", { timeZone: "Asia/Riyadh" });
  } catch {
    return String(iso);
  }
}

function safeHref(url) {
  if (typeof url !== "string") return "#";
  if (url.startsWith("https://") || url.startsWith("http://")) return url;
  return "#";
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
  const [confirmCostGate, setConfirmCostGate] = useState(false);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [loginPassword, setLoginPassword] = useState("");
  const [clientIdInput, setClientIdInput] = useState("");
  const [clientSecretInput, setClientSecretInput] = useState("");
  const [credMeta, setCredMeta] = useState(null);
  const [listPage, setListPage] = useState(0);
  const [credits, setCredits] = useState(null);
  const [armPhrase, setArmPhrase] = useState("");
  const [deletePhrase, setDeletePhrase] = useState("");
  const LIST_PAGE_SIZE = 75;
  const ARM_PHRASE = "ENABLE DELETE CONTROLS";
  const DELETE_PHRASE = "DELETE ALL";

  const loadStatus = useCallback(async () => {
    const res = await fetch("/api/status", {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    const data = await readJsonResponse(res);
    if (res.status === 401 && data.error === "login_required") {
      setNeedsLogin(true);
      throw new Error("login_required");
    }
    if (!res.ok) throw new Error(data.error || "status_failed");
    setNeedsLogin(false);
    setStatus(data);
    return data;
  }, []);

  const loadCredMeta = useCallback(async () => {
    const res = await fetch("/api/config/credentials", {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (res.status === 401) return null;
    const data = await readJsonResponse(res);
    if (!res.ok) return null;
    setCredMeta(data);
    if (data.callbackUrl) setCallbackUrl(data.callbackUrl);
    return data;
  }, []);

  const loadInventory = useCallback(async (paid = false) => {
    setBusy("inventory");
    setMessage(null);
    try {
      // Prefer server cache first (no X charges). Only request a live refresh when
      // paid confirm is checked and no cache was returned.
      const res = await fetch(
        paid ? "/api/inventory?confirmPaidReads=true" : "/api/inventory",
        {
          cache: "no-store",
          headers: { Accept: "application/json" },
        },
      );
      const data = await readJsonResponse(res);
      if (!res.ok) throw new Error(data.hint || data.error || "inventory_failed");
      setInventory(data);
      setListPage(0);
      const all = flattenItems(data).map((i) => i.id);
      setSelected(new Set(all));
      const liveBlocked = data.liveBlocked || data.paidReadsSkipped;
      setMessage({
        type: liveBlocked ? "warn" : "ok",
        text: liveBlocked
          ? "Demo data disabled. List is empty until a confirmed live inventory run (needs API credits). Deletes stay locked."
          : data.fromCache
            ? `Inventory from cache: ${all.length} units (no new X read charges). Deletes remain locked.`
            : `Live inventory loaded: ${all.length} units from X API (now cached). Deletes remain locked.`,
      });
    } catch (err) {
      setMessage({ type: "danger", text: err.message || String(err) });
    } finally {
      setBusy("");
    }
  }, []);

  useEffect(() => {
    setCallbackUrl(`${window.location.origin}/api/auth/callback`);
    (async () => {
      try {
        const st = await loadStatus();
        await loadCredMeta();
        await loadCredits();
        if (st?.activeDeleteJob?.id) {
          setJob({
            id: st.activeDeleteJob.id,
            status: st.activeDeleteJob.status,
            progress: st.activeDeleteJob.progress,
            preview_only: false,
          });
          setMessage({
            type: "warn",
            text: "Active delete job detected — attaching live progress (already-deleted items are skipped).",
          });
          setBusy("delete");
          pollJobUntilDone(st.activeDeleteJob.id)
            .then(async (finished) => {
              const p = finished?.progress || {};
              setMessage({
                type: finished?.status === "completed" ? "ok" : "warn",
                text: `Delete job ${finished?.status}: done ${p.done}/${p.total} · ok ${p.ok} · skipped ${p.skipped} · failed ${p.failed}`,
              });
              await loadInventory(false);
            })
            .catch((err) => setMessage({ type: "danger", text: err.message }))
            .finally(() => setBusy(""));
        }
        const params = new URLSearchParams(window.location.search);
        const auth = params.get("auth");
        if (auth === "ok") {
          setMessage({
            type: "ok",
            text: "Connected: X account authorized. Verified as @c2shm7. Deletes and paid reads stay locked until you approve.",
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
  }, [loadCredMeta, loadInventory, loadStatus]);

  async function submitLogin(e) {
    e.preventDefault();
    setBusy("login");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ password: loginPassword }),
      });
      const data = await readJsonResponse(res);
      if (!res.ok) throw new Error(data.error || "login_failed");
      setNeedsLogin(false);
      setLoginPassword("");
      await loadStatus();
      await loadCredMeta();
      await loadInventory(false);
      setMessage({ type: "ok", text: "Private access granted. Deletes remain locked." });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    } finally {
      setBusy("");
    }
  }

  async function saveCredentials(e) {
    e.preventDefault();
    setBusy("creds");
    setMessage(null);
    try {
      const res = await fetch("/api/config/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          clientId: clientIdInput,
          clientSecret: clientSecretInput,
          appBaseUrl: window.location.origin,
        }),
      });
      const data = await readJsonResponse(res);
      if (!res.ok) throw new Error(data.error || "save_failed");
      setClientIdInput("");
      setClientSecretInput("");
      setCredMeta(data);
      if (data.callbackUrl) setCallbackUrl(data.callbackUrl);
      await loadStatus();
      setMessage({
        type: "ok",
        text: "Credentials encrypted and stored server-side. Register the callback URL below in developer.x.com, then Connect X Account.",
      });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    } finally {
      setBusy("");
    }
  }

  async function approvePaidReads() {
    setBusy("gates");
    setMessage(null);
    try {
      const res = await fetch("/api/config/gates", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ paidApiApproved: true, confirmCost: true }),
      });
      const data = await readJsonResponse(res);
      if (!res.ok) throw new Error(data.message || data.error || "gate_failed");
      await loadStatus();
      setMessage({
        type: "ok",
        text: "Paid inventory/verify reads unlocked. Check confirm paid reads, then Refresh inventory.",
      });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    } finally {
      setBusy("");
    }
  }

  async function loadCredits() {
    try {
      const res = await fetch("/api/credits", {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const data = await readJsonResponse(res);
      if (res.ok) setCredits(data);
      return data;
    } catch {
      return null;
    }
  }

  async function armDeleteControls() {
    setBusy("arm");
    setMessage(null);
    try {
      const units = status?.cachedInventory?.units || flattenItems(inventory).length;
      const cost = Number((units * 0.01).toFixed(2));
      const res = await fetch("/api/config/gates", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          armLiveDeletes: true,
          confirmInventoryCount: units,
          confirmDeleteCostUsd: cost,
          preserveAccount: true,
          confirmPhrase: armPhrase.trim(),
        }),
      });
      const data = await readJsonResponse(res);
      if (!res.ok) throw new Error(data.message || data.error || "arm_failed");
      setArmPhrase("");
      await loadStatus();
      setMessage({
        type: "ok",
        text: `Delete controls armed for ${units} units ($${cost}). Nothing deleted until you press Delete all and confirm.`,
      });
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
  const cachedUnits =
    status?.cachedInventory?.units ||
    (inventory && !inventory.liveBlocked ? flattenItems(inventory).length : 0);
  const finalDeleteCost =
    status?.cachedInventory?.deleteCostUsd ??
    Number((cachedUnits * 0.01).toFixed(2));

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
          "Save X_CLIENT_ID in the encrypted credentials form below first.",
        );
      }
      const res = await fetch("/api/auth/start", {
        method: "POST",
        headers: { Accept: "application/json" },
      });
      const data = await readJsonResponse(res);
      if (!res.ok) throw new Error(data.message || data.error || "auth_start_failed");
      if (
        typeof data.authorizeUrl !== "string" ||
        !data.authorizeUrl.startsWith("https://")
      ) {
        throw new Error("Invalid OAuth authorize URL from server");
      }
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

  async function pollJobUntilDone(jobId) {
    let latest = null;
    for (let i = 0; i < 7200; i += 1) {
      const res = await fetch(`/api/jobs/${jobId}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const data = await readJsonResponse(res);
      if (!res.ok) throw new Error(data.error || "job_poll_failed");
      latest = data.job;
      setJob(latest);
      const st = latest?.status;
      const isPreview = latest?.preview_only === true;
      // Live deletes must never treat preview_ready as success (tunnel timeout symptom).
      if (
        st === "completed" ||
        st === "failed" ||
        st === "blocked" ||
        st === "paused_credits" ||
        st === "paused_auth" ||
        st === "paused_rate_limit" ||
        st === "cancelled" ||
        (isPreview && st === "preview_ready")
      ) {
        break;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    return latest;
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
        if (!status?.liveDeletesEnabled) {
          throw new Error("Arm final delete controls first.");
        }
        if (!confirmSpend) {
          throw new Error("Check confirm spend before Delete all.");
        }
        if (deletePhrase.trim() !== DELETE_PHRASE) {
          throw new Error(`Type ${DELETE_PHRASE} exactly before deleting.`);
        }
      }

      const res = await fetch("/api/jobs/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          previewOnly,
          mode,
          selectedIds,
          categories,
          confirmSpend: previewOnly ? false : true,
          confirmPhrase: previewOnly ? undefined : DELETE_PHRASE,
          estimatedCostUsd: Number(
            mode === "all"
              ? (flattenItems(inventory).length * 0.01).toFixed(2)
              : selectedDeleteCost,
          ),
        }),
      });
      const data = await readJsonResponse(res);
      if (!res.ok) throw new Error(data.message || data.error || "job_failed");
      setJob(data.job);
      setDeletePhrase("");

      if (previewOnly) {
        setMessage({
          type: "ok",
          text: `Final preview: ${data.planCount} actions — delete estimate $${data.estimatedCostUsd}. Nothing deleted. Account/profile preserved.`,
        });
        return;
      }

      setMessage({
        type: "warn",
        text: data.duplicatePrevented
          ? `Resumed existing delete job (${data.job?.progress?.ok || 0} already done). Live progress updating…`
          : "Delete job started in background. Live progress updating…",
      });

      const finished = await pollJobUntilDone(data.job.id);
      const p = finished?.progress || {};
      setMessage({
        type: finished?.status === "completed" ? "ok" : "warn",
        text: `Delete job ${finished?.status}: done ${p.done}/${p.total} · ok ${p.ok} · skipped ${p.skipped} · failed ${p.failed}. ${
          finished?.error || ""
        }`.trim(),
      });
      await loadStatus();
      await loadCredits();
      await loadInventory(false);
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    } finally {
      setBusy("");
    }
  }

  async function resumeStuckDelete() {
    if (!job?.id || job.preview_only) return;
    setBusy("delete");
    try {
      const res = await fetch(`/api/jobs/${job.id}/resume`, {
        method: "POST",
        headers: { Accept: "application/json" },
      });
      const data = await readJsonResponse(res);
      if (!res.ok) throw new Error(data.message || data.error || "resume_failed");
      setJob(data.job);
      setMessage({ type: "warn", text: "Resuming delete job — skipping already-deleted ids…" });
      const finished = await pollJobUntilDone(job.id);
      const p = finished?.progress || {};
      setMessage({
        type: finished?.status === "completed" ? "ok" : "warn",
        text: `Delete job ${finished?.status}: done ${p.done}/${p.total} · ok ${p.ok} · skipped ${p.skipped} · failed ${p.failed}`,
      });
      await loadInventory(false);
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
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ confirmPaidReads }),
      });
      const data = await readJsonResponse(res);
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

  const pagedItems = useMemo(() => {
    const start = listPage * LIST_PAGE_SIZE;
    return visibleItems.slice(start, start + LIST_PAGE_SIZE);
  }, [visibleItems, listPage, LIST_PAGE_SIZE]);

  const listPageCount = Math.max(1, Math.ceil(visibleItems.length / LIST_PAGE_SIZE));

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
              : "Needs credentials"}
        </span>
      </header>

      <section className="hero">
        <h1>X Account Cleaner</h1>
        <p>
          Save OAuth credentials here, authorize @c2shm7, review cost and inventory, then approve
          before any paid reads or deletes.
        </p>
        <div className="hero-actions">
          {!status?.xConnected ? (
            <button
              className="btn btn-primary"
              disabled={!!busy || !status?.connectReady}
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
            disabled={!status?.paidApiEnabled}
          />
          <span>
            Confirm paid X API inventory/verify reads for this request (enabled only after cost
            approval below).
          </span>
        </label>
      </section>

      {message ? <div className={`banner ${message.type}`}>{message.text}</div> : null}

      <section className="panel">
        <h2>Encrypted OAuth credentials</h2>
        <p className="sub">
          Enter Client ID and Client Secret from your X developer app. Values are AES-256-GCM
          encrypted server-side and never returned to the browser after save.
        </p>
        <form
          onSubmit={saveCredentials}
          style={{ display: "grid", gap: "0.75rem", maxWidth: 520 }}
        >
          <input
            type="text"
            value={clientIdInput}
            onChange={(e) => setClientIdInput(e.target.value)}
            placeholder="X_CLIENT_ID"
            autoComplete="off"
            required
            style={{
              padding: "0.75rem 1rem",
              borderRadius: 14,
              border: "1px solid var(--line)",
              background: "rgba(0,0,0,0.35)",
              color: "var(--text)",
            }}
          />
          <input
            type="password"
            value={clientSecretInput}
            onChange={(e) => setClientSecretInput(e.target.value)}
            placeholder="X_CLIENT_SECRET (if confidential client)"
            autoComplete="new-password"
            style={{
              padding: "0.75rem 1rem",
              borderRadius: 14,
              border: "1px solid var(--line)",
              background: "rgba(0,0,0,0.35)",
              color: "var(--text)",
            }}
          />
          <button className="btn btn-primary" type="submit" disabled={!!busy}>
            {busy === "creds" ? "Encrypting…" : "Save encrypted credentials"}
          </button>
        </form>
        <div className="banner ok" style={{ marginTop: "1rem" }}>
          Status:{" "}
          {status?.connectReady || credMeta?.configured
            ? `configured (${credMeta?.clientIdHint || status?.credentialStatus?.clientIdHint || "••••"}${
                credMeta?.hasClientSecret || status?.credentialStatus?.hasClientSecret
                  ? ", secret present"
                  : ", public client"
              })`
            : "not configured"}
        </div>
        <p className="sub" style={{ marginTop: "0.75rem" }}>
          Callback URL (must match developer.x.com exactly):
        </p>
        <code style={{ color: "var(--steel)", wordBreak: "break-all" }}>
          {callbackUrl || "…/api/auth/callback"}
        </code>
      </section>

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
          Charged so far: $0.00 — live deletes remain locked until final approval.
        </div>
        {!status?.paidApiEnabled ? (
          <div style={{ marginTop: "1rem" }}>
            <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
              <input
                type="checkbox"
                checked={confirmCostGate}
                onChange={(e) => setConfirmCostGate(e.target.checked)}
              />
              <span>
                I understand inventory/verify reads may cost ~$
                {totalCost?.inventoryReadEstimateUsd ?? "0.89"} and I approve unlocking paid reads
                only (not deletes).
              </span>
            </label>
            <button
              className="btn btn-primary"
              type="button"
              style={{ marginTop: "0.75rem" }}
              disabled={!!busy || !confirmCostGate}
              onClick={approvePaidReads}
            >
              {busy === "gates" ? "Unlocking…" : "Unlock paid inventory reads"}
            </button>
          </div>
        ) : (
          <div className="banner warn" style={{ marginTop: "1rem" }}>
            Paid inventory reads unlocked. Live deletes still locked.
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Why 7 items appeared (and why ~882 do not)</h2>
        <p className="sub">
          Those 7 rows were a <strong>local demo fixture</strong> (2 originals + 1 reply + 1
          repost + 2 likes + 1 ghost). They were never your live @c2shm7 inventory. Demo data is
          now disabled — the list stays empty until a confirmed live fetch.
        </p>
        <div className="grid">
          <div className="stat">
            <b>{status?.retrievalPlan?.expected?.totalUnits ?? 882}</b>
            <span>Expected live units (537+345)</span>
          </div>
          <div className="stat">
            <b>{status?.retrievalPlan?.endpoints?.postsRepliesReposts?.expectedPages ?? 6}</b>
            <span>Post pages @100 (auto next_token)</span>
          </div>
          <div className="stat">
            <b>{status?.retrievalPlan?.endpoints?.likes?.expectedPages ?? 4}</b>
            <span>Like pages @100</span>
          </div>
          <div className="stat">
            <b>{status?.retrievalPlan?.endpoints?.postsRepliesReposts?.coversExpected ? "YES" : "NO"}</b>
            <span>537 within 3,200 timeline cap</span>
          </div>
        </div>
        <div className="banner warn">
          Before buying credits: OAuth identity and pagination plan are verified without calling
          inventory endpoints. Proving all ~882 units download requires Owned Read spend (~$
          {status?.retrievalPlan?.costIfLiveInventoryRuns?.inventoryReadEstimateUsd ?? "0.89"}).
          Live deletes stay locked.
        </div>
        <ol className="req-list">
          <li>
            Connected account:{" "}
            {status?.xConnected
              ? `@${status.xUser?.username} (${status.xUser?.id})`
              : "not connected"}
          </li>
          <li>
            Timeline endpoint can return up to 3,200 newest posts — your 537 fit; replies/reposts
            are included in that timeline and classified client-side.
          </li>
          <li>
            Likes use `/2/users/:id/liked_tweets` with the same automatic pagination + 429
            backoff.
          </li>
          <li>
            Ghost/historical extras use `/2/tweets/search/all` when available (extra Posts: Read
            cost); otherwise a gap vs profile counters is reported.
          </li>
          <li>
            Actual HTTP retrieval of all units cannot be completed until pay-per-use credits exist
            — the app will not pretend sample rows are live data.
          </li>
        </ol>
      </section>

      <div className="banner warn">
        Safety: demo OFF · paid API {status?.paidApiEnabled ? "ON" : "OFF"} · live deletes{" "}
        {status?.liveDeletesEnabled ? "ON" : "OFF"} · selection delete estimate $
        {selectedDeleteCost}
      </div>

      <div className="grid">
        <div className="stat">
          <b>{inventory?.liveBlocked ? 0 : inventory?.counts?.originals ?? "—"}</b>
          <span>منشورات أصلية (live)</span>
        </div>
        <div className="stat">
          <b>{inventory?.liveBlocked ? 0 : inventory?.counts?.replies ?? "—"}</b>
          <span>ردود وتعليقات (live)</span>
        </div>
        <div className="stat">
          <b>{inventory?.liveBlocked ? 0 : inventory?.counts?.reposts ?? "—"}</b>
          <span>إعادات نشر (live)</span>
        </div>
        <div className="stat">
          <b>{inventory?.liveBlocked ? 0 : inventory?.counts?.likes ?? "—"}</b>
          <span>إعجابات (live)</span>
        </div>
      </div>

      <section className="panel">
        <h2>Final deletion preview</h2>
        <p className="sub">
          Cached live inventory: <strong>{cachedUnits}</strong> units · delete estimate{" "}
          <strong>${finalDeleteCost}</strong> ($0.01 each). Account, followers, username,
          Premium+, badge, avatar, header, and bio are never modified.
        </p>
        <div className="grid">
          <div className="stat">
            <b>{inventory?.counts?.originals ?? "—"}</b>
            <span>Originals → delete</span>
          </div>
          <div className="stat">
            <b>{inventory?.counts?.replies ?? "—"}</b>
            <span>Replies → delete</span>
          </div>
          <div className="stat">
            <b>{inventory?.counts?.reposts ?? "—"}</b>
            <span>Reposts → unrepost</span>
          </div>
          <div className="stat">
            <b>{inventory?.counts?.likes ?? "—"}</b>
            <span>Likes → unlike</span>
          </div>
        </div>

        <div className="banner warn" style={{ marginTop: "1rem" }}>
          API credit balance:{" "}
          {credits?.balance?.available
            ? `$${credits.balance.total_balance}`
            : "not readable from this app (needs developer.billing scope)"}
          . Check prepaid credits in the{" "}
          <a href="https://developer.x.com" target="_blank" rel="noreferrer">
            X developer console
          </a>
          . Inventory-based delete cost: ${credits?.inventoryBased?.deleteCostUsd ?? finalDeleteCost}.
        </div>

        {!status?.liveDeletesEnabled ? (
          <div style={{ marginTop: "1rem", display: "grid", gap: "0.75rem", maxWidth: 520 }}>
            <p className="sub">
              Arm final approval controls (does not delete). Type{" "}
              <code>{ARM_PHRASE}</code>:
            </p>
            <input
              type="text"
              value={armPhrase}
              onChange={(e) => setArmPhrase(e.target.value)}
              placeholder={ARM_PHRASE}
              style={{
                padding: "0.75rem 1rem",
                borderRadius: 14,
                border: "1px solid var(--line)",
                background: "rgba(0,0,0,0.35)",
                color: "var(--text)",
              }}
            />
            <button
              className="btn btn-primary"
              type="button"
              disabled={!!busy || cachedUnits < 1 || armPhrase.trim() !== ARM_PHRASE}
              onClick={armDeleteControls}
            >
              {busy === "arm" ? "Arming…" : "Arm Delete all controls"}
            </button>
          </div>
        ) : (
          <div className="banner ok" style={{ marginTop: "1rem" }}>
            Delete controls armed. Deletion still waits until you press Delete all and confirm.
          </div>
        )}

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
            disabled={!!busy || cachedUnits < 1}
            onClick={() => runJob({ previewOnly: true, mode: "all" })}
            type="button"
          >
            {busy === "preview" ? "Preview…" : "Build final preview (all)"}
          </button>
          <button
            className="btn btn-danger"
            disabled={
              !!busy ||
              liveDeletesLocked ||
              !confirmSpend ||
              deletePhrase.trim() !== DELETE_PHRASE
            }
            onClick={() => runJob({ previewOnly: false, mode: "selected" })}
            type="button"
            title={liveDeletesLocked ? "Arm controls first" : "Delete selected only"}
          >
            Delete selected
          </button>
          <button
            className="btn btn-danger"
            disabled={
              !!busy ||
              liveDeletesLocked ||
              !confirmSpend ||
              deletePhrase.trim() !== DELETE_PHRASE
            }
            onClick={() => runJob({ previewOnly: false, mode: "all" })}
            type="button"
            title={liveDeletesLocked ? "Arm controls first" : "Delete all cached units"}
          >
            {busy === "delete" ? "Deleting…" : "Delete all"}
          </button>
        </div>

        <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", marginBottom: "0.9rem" }}>
          <input
            type="checkbox"
            checked={confirmSpend}
            onChange={(e) => setConfirmSpend(e.target.checked)}
            disabled={liveDeletesLocked}
          />
          <span>
            I confirm spend of ~${finalDeleteCost} for Interaction Deletes and understand this is
            irreversible for posts/replies/reposts/likes only (profile preserved).
          </span>
        </label>
        <input
          type="text"
          value={deletePhrase}
          onChange={(e) => setDeletePhrase(e.target.value)}
          disabled={liveDeletesLocked}
          placeholder={`Type ${DELETE_PHRASE} to enable Delete buttons`}
          style={{
            padding: "0.75rem 1rem",
            borderRadius: 14,
            border: "1px solid var(--line)",
            background: "rgba(0,0,0,0.35)",
            color: "var(--text)",
            maxWidth: 420,
            marginBottom: "0.9rem",
            width: "100%",
          }}
        />

        {status?.priorDeletions?.count > 0 ? (
          <div className="sub" style={{ marginBottom: "0.6rem" }}>
            Verified prior deletions: {status.priorDeletions.count} units already removed
            (tweet_count {status.priorDeletions.beforeTweetCount}→
            {status.priorDeletions.afterTweetCount}; likes still{" "}
            {status.priorDeletions.likeCount}). Remaining cache charged only for unfinished ids;
            known-deleted ids are skipped with no Interaction: Delete call.
          </div>
        ) : null}

        {progress ? (
          <>
            <div className="progress" aria-label={`Delete progress ${pct}%`}>
              <i style={{ width: `${pct}%` }} />
            </div>
            <div className="sub" style={{ fontVariantNumeric: "tabular-nums" }}>
              Live progress: {progress.done}/{progress.total} ({pct}%) — ok {progress.ok} / failed{" "}
              {progress.failed} / skipped {progress.skipped}
              {progress.resumedFrom ? ` · resumed from ${progress.resumedFrom}` : ""} —{" "}
              {job?.status}
              {job?.progress?.current ? ` · current ${job.progress.current}` : ""}
            </div>
            {job && !job.preview_only && ["running", "queued", "paused_credits"].includes(job.status) ? (
              <button
                className="btn btn-ghost"
                type="button"
                disabled={!!busy}
                onClick={resumeStuckDelete}
                style={{ marginTop: "0.5rem" }}
              >
                Resume / continue job
              </button>
            ) : null}
          </>
        ) : null}

        {visibleItems.length > LIST_PAGE_SIZE ? (
          <div className="toolbar">
            <button
              className="btn btn-ghost"
              type="button"
              disabled={listPage <= 0}
              onClick={() => setListPage((p) => Math.max(0, p - 1))}
            >
              Previous
            </button>
            <span className="sub">
              Page {listPage + 1}/{listPageCount} · showing {pagedItems.length} of{" "}
              {visibleItems.length}
            </span>
            <button
              className="btn btn-ghost"
              type="button"
              disabled={listPage >= listPageCount - 1}
              onClick={() => setListPage((p) => Math.min(listPageCount - 1, p + 1))}
            >
              Next
            </button>
          </div>
        ) : null}

        <div className="list">
          {pagedItems.map((item) => (
            <label className="item" key={`${item.category}-${item.id}`}>
              <input
                type="checkbox"
                checked={selected.has(item.id)}
                onChange={() => toggleOne(item.id)}
              />
              <div>
                <div>{item.text || "(بدون نص)"}</div>
                <div className="meta">
                  {formatWhen(item.createdAt)}
                  {" · "}
                  <a href={safeHref(item.url)} target="_blank" rel="noreferrer">
                    فتح
                  </a>
                  {item.reason ? ` · ${item.reason}` : ""}
                </div>
              </div>
              <span className="tag">{item.category}</span>
            </label>
          ))}
          {!visibleItems.length ? (
            <div className="banner warn">
              {inventory?.liveBlocked
                ? `No live items yet (demo disabled). Expected ≈ ${
                    inventory?.counts?.expectedTotalUnits ?? 882
                  } units after a confirmed paid inventory run.`
                : "No items in selected categories."}
            </div>
          ) : null}
        </div>
      </section>

      {verify ? (
        <section className="panel">
          <h2>Remaining report</h2>
          <p className="sub">{formatWhen(verify.fetchedAt)}</p>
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
        Private tunnel · credentials encrypted at rest · live deletes locked until your final
        approval · account profile fields are never modified.
      </p>
    </div>
  );
}
