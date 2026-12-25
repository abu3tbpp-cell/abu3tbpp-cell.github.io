import { COST } from "./config.js";

export class XApiError extends Error {
  constructor(message, { status, rateLimit, body } = {}) {
    super(message);
    this.name = "XApiError";
    this.status = status || 0;
    this.rateLimit = rateLimit || null;
    this.body = body || null;
  }
}

function parseRateLimit(res) {
  const remaining = res.headers.get("x-rate-limit-remaining");
  const reset = res.headers.get("x-rate-limit-reset");
  const limit = res.headers.get("x-rate-limit-limit");
  if (remaining == null && reset == null) return null;
  return {
    remaining: remaining != null ? Number(remaining) : null,
    resetAt: reset != null ? Number(reset) * 1000 : null,
    limit: limit != null ? Number(limit) : null,
  };
}

async function sleep(ms) {
  await new Promise((r) => setTimeout(r, ms));
}

export async function xFetch(
  accessToken,
  path,
  { method = "GET", body, query, timeoutMs = 30_000 } = {},
) {
  if (typeof path !== "string" || !path.startsWith("/2/")) {
    throw new XApiError("Only relative /2/* X API paths are allowed", { status: 400 });
  }
  const url = new URL(`https://api.x.com${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === "") continue;
      if (Array.isArray(v)) url.searchParams.set(k, v.join(","));
      else url.searchParams.set(k, String(v));
    }
  }

  let attempt = 0;
  while (true) {
    attempt += 1;
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (attempt <= 3) {
        await sleep(1_000 * attempt);
        continue;
      }
      throw new XApiError(err.message || "x_api_timeout", {
        status: 408,
        body: { name: err.name },
      });
    }

    const rateLimit = parseRateLimit(res);
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }

    if (res.status === 429 && attempt <= 6) {
      const resetMs = rateLimit?.resetAt
        ? Math.max(1_000, rateLimit.resetAt - Date.now() + 500)
        : Math.min(60_000, 2_000 * attempt);
      // Never sleep more than 2 minutes on a single 429.
      await sleep(Math.min(resetMs, 120_000));
      continue;
    }

    if (res.status >= 500 && attempt <= 3) {
      await sleep(1_000 * attempt);
      continue;
    }

    if (!res.ok) {
      const message =
        json?.detail ||
        json?.title ||
        json?.error_description ||
        json?.error ||
        `X API ${res.status}`;
      throw new XApiError(message, { status: res.status, rateLimit, body: json });
    }

    return { data: json, rateLimit, status: res.status };
  }
}

export async function paginate(accessToken, path, query, { mapItem, maxPages = 200, onPage } = {}) {
  const items = [];
  let paginationToken;
  let pages = 0;
  let readUnits = 0;

  while (pages < maxPages) {
    pages += 1;
    const { data, rateLimit } = await xFetch(accessToken, path, {
      query: { ...query, pagination_token: paginationToken },
    });
    const batch = Array.isArray(data?.data) ? data.data : [];
    readUnits += batch.length;
    for (const raw of batch) {
      items.push(mapItem ? mapItem(raw) : raw);
    }
    if (onPage) {
      await onPage({
        page: pages,
        batchSize: batch.length,
        total: items.length,
        rateLimit,
        meta: data?.meta || null,
      });
    }
    paginationToken = data?.meta?.next_token;
    if (!paginationToken) break;

    if (rateLimit?.remaining != null && rateLimit.remaining <= 2 && rateLimit.resetAt) {
      const wait = Math.max(0, rateLimit.resetAt - Date.now() + 250);
      if (wait > 0) await sleep(wait);
    }
  }

  return {
    items,
    pages,
    readUnits,
    estimatedReadCostUsd: Number((readUnits * COST.postRead).toFixed(4)),
    estimatedOwnedReadCostUsd: Number((readUnits * COST.ownedRead).toFixed(4)),
  };
}

export function classifyTweet(tweet) {
  const refs = tweet.referenced_tweets || [];
  const isRepost = refs.some((r) => r.type === "retweeted");
  const isReply = refs.some((r) => r.type === "replied_to") || Boolean(tweet.in_reply_to_user_id);
  const isQuote = refs.some((r) => r.type === "quoted");

  let category = "original";
  if (isRepost) category = "repost";
  else if (isReply) category = "reply";
  else if (isQuote) category = "quote";

  return {
    id: tweet.id,
    text: tweet.text || "",
    createdAt: tweet.created_at || null,
    lang: tweet.lang || null,
    url: `https://x.com/i/status/${tweet.id}`,
    category,
    metrics: tweet.public_metrics || null,
    referencedTweets: refs,
    sourceTweetId: isRepost
      ? refs.find((r) => r.type === "retweeted")?.id || null
      : null,
  };
}
