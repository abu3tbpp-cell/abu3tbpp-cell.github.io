import {
  TARGET_USER_ID,
  TARGET_USERNAME,
  estimateCleanupCostUsd,
} from "./config.js";
import { EXPECTED_METRICS } from "./retrieval-plan.js";

/**
 * Empty live-ready inventory. Demo fixtures are disabled by default so the UI
 * never presents 7 sample rows as if they were the account.
 */
export function buildBlockedInventory({
  reason = "live_inventory_not_run",
  detail = "",
  expected = EXPECTED_METRICS,
} = {}) {
  return {
    sampleData: false,
    demoDisabled: true,
    liveBlocked: true,
    blockedReason: reason,
    fetchedAt: new Date().toISOString(),
    profile: {
      id: TARGET_USER_ID,
      username: TARGET_USERNAME,
      name: "",
      description: "",
      publicMetrics: {
        tweet_count: expected.tweetCount,
        like_count: expected.likeCount,
      },
      preserved: {
        account: true,
        followers: true,
        username: true,
        premium: true,
        verificationBadge: true,
        profilePicture: true,
        header: true,
        bio: true,
        deactivation: false,
      },
    },
    counts: {
      originals: 0,
      replies: 0,
      reposts: 0,
      likes: 0,
      ghostCandidates: 0,
      profileTweetCountReported: expected.tweetCount,
      timelineFetched: 0,
      expectedTweetCount: expected.tweetCount,
      expectedLikeCount: expected.likeCount,
      expectedTotalUnits: expected.tweetCount + expected.likeCount,
    },
    items: {
      originals: [],
      replies: [],
      reposts: [],
      likes: [],
      ghostCandidates: [],
    },
    costEstimate: {
      ...estimateCleanupCostUsd({
        posts: expected.tweetCount,
        likes: expected.likeCount,
      }),
      deletes: expected.tweetCount + expected.likeCount,
      note: "Estimate from profile counters — no live inventory charged yet.",
    },
    notes: [
      detail ||
        "Demo sample data is disabled. Live inventory runs only after paid-read confirmation and uses automatic pagination against X API v2.",
      `Expected ≈ ${expected.tweetCount} posts/replies/reposts + ${expected.likeCount} likes = ${expected.tweetCount + expected.likeCount} units.`,
      "Previously shown 7 rows were a local sample fixture, not @c2shm7 live content.",
    ],
  };
}

/** @deprecated Kept only for explicit ?demo=1 local UI tests — never default. */
export function buildDemoInventory() {
  return buildBlockedInventory({
    reason: "demo_disabled",
    detail: "Demo fixtures are disabled. Use live inventory with confirmPaidReads.",
  });
}
