# NADA SOVEREIGN ∞ — Deployment

## Isolation from bl3os.com

- Production website files remain at the repository root and are served by GitHub Pages.
- NADA lives only under `nada-sovereign/` and is deployed as a **separate** Cursor/Grok Build private app.
- NADA never overwrites `index.html`, site assets, or CNAME.

## Rollback plan

1. Run `/BACKUP` (or Backup module) before sensitive changes.
2. Keep Git history for `nada-sovereign/` as the code rollback path.
3. `/ROLLBACK` records a logical restore plan from the latest snapshot; it does **not** mutate bl3os.com.
4. To revert app code: redeploy the previous commit of `nada-sovereign/`.

## Backup checklist

- [ ] Snapshot via Backup module
- [ ] Confirm audit log entry `backup.create`
- [ ] Isolated test on preview/dev
- [ ] Explicit approval for production-adjacent actions

## Auth model

- Publish as **Private** (or Team).
- Cursor sign-in gates access; do not make the executive OS public.
- Local preview uses a simulated viewer in `cursor/identity.dev.ts`.

## Database

- Declared via `cursor-app.json` → Postgres on publish.
- Local: PGlite in `.pglite/` (gitignored).
