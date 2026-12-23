# Greenleaf Bistro

Offline-first restaurant & hotel management app (POS, KDS, Excel workbook, IRD registers, Khata ledger, front desk, housekeeping, banquet, night audit).

Runs entirely in the browser with local storage as its database — no cloud database or API keys required.

## Run Locally

**Prerequisites:** Node.js or Bun

1. Install dependencies:
   `bun install` (or `npm install`)
2. Start the dev server:
   `bun run dev`
3. Open http://localhost:3000/

## Operations Login (first time)

1. Open **Operations** → **Owner Login (Setup)**.
2. Go to **Team & Roles** to create staff usernames and passwords.

## Scripts

- `bun run dev` — start dev server
- `bun run build` — production build (PWA)
- `bun run preview` — preview the build
- `bun run lint` — TypeScript check
- `bun run clean` — remove build output

All data is stored in the browser (`localStorage`). Clearing site data resets the app to the starter dataset; Settings → **Restore Starter Data Locally** re-seeds it.
