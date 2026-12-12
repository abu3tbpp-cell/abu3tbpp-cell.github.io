import {
  TARGET_USER_ID,
  TARGET_USERNAME,
  estimateCleanupCostUsd,
} from "./config.js";

/** Sample inventory for local preview when X_CLIENT_ID is unset. Labeled as sample data. */
export function buildDemoInventory() {
  const posts = [
    {
      id: "demo-original-1",
      text: "Some doors are wiser left unopened.",
      createdAt: "2026-12-12T15:33:44.000Z",
      lang: "en",
      url: "https://x.com/i/status/2131774511662149666",
      category: "original",
      metrics: { like_count: 0, reply_count: 0, retweet_count: 0, impression_count: 10 },
      referencedTweets: [],
      sourceTweetId: null,
    },
    {
      id: "demo-original-2",
      text: "في زمن تفرق الناس وكثرة الفرق… الثبات على الحق أمان، حتى لو كنت وحدك.",
      createdAt: "2026-12-11T11:54:50.000Z",
      lang: "ar",
      url: "https://x.com/i/status/2131357034163404822",
      category: "original",
      metrics: { like_count: 854, reply_count: 3, retweet_count: 112, impression_count: 22188 },
      referencedTweets: [],
      sourceTweetId: null,
    },
    {
      id: "demo-reply-1",
      text: "@TheSaudi_post …",
      createdAt: "2026-12-07T19:39:39.000Z",
      lang: "und",
      url: "https://x.com/i/status/2130024459863990331",
      category: "reply",
      metrics: { like_count: 0, reply_count: 0, retweet_count: 0, impression_count: 23 },
      referencedTweets: [{ type: "replied_to", id: "2129900979864612898" }],
      sourceTweetId: null,
    },
    {
      id: "demo-repost-1",
      text: "RT @example: منشور معاد نشره (بيانات تجريبية)",
      createdAt: "2026-11-01T10:00:00.000Z",
      lang: "ar",
      url: "https://x.com/i/status/demo-repost-1",
      category: "repost",
      metrics: { like_count: 0, reply_count: 0, retweet_count: 0, impression_count: 0 },
      referencedTweets: [{ type: "retweeted", id: "demo-source-1" }],
      sourceTweetId: "demo-source-1",
    },
  ];

  const likes = [
    {
      id: "demo-like-1",
      text: "ليست لقطة من مسلسل Game of Thrones… هكذا تصبح تبوك في فصل الشتاء",
      createdAt: "2026-12-09T17:27:36.000Z",
      url: "https://x.com/i/status/2130716003013370097",
      category: "like",
      authorId: "546237199",
    },
    {
      id: "demo-like-2",
      text: "🚨 تعز الآن — مشاهد من محيط جبل هان…",
      createdAt: "2026-12-10T09:51:14.000Z",
      url: "https://x.com/i/status/2130963541632934010",
      category: "like",
      authorId: "2087247691558313985",
    },
  ];

  const originals = posts.filter((p) => p.category === "original" || p.category === "quote");
  const replies = posts.filter((p) => p.category === "reply");
  const reposts = posts.filter((p) => p.category === "repost");

  return {
    sampleData: true,
    fetchedAt: new Date().toISOString(),
    profile: {
      id: TARGET_USER_ID,
      username: TARGET_USERNAME,
      name: "M.",
      description: "Less noise. More meaning.",
      publicMetrics: {
        followers_count: 43,
        following_count: 3,
        tweet_count: 537,
        like_count: 345,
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
      originals: originals.length,
      replies: replies.length,
      reposts: reposts.length,
      likes: likes.length,
      ghostCandidates: 1,
      profileTweetCountReported: 537,
      timelineFetched: posts.length,
    },
    items: {
      originals,
      replies,
      reposts,
      likes,
      ghostCandidates: [
        {
          id: "demo-ghost-1",
          text: "منشور تاريخي يظهر للزوار عبر روابط قديمة لكن قد لا يظهر في الصفحات الأولى للملف (تجريبي).",
          createdAt: "2022-03-01T12:00:00.000Z",
          url: "https://x.com/i/status/demo-ghost-1",
          category: "ghost",
          reason: "موجود في البحث الأرشيفي وغير موجود في أول صفحات الخط الزمني للملف",
        },
      ],
    },
    costEstimate: {
      ...estimateCleanupCostUsd({
        posts: originals.length + replies.length + reposts.length + 1,
        likes: likes.length,
        includeArchiveSearch: true,
        archiveHits: 1,
      }),
      deletes: originals.length + replies.length + reposts.length + likes.length + 1,
      note: "تقدير تجريبي على بيانات عيّنة. لا استدعاءات مدفوعة في وضع المعاينة.",
    },
    notes: [
      "هذه بيانات عيّنة للمعاينة فقط — ليست حذفاً حقيقياً ولا رسوماً على X API.",
      "الحساب الحي يُبلغ عن حوالي 537 منشوراً و345 إعجاباً؛ الجرد المدفوع يحتاج OAuth + PAID_X_API_ENABLED بعد موافقتك.",
      "تقدير كامل تقريبي للحساب الحي: قراءة مملوكة ≈ $0.88 + حذف ≈ $8.82 (قبل أرشيف البحث).",
    ],
  };
}
