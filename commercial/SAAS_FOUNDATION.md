# ALPODEC SaaS / ALPODEC PRO — Foundation
2026-12-26. Existing production master and its Supabase database remain untouched. Reuse commercial-v1 with separate existing ALPODEC PRO project (9 public tables, zero rows as inspected). Do not use production employee/site/report data in tests.
## Verified baseline
- master 043227f1f1c517d8c13feaffc9f3164c2aaaf9df, app.html static PWA (not Next.js); commercial-v1 69ad4ed7743b7cccd612fd8068c30a13ffc5c0b1.
- Production 34 public tables, RLS enabled; existing 8 sites, 505 daily reports, 224 attendance records, 16 estimates. RLS enabled alone is not proof of tenant isolation.
- Existing commercial pages: index, cont, angajati, devize. Some workflows use localStorage and are not SaaS-ready. Preserve accepted DEVIZ_EXECUTIE_SPEC.md.
## Initial implementation
commercial/execution.mjs is pure deterministic execution math, with 16 automated tests; run node --test commercial/execution.test.mjs. Three decimal places quantities, four unit prices, two net money amounts; flag overruns separately; cumulative and incremental approved quantities; separate invoice allocation, unallocated advances, executed and invoiced values. No API dependency or access to personal data. Not yet integrated with interface, tax, signed credits/corrections, contractual change approvals, database or production.
## Next acceptance gates
1. Inspect nine ALPODEC PRO tables and policies. Implement safe organisation onboarding, membership/roles, tenant-scoped FKs, RLS/storage authorization; verify two synthetic tenants and cross-tenant read/write denial. No service credentials in frontend; no changes to production.
2. Connect dashboard, site, workers/pontaj, estimates, measurements, cost centers to backend. Implement import preview XLSX/CSV and PDF extraction with human confirmation. Integrate tested calculation engine and explicit approved amendments, invoice/payment allocations, revision/audit. No confidential records in localStorage. Fuel is company overhead only, not automatically a site expense.
3. Reports/day, photos/documents, procurement, contract, invoice/collection, cost centers, project profitability with honest accounting distinctions; exports and timezone/locale.
4. Distinct premium RO/EN design, mobile-first Android/iOS builds; role-based access, permission requests, authenticated sessions, offline retry and native QA. Shared store checklist with Stock/Rescue, but separate app identifiers. No background GPS until specific purpose, lawful basis and approval.
5. Legal/privacy terms, deletion flow, isolated reviewer accounts, screenshots/ASO and subscription entitlements; no real payments, developer fees, paid resources or public release until approval. Preserve existing ALPODEC users and production.
