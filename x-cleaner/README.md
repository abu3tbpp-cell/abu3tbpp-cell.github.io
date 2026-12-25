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
3. Add secrets: `X_CLIENT_ID`, optional `X_CLIENT_SECRET`, `APP_BASE_URL`
4. Keep `PAID_X_API_ENABLED` and `LIVE_DELETES_ENABLED` **unset/false** until you approve the final preview
5. After approval only: set both to `true`, fund pay-per-use credits, then OAuth as **@c2shm7**

**OAuth + existing session:** works only if the **browser** that opens authorize already has an x.com session as @c2shm7. The native iOS X app session alone cannot mint API tokens. If authorize forces a new login needing the inaccessible verification email, OAuth cannot complete.

**Not supported:** importing iOS cookies, scraping, archive ZIP without API, or any security bypass.

## Kill switches (default safe)

| Secret | Effect when unset/false |
| --- | --- |
| `PAID_X_API_ENABLED` | Never calls `api.x.com` (demo inventory only) |
| `LIVE_DELETES_ENABLED` | Blocks irreversible deletes even with `confirmSpend` |

## Local

```bash
cd x-cleaner
npm install
npm run dev
```

Without secrets the UI runs in **sample-data preview** mode.

## Scopes

`tweet.read tweet.write users.read like.read like.write offline.access`
