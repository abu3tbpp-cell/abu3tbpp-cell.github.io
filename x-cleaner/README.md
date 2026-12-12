# منظّف حساب X (@c2shm7)

Private Arabic dashboard that inventories and cleans **your own** X account using **official X API v2 + OAuth 2.0 PKCE only**.

## What it does

- Lists original posts, replies, reposts, and likes (paginated)
- Flags archive/search hits that may be missing from profile timeline pages
- Preview mode before irreversible deletes
- Per-item or category batch processing with progress, retries, and rate-limit waits
- Verifies remaining content after a run
- Never calls account deactivation or profile-edit endpoints

## Exact requirement to execute live deletes

1. Create an app at [developer.x.com](https://developer.x.com)
2. Enable **OAuth 2.0**; set callback to `{APP_BASE_URL}/api/auth/callback`
3. Add secrets: `X_CLIENT_ID`, optional `X_CLIENT_SECRET` (confidential clients), `APP_BASE_URL`
4. Fund **pay-per-use** credits (Interaction Delete ≈ **$0.01** each) — **only after you approve spend**
5. Complete OAuth while signed in as **@c2shm7** (use a device/session that already works; iOS app cookies cannot be transferred into the API)

**Not supported:** importing an iOS session, browser cookies, archive ZIP without API, or any unofficial scraping.

## Local

```bash
cd x-cleaner
npm install
npm run dev
```

Without secrets the UI runs in **sample-data preview** mode.

## Scopes

`tweet.read tweet.write users.read like.read like.write offline.access`
