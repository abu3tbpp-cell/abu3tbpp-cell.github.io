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

export function hasXCredentials() {
  return Boolean(process.env.X_CLIENT_ID?.trim());
}

/**
 * Master kill switch. Until set to "true", the app never calls api.x.com
 * (no inventory reads, no deletes) even if OAuth secrets exist.
 */
export function isPaidApiEnabled() {
  return String(process.env.PAID_X_API_ENABLED || "").toLowerCase() === "true";
}

/**
 * Second gate for irreversible deletes. Requires PAID_X_API_ENABLED too.
 */
export function isLiveDeleteEnabled() {
  return (
    isPaidApiEnabled() &&
    String(process.env.LIVE_DELETES_ENABLED || "").toLowerCase() === "true"
  );
}

export function getClientId() {
  return process.env.X_CLIENT_ID?.trim() || "";
}

export function getClientSecret() {
  return process.env.X_CLIENT_SECRET?.trim() || "";
}

/**
 * Public base URL for OAuth redirect_uri exact match.
 * Prefer APP_BASE_URL, then browser Origin (present on app-initiated fetches).
 * For OAuth callbacks from X, prefer the redirect_uri stored with the state.
 */
export function resolveBaseUrl(request) {
  const configured = process.env.APP_BASE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");

  const origin = request.headers.get("origin");
  if (origin) return origin.replace(/\/$/, "");

  const url = new URL(request.url);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
    return `${url.protocol}//${url.host}`;
  }

  // Published hosts: request.url may be the provider address, not the public app URL.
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

export function authCapability() {
  const ready = hasXCredentials();
  const paidEnabled = isPaidApiEnabled();
  const liveDeletes = isLiveDeleteEnabled();
  return {
    ready,
    mode: ready && paidEnabled ? "live_reads_allowed" : "demo",
    paidApiEnabled: paidEnabled,
    liveDeletesEnabled: liveDeletes,
    targetUsername: TARGET_USERNAME,
    targetUserId: TARGET_USER_ID,
    requiredSecrets: [
      "X_CLIENT_ID",
      "X_CLIENT_SECRET",
      "APP_BASE_URL",
      "PAID_X_API_ENABLED",
      "LIVE_DELETES_ENABLED",
    ],
    scopes: OAUTH_SCOPES.split(" "),
    iosSessionSupported: false,
    oauthWithExistingBrowserSession: {
      possible: true,
      condition:
        "Only if the same browser cookie jar already has an active x.com session as @c2shm7 (e.g. Safari already logged in). Native X iOS app cookies alone are not an API auth method.",
      failsWhen:
        "Authorize page forces a fresh login and that login requires the inaccessible verification email.",
    },
    iosSessionReason:
      "جلسات تطبيق iOS الأصلية لا تُحوَّل إلى رموز X API. OAuth عبر متصفح يشارك كوكيز x.com قد يعمل إن كانت الجلسة موجودة مسبقاً بدون طلب بريد التحقق.",
    blockers: [
      !ready
        ? "أضف X_CLIENT_ID (وX_CLIENT_SECRET إن لزم) من developer.x.com"
        : null,
      "اضبط APP_BASE_URL ليطابق Callback: {APP_BASE_URL}/api/auth/callback",
      !paidEnabled
        ? "PAID_X_API_ENABLED غير مفعّل — لن تُستدعَى api.x.com ولن تُحصَّل أي تكلفة"
        : null,
      !liveDeletes
        ? "LIVE_DELETES_ENABLED غير مفعّل — الحذف الحقيقي مقفل حتى موافقتك النهائية"
        : null,
      "أرصدة pay-per-use تُشترى فقط بعد موافقتك الصريحة على التكلفة",
      "أكمل OAuth من متصفح يملك جلسة @c2shm7 صالحة على x.com",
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
