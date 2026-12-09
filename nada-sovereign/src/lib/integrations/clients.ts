import { secretPresent } from "../security/secret-presence";
import { OWNER } from "../owner";

export type IntegrationResult<T> =
  | { ok: true; source: "live"; data: T }
  | { ok: false; source: "unavailable"; reason: string; requirements: string[] };

export async function fetchWebsiteStatus(): Promise<
  IntegrationResult<{ url: string; ok: boolean; status?: number; finalUrl?: string }>
> {
  try {
    const res = await fetch(OWNER.website, {
      method: "GET",
      redirect: "follow",
      headers: { "user-agent": "NADA-SOVEREIGN/1000 (+private-monitor)" },
      signal: AbortSignal.timeout(10000),
    });
    return {
      ok: true,
      source: "live",
      data: {
        url: OWNER.website,
        ok: res.ok,
        status: res.status,
        finalUrl: res.url,
      },
    };
  } catch (error) {
    return {
      ok: false,
      source: "unavailable",
      reason: error instanceof Error ? error.message : "fetch_failed",
      requirements: ["خروج شبكة إلى bl3os.com"],
    };
  }
}

export async function fetchGithubRepoSummary(): Promise<
  IntegrationResult<{ fullName: string; defaultBranch: string; private: boolean; htmlUrl: string }>
> {
  if (!secretPresent("GITHUB_TOKEN")) {
    return {
      ok: false,
      source: "unavailable",
      reason: "missing_secret",
      requirements: ["GITHUB_TOKEN"],
    };
  }
  const token = process.env.GITHUB_TOKEN!.trim();
  const res = await fetch("https://api.github.com/repos/abu3tbpp-cell/abu3tbpp-cell.github.io", {
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "NADA-SOVEREIGN",
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    return {
      ok: false,
      source: "unavailable",
      reason: `github_http_${res.status}`,
      requirements: ["GITHUB_TOKEN بصلاحية قراءة المستودع"],
    };
  }
  const data = (await res.json()) as {
    full_name: string;
    default_branch: string;
    private: boolean;
    html_url: string;
  };
  return {
    ok: true,
    source: "live",
    data: {
      fullName: data.full_name,
      defaultBranch: data.default_branch,
      private: data.private,
      htmlUrl: data.html_url,
    },
  };
}

export async function fetchXProfile(): Promise<
  IntegrationResult<{
    username: string;
    name: string;
    followers: number;
    following: number;
    tweets: number;
  }>
> {
  if (!secretPresent("X_BEARER_TOKEN")) {
    return {
      ok: false,
      source: "unavailable",
      reason: "missing_secret",
      requirements: [
        "X_BEARER_TOKEN",
        "بدون الرمز تُعرض بيانات عامة مخزّنة يدوياً من آخر فحص مصرح فقط إن وُجدت.",
      ],
    };
  }
  const token = process.env.X_BEARER_TOKEN!.trim();
  const res = await fetch(
    `https://api.x.com/2/users/by/username/${OWNER.social.x}?user.fields=public_metrics,description,verified`,
    {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!res.ok) {
    return {
      ok: false,
      source: "unavailable",
      reason: `x_http_${res.status}`,
      requirements: ["X_BEARER_TOKEN صالح"],
    };
  }
  const json = (await res.json()) as {
    data?: {
      username: string;
      name: string;
      public_metrics?: {
        followers_count: number;
        following_count: number;
        tweet_count: number;
      };
    };
  };
  if (!json.data) {
    return {
      ok: false,
      source: "unavailable",
      reason: "x_empty",
      requirements: ["حساب موجود وصلاحية قراءة"],
    };
  }
  return {
    ok: true,
    source: "live",
    data: {
      username: json.data.username,
      name: json.data.name,
      followers: json.data.public_metrics?.followers_count ?? 0,
      following: json.data.public_metrics?.following_count ?? 0,
      tweets: json.data.public_metrics?.tweet_count ?? 0,
    },
  };
}

/** Public profile snapshot captured during authorized agent build — labeled as cached public metrics. */
export const CACHED_X_PUBLIC = {
  username: "c2shm7",
  name: "محمد ناهض صالح الروقي",
  followers: 33,
  following: 56,
  tweets: 868,
  capturedAt: "2026-03-09T12:51:00Z",
  label: "cached_public_metrics",
} as const;
