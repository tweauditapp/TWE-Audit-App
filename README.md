# The Work Expert Audit App

Offline-first Progressive Web App for The Work Expert QA auditors conducting annual compliance audits at RFA Centres.

## What the app does

- Capture the annual audit checklist (sections A to I, 68 items) on a phone, tablet or laptop
- Work offline with IndexedDB storage for audits, findings, photos, documentation records and quality review
- Score each section as `(10 - deductions) x weight`, with a maximum of 140 and an 80% accreditation mark
- Run a Documentation Audit for calibration, qualifications, SOP dates and supporting files
- Complete a Quality Review of 50 cases and feed the outcomes into items 44, 47, 49 and 54
- Flag repeat substandard findings from the previous audit for the same centre
- Track action plan due dates and follow-up meetings, with calendar (.ics) export
- Export an editable Excel report (including the QR tab), a Word executive summary with charts, and a photo evidence pack

Sample Klerksdorp audits for September 2025 and April 2026 are pre-loaded so every screen and export can be tested immediately.

## Local development

```bash
npm install
npm run dev
```

```bash
npm run typecheck
npm run build
```

Handover notes for GitHub, Supabase and Netlify are in `HANDOVER.md`.

## Cloud sync

The app stays fully usable offline. Cloud sync is ready when these Vite environment variables are set:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Until then, Settings / Sync shows Local Only (No Cloud Keys). The schema lives in `supabase/migrations/001_initial_schema.sql` and `supabase/migrations/002_v2_auth_audit_trail_and_issues.sql`.
