# The Work Expert Audit App: handover

This note is for The Work Expert team taking ownership of the audit app on your own GitHub, Supabase and Netlify accounts.

The app is an offline-first Progressive Web App for annual RFA Centre compliance audits. Auditors can capture a site visit, documentation audit and quality review on a phone, tablet or laptop, then export Excel, Word and photo packs.

## Architecture overview

- **Front end:** React, TypeScript, Vite and Tailwind. The production build is a static site in `dist/`.
- **Offline storage:** IndexedDB, through Dexie. Audits, checklist answers, photos, documentation records, quality review results and follow-up dates stay on the device first.
- **Cloud sync:** Optional Supabase project. When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set at build time, the app can push local records to Supabase. If those values are missing, Settings / Sync shows **Local Only** and the app keeps working offline.
- **Hosting:** Netlify. `netlify.toml` builds with `npm run build`, publishes `dist`, and sends unknown paths to `index.html` so in-app routes keep working.
- **Reports:** Excel export uses the 2027 audit workbook layout, including the QR tab. Word export produces an editable executive summary with charts. Photo evidence can be printed or downloaded as a ZIP.

Sample Klerksdorp audits for September 2025 and April 2026 are loaded on first open so every screen can be tested before live audits are captured.

## First-time GitHub setup

1. Create a private repository in The Work Expert GitHub organisation.
2. Push this project to that repository, including `netlify.toml`, `HANDOVER.md` and `supabase/migrations/001_initial_schema.sql`.
3. Keep `node_modules/`, `dist/` and any `.env` files out of Git.

## First-time Supabase setup

1. Create a new Supabase project in The Work Expert account. Choose a region close to South Africa if one is offered.
2. Open **SQL Editor**, paste the full contents of `supabase/migrations/001_initial_schema.sql`, and run it.
3. Confirm the tables exist: `centres`, `audits`, `audit_responses`, `documentation_items`, `qr_reviews`, `audit_photos` and `follow_ups`.
4. Open **Storage**. The SQL creates a private bucket named `audit-photos`. If the bucket is missing, create it in the dashboard, leave **Public bucket** switched off, then run the SQL again so the storage policies are applied.
5. Find the two values the app needs. Open the project's **Connect** dialog, or go to **Settings**, then **API Keys**:
   - **Project URL:** this is `VITE_SUPABASE_URL`.
   - **Publishable key** (`sb_publishable_...`), or the legacy **anon public** key if that is what the project still shows. This is `VITE_SUPABASE_ANON_KEY`.
6. Do not put the secret key or the `service_role` key into Netlify, the browser, or any `VITE_` variable. Those keys bypass Row Level Security.

The SQL file is safe to run more than once. It creates missing tables, replaces policies, and keeps the photo bucket private.

## First-time Netlify setup

1. In Netlify, choose **Add new site**, then **Import an existing project**, then **Import from Git**.
2. Connect The Work Expert GitHub account and select this repository.
3. Leave the build command as `npm run build` and the publish directory as `dist`. `netlify.toml` already sets these values.
4. Before the first production deploy, open **Site configuration**, then **Environment variables**, and add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Deploy the site. Vite reads those values at build time, so any later change needs a new deploy.
6. After deploy, open the site, then open a nested route such as `/follow-ups` and refresh the page. The SPA fallback in `netlify.toml` should keep that route working.

`sw.js` and `manifest.webmanifest` are served with `Cache-Control: no-cache` so auditors receive service worker and install updates promptly.

The app can go live without Supabase values. In that case it stays fully offline and Settings / Sync shows **Local Only**.

## How to add or remove the 3 TWE auditors

The schema uses Row Level Security. Only signed-in Supabase users can read or write audit tables and photo files. Anonymous visitors are blocked.

To add an auditor:

1. Open the Supabase project.
2. Go to **Authentication**, then **Users**.
3. Invite or create a user with that auditor's work email.
4. Ask the auditor to confirm the invite and set a password.
5. Repeat for each of the three TWE auditors.

To remove an auditor:

1. Open **Authentication**, then **Users**.
2. Delete the user, or ban the account if you need to keep the audit history.
3. Ask that person to sign out on any shared device.

Important notes for this handover:

- The current app does not yet show a sign-in screen. The sync client uses the public anon key and does not keep a user session. Until sign-in is added, cloud sync against these authenticated policies will fail, while local IndexedDB capture and exports will keep working.
- Any signed-in auditor can currently read and write all centre audits. That matches a small internal TWE team. If centre managers later need their own access, add a role or centre check to the policies before inviting them.
- Disabling public sign-ups in **Authentication**, then **Providers**, then **Email**, stops unknown people from creating accounts. Invites from the dashboard still work.
- Row Level Security is not a substitute for keeping the GitHub repository private and the Netlify site restricted if the audit reports must stay internal.

## Local development

Use Node.js 22.

```bash
npm install
npm run dev
```

The development server prints a local address. Open that address in the browser.

To test a production build locally:

```bash
npm run typecheck
npm run build
npm run preview
```

To try cloud sync on a laptop, create a local `.env` file that is not committed:

```bash
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR-ANON-OR-PUBLISHABLE-KEY
```

Restart `npm run dev` after saving the file. Without those values, the app stays in Local Only mode.

## Backup and export guidance

- Each completed audit can export an editable Excel workbook, a Word executive summary, a photo evidence ZIP, and calendar `.ics` files for action plans and follow-up meetings.
- Keep those exported files with the centre record. They remain readable even if a device is replaced.
- IndexedDB data lives in the browser on that device. Clearing site data, changing browser, or using a private window can hide local audits.
- After Supabase sync is fully connected and auditors can sign in, the cloud project becomes the shared copy. Until then, treat each device and the exported reports as the backup.
- Before a device is handed on, export every completed audit and confirm the files open.
- The home screen can restore the sample Klerksdorp audits if they were deleted. Restoring samples does not recover live audits that were never exported.

## Useful files

- `netlify.toml`: Netlify build, SPA fallback and PWA cache headers
- `supabase/migrations/001_initial_schema.sql`: first-time database, grants, RLS and private photo bucket
- `src/lib/supabaseSync.ts`: offline-first sync client
- `README.md`: short product summary
