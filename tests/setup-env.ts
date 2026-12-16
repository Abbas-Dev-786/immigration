// Vitest setup: deterministic environment variables so modules that read env
// through `getServerEnv()` / `getPublicEnv()` can be imported in tests.

process.env.FIREWORKS_API_KEY = "fw_test_key";
process.env.FIREWORKS_MODEL_ID = "accounts/fireworks/models/glm-5p3-flash";
process.env.FIREWORKS_BASE_URL = "https://api.fireworks.ai/inference/v1";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
process.env.SUPABASE_SECRET_KEY = "sb_secret_test";

process.env.MAX_DOCUMENTS_PER_CASE = "12";
process.env.MAX_FILE_SIZE_MB = "10";
process.env.MAX_PAGES_PER_DOCUMENT = "3";
process.env.MAX_CONCURRENT_DOCUMENTS = "4";
process.env.MODEL_REQUEST_TIMEOUT_MS = "60000";
process.env.MODEL_MAX_RETRIES = "2";
