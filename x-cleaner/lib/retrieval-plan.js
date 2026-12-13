import { COST, TARGET_USER_ID, TARGET_USERNAME, estimateCleanupCostUsd } from "./config.js";

/** Known public counters for @c2shm7 (pre-live). */
export const EXPECTED_METRICS = {
  tweetCount: 537,
  likeCount: 345,
};

/**
 * Official user-timeline ceiling for GET /2/users/:id/tweets.
 * @see X API user posts docs — most recent 3,200 posts via pagination.
 */
export const USER_TIMELINE_CAP = 3200;
export const PAGE_SIZE = 100;

export function pagesNeeded(count, pageSize = PAGE_SIZE) {
  if (!count || count <= 0) return 0;
  return Math.ceil(count / pageSize);
}

/**
 * Static capability report — no api.x.com calls, no charges.
 * Explains coverage before credits are purchased.
 */
export function buildRetrievalPlan({
  tweetCount = EXPECTED_METRICS.tweetCount,
  likeCount = EXPECTED_METRICS.likeCount,
  xConnected = false,
  paidApiEnabled = false,
  liveDeletesEnabled = false,
} = {}) {
  const postPages = pagesNeeded(tweetCount);
  const likePages = pagesNeeded(likeCount);
  // Cover timeline cap + buffer for rate-limit retries / growth.
  const maxPostPages = Math.max(postPages + 2, pagesNeeded(USER_TIMELINE_CAP));
  const maxLikePages = Math.max(likePages + 2, 40);
  const maxArchivePages = 50;

  const withinTimelineCap = tweetCount <= USER_TIMELINE_CAP;
  const cost = estimateCleanupCostUsd({
    posts: tweetCount,
    likes: likeCount,
  });

  return {
    sampleData: false,
    chargedYet: false,
    liveDeletesEnabled,
    target: {
      username: TARGET_USERNAME,
      userId: TARGET_USER_ID,
    },
    expected: {
      postsRepliesReposts: tweetCount,
      likes: likeCount,
      totalUnits: tweetCount + likeCount,
    },
    whySevenItemsWereShown: {
      cause: "demo_sample_data",
      detail:
        "The UI previously loaded a free local sample (2 originals + 1 reply + 1 repost + 2 likes + 1 ghost = 7). That is not your live account. Demo inventory is now disabled.",
      liveFetchRequires: [
        "OAuth session for @c2shm7",
        "Paid inventory reads unlocked",
        "confirmPaidReads=true on the inventory request",
        "X API pay-per-use credits for Owned Reads (~$0.001 each) + User Read (~$0.01)",
      ],
    },
    endpoints: {
      postsRepliesReposts: {
        method: "GET",
        path: "/2/users/:id/tweets",
        pageSize: PAGE_SIZE,
        expectedPages: postPages,
        configuredMaxPages: maxPostPages,
        officialCap: USER_TIMELINE_CAP,
        coversExpected: withinTimelineCap,
        note: withinTimelineCap
          ? `${tweetCount} reported posts are within the 3,200 user-timeline cap — automatic next_token pagination can retrieve the full timeline set.`
          : `${tweetCount} exceeds the 3,200 user-timeline cap; items older than the newest 3,200 need full-archive search.`,
      },
      likes: {
        method: "GET",
        path: "/2/users/:id/liked_tweets",
        pageSize: PAGE_SIZE,
        expectedPages: likePages,
        configuredMaxPages: maxLikePages,
        note: "Paginated with next_token until exhausted (rate-limit aware retries).",
      },
      ghostsArchive: {
        method: "GET",
        path: "/2/tweets/search/all",
        fallback: "/2/tweets/search/recent",
        configuredMaxPages: maxArchivePages,
        billing: "Posts: Read ($0.005/resource) — not Owned Read",
        note: "Used only to find historical posts missing from the timeline pages. May return 403 if full-archive access is unavailable; then recent search + profile counter gap is reported.",
      },
    },
    pagination: {
      automatic: true,
      tokenField: "meta.next_token",
      rateLimitHandling: "429 retry until x-rate-limit-reset; pause when remaining ≤ 2",
      maxPostPages,
      maxLikePages,
      maxArchivePages,
    },
    costIfLiveInventoryRuns: {
      inventoryReadEstimateUsd: cost.inventoryReadEstimateUsd,
      deleteEstimateUsd: cost.deleteEstimateUsd,
      totalIfDeletesApprovedLaterUsd: cost.totalEstimateUsd,
      currency: "USD",
      deletesStillLocked: !liveDeletesEnabled,
    },
    canVerifyWithoutCredits: {
      oauthIdentity: xConnected,
      codePaginationReady: true,
      timelineCapCovers537: withinTimelineCap,
      actualHttpRetrievalOf882: false,
      reason:
        "Calling /2/users/:id/tweets or liked_tweets consumes pay-per-use credits. Completeness of the live 882 units can only be proven after credits exist and a live inventory run succeeds.",
    },
    gates: {
      xConnected,
      paidApiEnabled,
      liveDeletesEnabled,
      readyForLiveInventory:
        xConnected && paidApiEnabled && !liveDeletesEnabled
          ? "Connect + paid reads OK; run inventory with confirmPaidReads. Deletes stay locked."
          : !xConnected
            ? "Connect @c2shm7 first."
            : !paidApiEnabled
              ? "Unlock paid inventory reads after reviewing cost."
              : "Live deletes unexpectedly enabled — refuse until reviewed.",
    },
    units: {
      ownedRead: COST.ownedRead,
      userRead: COST.userRead,
      interactionDelete: COST.interactionDelete,
      postRead: COST.postRead,
    },
  };
}
