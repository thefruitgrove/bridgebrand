# BRIDGE DISCOVERY 2.0 release gate

The weekly public archive is generated only from an existing published snapshot. The first edition is ISO 2026-W53, as-of 2027-01-02. The selection uses same domain/category and six observed/maintained axes, prioritizing evidence grade. Grade D is explicitly limited; no causal or competitive claims. The published archive is immutable. The scheduled workflow checks once per day and emits a GitHub issue on failure; the existing external BRIDGE WATCH needs verification/connection, not an inferred success.

MY DISCOVERY adds a private RLS-enabled table and a service-role-only authenticated Edge Function. It verifies email with Supabase Auth, accepts only distinct IDs in the live published T100, stores the exact field snapshot on first success, and uses a unique normalized-email digest with atomic conflict handling. Multiple distinct email addresses are not prevented. The public dataset remains public: this is a service-access restriction, not a data DRM boundary. Fixed legacy ENT sample remains accessible only with the original trio.

Before production:
1. Check custom SMTP (default Supabase email sender cannot deliver to arbitrary outside addresses), signup and redirect allowlist for https://bridgebrand.co.kr/intelligence.html without breaking control-tower admin auth. Use an explicitly authorized test mailbox. Never charge on authentication or failed source.
2. Apply the additive SQL migration; deploy bridge-discovery Edge Function verifying authenticated JWT and actual email-confirmation status. Verify grants, RLS, auth and concurrency against a staging/authorized test identity. Check DB advisors.
3. Test mobile and desktop, old links, existing sample and PDF, unauthorized direct URL, pending email link return, re-open after refreshed public data, concurrency and failure. The client-only public data cannot be kept secret.
4. Run production deployment and check public home, intelligence, four archive URLs, existing index, PUBLICITY, and monitoring. Do not merge until release gates pass. No new paid infra or payment changes.

2027-01-02 production dashboard read-only verification: user signup and email confirmation are enabled. Only admin/control-tower is allowlisted for redirect. Built-in SMTP is currently enabled (not intended for production), so public delivery is a release blocker. Existing admin setup has not been changed.
