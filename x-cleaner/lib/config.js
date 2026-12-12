import {
  getCredentialStatus,
  getSettings,
  loadOAuthCredentials,
} from "./secrets-store.js";

export const TARGET_USERNAME = "c2shm7";
export const TARGET_USER_ID = "1435771951646220295";

export const OAUTH_SCOPES = [
  "tweet.read",
  "tweet.write",
  "users.read",
  "like.read",
  "like.write",
  "offline.access",
].join(" ");

/**
 * Official pay-per-use rates from docs.x.com (subject to change; console is authoritative).
 * Owned Reads apply when the developer app owner inventories their own account.
 */
export const COST = {
  interactionDelete: 0.01,
  postRead: 0.005,
  ownedRead: 0.001,
  userRead: 0.01,
  likeRead: 0.001,
};

export async function hasXCredentials() {
  const status = await getCredentialStatus();
  if (status.configured) return true;
  const creds = await loadOAuthCredentials();
  return Boolean(creds?.clientId);
}

/**
 * Master kill switch for live api.x.com inventory/verify.
 * Env PAID_X_API_ENABLED=true OR owner-approved flag in encrypted settings.
 * Does not unlock irreversible deletes.
 */
export async function isPaidApiEnabled() {
  if (String(process.env.PAID_X_API_ENABLED || "").toLowerCase() === "true") {
    return true;
  }
  const settings = await getSettings();
  return settings.paidApiApproved === true;
}

/**
 * Second gate for irreversible deletes. Requires paid API AND either
 * LIVE_DELETES_ENABLED=true or owner-armed final approval in settings.
 * Execution still requires confirmSpend + an explicit Delete click in the UI.
 */
export async function isLiveDeleteEnabled() {
  const paid = await isPaidApiEnabled();
  if (!paid) return false;
  if (String(process.env.LIVE_DELETES_ENABLED || "").toLowerCase() === "true") {
    return true;
  }
  const settings = await getSettings();
  return settings.liveDeletesArmed === true;
}

export async function getClientId() {
  const creds = await loadOAuthCredentials();
  return creds?.clientId || "";
}

export async function getClientSecret() {
  const creds = await loadOAuthCredentials();
  return creds?.clientSecret || "";
}

/**
 * Public base URL for OAuth redirect_uri exact match.
 * Prefer env APP_BASE_URL, then encrypted settings, then request Origin.
 */
export async function resolveBaseUrl(request) {
  const configured = process.env.APP_BASE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");

  const settings = await getSettings();
  if (settings.appBaseUrl) return String(settings.appBaseUrl).replace(/\/$/, "");

  const origin = request.headers.get("origin");
  if (origin) return origin.replace(/\/$/, "");

  const url = new URL(request.url);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
    return `${url.protocol}//${url.host}`;
  }

  if ((process.env.CURSOR_APP_ID?.trim() || "") !== "") {
    throw new Error(
      "APP_BASE_URL must be set (or Origin present) so OAuth redirect_uri matches exactly",
    );
  }

  return `${url.protocol}//${url.host}`;
}

export function estimateCleanupCostUsd({
  posts = 0,
  likes = 0,
  includeArchiveSearch = false,
  archiveHits = 0,
} = {}) {
  const ownedReads = posts + likes;
  const userReads = 1;
  const archiveReads = includeArchiveSearch ? archiveHits : 0;
  const deletes = posts + likes;

  const readCost =
    ownedReads * COST.ownedRead +
    userReads * COST.userRead +
    archiveReads * COST.postRead;
  const deleteCost = deletes * COST.interactionDelete;

  return {
    currency: "USD",
    ownedReadUnit: COST.ownedRead,
    postReadUnit: COST.postRead,
    userReadUnit: COST.userRead,
    deleteUnit: COST.interactionDelete,
    inventoryReadEstimateUsd: Number(readCost.toFixed(4)),
    deleteEstimateUsd: Number(deleteCost.toFixed(2)),
    totalEstimateUsd: Number((readCost + deleteCost).toFixed(2)),
    notes: [
      "Owned Reads ($0.001) apply to your own tweets/liked_tweets when you own the developer app.",
      "Interaction: Delete is $0.010 per request (delete post / unlike / unrepost).",
      "Full-archive search is not Owned Read; billed as Posts: Read ($0.005) when available.",
      "24h UTC deduplication may reduce repeat read charges (soft guarantee).",
    ],
  };
}

export async function authCapability() {
  const ready = await hasXCredentials();
  const paidEnabled = await isPaidApiEnabled();
  const liveDeletes = await isLiveDeleteEnabled();
  const credStatus = await getCredentialStatus();
  const settings = await getSettings();
  return {
    ready,
    mode: ready && paidEnabled ? "live_reads_allowed" : "demo",
    paidApiEnabled: paidEnabled,
    liveDeletesEnabled: liveDeletes,
    credentialsSource: credStatus.source,
    appBaseUrl: settings.appBaseUrl || process.env.APP_BASE_URL?.trim() || null,
    targetUsername: TARGET_USERNAME,
    targetUserId: TARGET_USER_ID,
    scopes: OAUTH_SCOPES.split(" "),
    iosSessionSupported: false,
    oauthWithExistingBrowserSession: {
      possible: true,
      condition:
        "Only if the same browser cookie jar already has an active x.com session as @c2shm7.",
      failsWhen:
        "Authorize page forces a fresh login and that login requires verification email.",
    },
    blockers: [
      !ready
        ? "أدخل X_CLIENT_ID (وX_CLIENT_SECRET إن لزم) من واجهة الإعدادات داخل التطبيق"
        : null,
      "اضبط Callback في developer.x.com على: {APP_BASE_URL}/api/auth/callback",
      !paidEnabled
        ? "القراءات المدفوعة مقفلة حتى توافق صراحةً على التكلفة من لوحة التحكم"
        : null,
      !liveDeletes
        ? "الحذف الحقيقي مقفل حتى موافقتك النهائية"
        : null,
    ].filter(Boolean),
    endpoints: {
      deletePost: "DELETE /2/tweets/:id",
      unlike: "DELETE /2/users/:id/likes/:tweet_id",
      unrepost: "DELETE /2/users/:id/retweets/:source_tweet_id",
      userTweets: "GET /2/users/:id/tweets",
      likedTweets: "GET /2/users/:id/liked_tweets",
      me: "GET /2/users/me",
      searchAll: "GET /2/tweets/search/all",
    },
    costs: COST,
  };
}
