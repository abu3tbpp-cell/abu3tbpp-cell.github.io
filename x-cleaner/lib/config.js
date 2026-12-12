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

/** Official pay-per-use rates (USD). Deletion never runs without explicit spend confirmation. */
export const COST = {
  interactionDelete: 0.01,
  postRead: 0.005,
};

export function hasXCredentials() {
  return Boolean(process.env.X_CLIENT_ID?.trim());
}

export function getClientId() {
  return process.env.X_CLIENT_ID?.trim() || "";
}

export function getClientSecret() {
  return process.env.X_CLIENT_SECRET?.trim() || "";
}

/**
 * Public base URL for OAuth redirect_uri exact match.
 * Prefer APP_BASE_URL; fall back to Origin (published host Host is not the public URL).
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

  return `${url.protocol}//${url.host}`;
}

export function authCapability() {
  const ready = hasXCredentials();
  return {
    ready,
    mode: ready ? "live" : "demo",
    targetUsername: TARGET_USERNAME,
    targetUserId: TARGET_USER_ID,
    requiredSecrets: ["X_CLIENT_ID", "X_CLIENT_SECRET", "APP_BASE_URL"],
    scopes: OAUTH_SCOPES.split(" "),
    iosSessionSupported: false,
    iosSessionReason:
      "جلسات تطبيق iOS وملفات تعريف الارتباط للمتصفح ليست طريقة مصادقة مدعومة لواجهة X API. المسار الرسمي الوحيد هو OAuth 2.0 Authorization Code مع PKCE عبر تطبيق في Developer Console.",
    blockers: ready
      ? []
      : [
          "أضف X_CLIENT_ID (وX_CLIENT_SECRET إن كان التطبيق Confidential) من https://developer.x.com",
          "فعّل OAuth 2.0 في إعدادات التطبيق وحدّد Callback URL يطابق APP_BASE_URL/api/auth/callback",
          "اشترِ أرصدة pay-per-use في Developer Console قبل أي حذف فعلي (بعد موافقتك الصريحة على التكلفة)",
          "أكمل موافقة OAuth وأنت مسجّل الدخول كـ @c2shm7 على جهاز يملك جلسة صالحة (غالباً Safari على iOS إن كان المتصفح الآخر يطلب بريداً غير متاح)",
        ],
    endpoints: {
      deletePost: "DELETE /2/tweets/:id",
      unlike: "DELETE /2/users/:id/likes/:tweet_id",
      unrepost: "DELETE /2/users/:id/retweets/:source_tweet_id",
      userTweets: "GET /2/users/:id/tweets",
      likedTweets: "GET /2/users/:id/liked_tweets",
      me: "GET /2/users/me",
      searchAll: "GET /2/tweets/search/all",
    },
  };
}
