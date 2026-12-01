-- Applied to Supabase project vtrfgckzpjgtmqsnumur as migration 20261201114222.
-- Retires the old PRIME publisher Data API surface after the Portal's
-- /api/prime/publish endpoint was replaced with HTTP 410.
-- Historical reports, identities, and audit rows remain unchanged.
REVOKE EXECUTE ON FUNCTION public.prime_publish_report(text, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.prime_publish_report(text, jsonb) IS
  'RETIRED 2026-12-01: historical PRIME report ingestion disabled; preserve existing reports and identity mappings as restricted evidence only.';
