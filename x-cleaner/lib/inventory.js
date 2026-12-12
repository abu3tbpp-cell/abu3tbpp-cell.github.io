import { COST, TARGET_USERNAME, estimateCleanupCostUsd } from "./config.js";
import { buildBlockedInventory } from "./demo-data.js";
import { buildRetrievalPlan } from "./retrieval-plan.js";
import { classifyTweet, paginate, xFetch } from "./x-api.js";

function emptyBuckets() {
  return { originals: [], replies: [], reposts: [], likes: [], ghostCandidates: [] };
}

function defaultPageCaps() {
  const plan = buildRetrievalPlan();
  return {
    maxPostPages: plan.pagination.maxPostPages,
    maxLikePages: plan.pagination.maxLikePages,
    maxArchivePages: plan.pagination.maxArchivePages,
  };
}

export async function fetchInventory(
  accessToken,
  {
    onProgress,
    maxPostPages,
    maxLikePages,
    maxArchivePages,
    blockReason,
    blockDetail,
  } = {},
) {
  const caps = defaultPageCaps();
  maxPostPages ??= caps.maxPostPages;
  maxLikePages ??= caps.maxLikePages;
  maxArchivePages ??= caps.maxArchivePages;

  if (!accessToken) {
    return buildBlockedInventory({
      reason: blockReason || "missing_access_token",
      detail:
        blockDetail ||
        "No live X access token for this request. Demo data is disabled — list stays empty until a confirmed live inventory run.",
    });
  }

  const meRes = await xFetch(
    accessToken,
    "/2/users/me",
    {
      query: {
        "user.fields":
          "created_at,description,public_metrics,verified,profile_image_url,username,name",
      },
    },
  );
  const me = meRes.data.data;
  const userId = me.id;

  const tweetFields =
    "created_at,public_metrics,lang,conversation_id,referenced_tweets,in_reply_to_user_id";

  if (onProgress) onProgress({ stage: "posts", message: "جاري جلب المنشورات…" });
  const postsPage = await paginate(
    accessToken,
    `/2/users/${userId}/tweets`,
    {
      max_results: 100,
      "tweet.fields": tweetFields,
    },
    {
      mapItem: classifyTweet,
      maxPages: maxPostPages,
      onPage: async (info) => {
        if (onProgress) {
          onProgress({
            stage: "posts",
            message: `منشورات: صفحة ${info.page} — المجموع ${info.total}`,
            ...info,
          });
        }
      },
    },
  );

  if (onProgress) onProgress({ stage: "likes", message: "جاري جلب الإعجابات…" });
  const likesPage = await paginate(
    accessToken,
    `/2/users/${userId}/liked_tweets`,
    {
      max_results: 100,
      "tweet.fields": "created_at,text,author_id,lang",
    },
    {
      mapItem: (t) => ({
        id: t.id,
        text: t.text || "",
        createdAt: t.created_at || null,
        url: `https://x.com/i/status/${t.id}`,
        category: "like",
        authorId: t.author_id || null,
      }),
      maxPages: maxLikePages,
      onPage: async (info) => {
        if (onProgress) {
          onProgress({
            stage: "likes",
            message: `إعجابات: صفحة ${info.page} — المجموع ${info.total}`,
            ...info,
          });
        }
      },
    },
  );

  const buckets = emptyBuckets();
  const timelineIds = new Set();
  for (const item of postsPage.items) {
    timelineIds.add(item.id);
    if (item.category === "repost") buckets.reposts.push(item);
    else if (item.category === "reply") buckets.replies.push(item);
    else buckets.originals.push(item);
  }
  buckets.likes = likesPage.items;

  if (onProgress) {
    onProgress({ stage: "ghosts", message: "البحث عن منشورات تاريخية قد لا تظهر في الملف…" });
  }

  let ghostCandidates = [];
  let ghostNote = null;
  try {
    const search = await paginate(
      accessToken,
      "/2/tweets/search/all",
      {
        query: `from:${me.username}`,
        max_results: 100,
        "tweet.fields": tweetFields,
      },
      {
        mapItem: classifyTweet,
        maxPages: maxArchivePages,
        onPage: async (info) => {
          if (onProgress) {
            onProgress({
              stage: "ghosts",
              message: `أرشيف: صفحة ${info.page} — المجموع ${info.total}`,
              ...info,
            });
          }
        },
      },
    );

    ghostCandidates = search.items
      .filter((item) => !timelineIds.has(item.id) && item.category !== "repost")
      .map((item) => ({
        ...item,
        category: "ghost",
        reason: "ظهر في البحث الأرشيفي ولم يُجلب من صفحات الخط الزمني للملف في هذه الجلسة",
      }));
  } catch (error) {
    ghostNote =
      error?.status === 403 || error?.status === 402
        ? "البحث الأرشيفي الكامل غير متاح لمستوى API الحالي. سيُستخدم فرق عدّاد الملف كمؤشر فقط."
        : `تعذّر البحث الأرشيفي: ${error.message}`;

    // Fallback: recent search (7 days) if all-search is blocked.
    try {
      const recent = await paginate(
        accessToken,
        "/2/tweets/search/recent",
        {
          query: `from:${me.username}`,
          max_results: 100,
          "tweet.fields": tweetFields,
        },
        { mapItem: classifyTweet, maxPages: Math.min(5, maxArchivePages) },
      );
      ghostCandidates = recent.items
        .filter((item) => !timelineIds.has(item.id) && item.category !== "repost")
        .map((item) => ({
          ...item,
          category: "ghost",
          reason: "ظهر في البحث الحديث ولم يُجلب من الخط الزمني للملف",
        }));
    } catch {
      // ignore secondary failure
    }
  }

  buckets.ghostCandidates = ghostCandidates;

  const reported = me.public_metrics?.tweet_count ?? null;
  const fetched = postsPage.items.length;
  const gap =
    reported != null ? Math.max(0, reported - fetched - ghostCandidates.length) : null;

  const postUnits =
    buckets.originals.length +
    buckets.replies.length +
    buckets.reposts.length +
    buckets.ghostCandidates.length;
  const likeUnits = buckets.likes.length;
  const deleteUnits = postUnits + likeUnits;
  const ownedReadUnits =
    (postsPage.readUnits || postsPage.items.length) +
    (likesPage.readUnits || likesPage.items.length);
  const cost = estimateCleanupCostUsd({
    posts: postUnits,
    likes: likeUnits,
    includeArchiveSearch: Boolean(ghostCandidates.length),
    archiveHits: ghostCandidates.length,
  });

  return {
    sampleData: false,
    fetchedAt: new Date().toISOString(),
    profile: {
      id: me.id,
      username: me.username,
      name: me.name,
      description: me.description || "",
      publicMetrics: me.public_metrics || {},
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
      originals: buckets.originals.length,
      replies: buckets.replies.length,
      reposts: buckets.reposts.length,
      likes: buckets.likes.length,
      ghostCandidates: buckets.ghostCandidates.length,
      profileTweetCountReported: reported,
      timelineFetched: fetched,
      unresolvedGapEstimate: gap,
    },
    items: buckets,
    costEstimate: {
      ...cost,
      deletes: deleteUnits,
      deleteCostUsd: cost.deleteEstimateUsd,
      readCostUsd: Number(
        (
          ownedReadUnits * COST.ownedRead +
          COST.userRead +
          ghostCandidates.length * COST.postRead
        ).toFixed(4),
      ),
      note: "Owned Read ≈ $0.001 لمنشوراتك/إعجاباتك؛ Interaction Delete = $0.010. الحذف مقفل حتى موافقتك.",
    },
    notes: [
      ghostNote,
      reported != null && fetched < reported
        ? `عداد الملف (${reported}) أعلى من ما جُلب في هذه الجلسة (${fetched}). قد توجد عناصر أقدم خارج نافذة الـ timeline أو تحتاج أرشيفاً مدفوعاً.`
        : null,
      `الهدف المتوقع للحساب: @${TARGET_USERNAME}`,
    ].filter(Boolean),
  };
}

export async function verifyRemaining(accessToken, options = {}) {
  const inventory = await fetchInventory(accessToken, options);
  return {
    remaining: inventory.counts,
    profile: inventory.profile,
    sampleData: inventory.sampleData,
    fetchedAt: inventory.fetchedAt,
    notes: inventory.notes,
  };
}
