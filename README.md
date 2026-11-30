# IIMS — Individual Item Management System

Personal supply items tracker for Bangladesh Air Force members.

Track your issued kit: see which items are due, which are overdue, and when each
item is next due — all in one IIMS-style due table.

## Features

- Due Overview cards: Overdue, Due Now, Due in Next 30 Days, Total Items
- IIMS-style due table sorted by next due date, with sticky header and
  lifetime colour bands
- Issue / edit / delete items, with issue history
- Login portal with floating labels and auto-login on PIN match
- Member registration (BD No, Rank, Name, Trade, Unit, Mobile) with
  Submit for Approval
- Master Control Panel (logo × 5 clicks): approvals, user management,
  login history
- Google Drive sync

## Run locally

```bash
npm install --legacy-peer-deps
npm run dev
```

## Build

```bash
npm run build
```

Deployed on Cloudflare Pages: https://iims-baf.pages.dev
