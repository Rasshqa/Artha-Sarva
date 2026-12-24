# Supabase (Postgres + Storage) with Frictionless Instant Demo Mode

Artha Sarva uses Supabase (managed Postgres + object storage for **Dokumen Sumber**) and defaults to an instant, pre-seeded demo session for two synthetic Indonesian UMKM **Entitas** (one Non-PKP, one PKP) with a one-click reset button, rather than gating the landing experience behind mandatory account registration.

## Considered Options

- **Strict login wall with private multi-tenant auth only:** Rejected because Tech League Preliminary evaluation requires judges to smoke-test the live URL and Favorite Award voters to preview the app via poster QR code without authorization friction, while strictly prohibiting real PII.
- **Neon Postgres + separate object storage (Vercel Blob/S3):** Viable, but consolidating relational ledger tables, audit logs, and receipt/CSV file storage under Supabase reduces setup surface area and credentials management.

## Consequences

- Judges can immediately run the full end-to-end agentic flow using the built-in Synthetic Sample Kit without creating an account or uploading personal receipts.
- All seeded data and sample documents must remain 100% synthetic/fictitious and clearly labeled, with a deterministic reset action so repeated judge smoke tests start from a clean state.
