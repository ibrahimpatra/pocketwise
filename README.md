# Pocketwise

A mobile-layout personal finance web app: accounts, records, budgets, planned payments, reports, goals, debts, labels and editable preloaded categories. Next.js (static export) + Firebase Auth/Firestore, multi-user by design. Works in local-only mode with no setup.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000, local-only mode (data in this browser)
npm test             # unit tests for money, budgets, balances, recurrence, CSV
npm run build        # static site in ./out
```

## Turn on Firebase (login + sync across devices)

1. Create a project at console.firebase.google.com and add a **Web app**.
2. Enable **Authentication** (Email/Password, and Google if you want it) and **Firestore**.
3. Copy `.env.example` to `.env.local` and paste the web app config values.
4. Deploy the security rules so each user can only read their own data: `firebase deploy --only firestore:rules`.
5. `npm run build`, then `firebase deploy --only hosting` (or host `./out` anywhere static).

Data lives under `users/{uid}/...`, so adding more users needs no changes.

## Design notes

- Money is stored as integer minor units (3 decimals for KWD/BHD/OMR), so there is no float drift.
- Transfers between currencies store both sides; balances are exact per account.
- Statistics exclude transfers and accounts marked "exclude from stats".
- Deleting a record also undoes what it was linked to (planned confirmation, debt payment, goal contribution).
- The `Backend` interface (`src/data/backend.ts`) is the only storage seam, so a mobile app can reuse the same Firestore layout and the logic in `src/lib`.
