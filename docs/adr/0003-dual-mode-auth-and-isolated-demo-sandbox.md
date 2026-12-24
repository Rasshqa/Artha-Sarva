# Dual-Mode Production Auth with Isolated Demo Sandbox

Artha Sarva pairs real production user authentication (Supabase Auth via a swappable `AuthAdapter` seam) with an instant, zero-login **Sesi Sandbox** isolated per visitor via an `owner_scope` boundary (`demo:<session_id>` vs `user:<user_id>`). The root `/` route serves an interactive product landing page offering both instant sandbox entry and real UMKM/KJA account sign-up/sign-in, while workspace routes live at `/dashboard` and existing accounting sub-routes.

## Considered Options

- **Shared global instant demo mode without authentication (former ADR-0002):** We started with this and dropped it because concurrent Tech League judges and Favorite Award QR voters would overwrite or reset each other's live data, and because production UMKM/KJA deployments require persistent per-account ownership and real actor attribution in **Gerbang Persetujuan** and **Jejak Audit**.
- **Strict login wall with a single shared demo credential:** Rejected because Tech League Favorite Award poster QR previews explicitly require zero-login access, and a shared credential still causes multi-judge data collisions.
- **Full multi-user organization RBAC with email team invites:** Deferred to the post-competition roadmap to preserve scope discipline before the 6 January 2027 code freeze; single-owner accounts with profile role metadata (`Pemilik UMKM` / `Akuntan KJA`) already provide real actor attribution.

## Consequences

- Every entity-scoped query, mutation, upload, and export must enforce `owner_scope` isolation in addition to cross-**Entitas** checks.
- Visitors arriving from a QR code or live demo link can still enter **Sesi Sandbox** in one click (or directly via `/dashboard`) with zero login friction, receiving two fresh synthetic **Entitas** that auto-expire after a 24-hour TTL.
- Local development and CI tests use a Postgres-backed `AuthAdapter` fallback so authentication, actor attribution, and cross-session isolation remain deterministically testable without external network calls.
