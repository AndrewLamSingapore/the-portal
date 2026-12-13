// Historical transport limits are retained for the preserved admission ledger.
const MODEL = 'gpt-5.6-luna';
const ENDPOINT = 'https://api.openai.com/v1/responses';
const MAX_OUTPUT_TOKENS = 6000;
const MAX_GENERATION_ATTEMPTS = 2;
const MAX_GENERATION_REQUEST_BYTES = 64 * 1024;
export const ARTIFACT_GENERATION_LIMITS = Object.freeze({ provider: 'openai', endpoint: ENDPOINT, model: MODEL, maxOutputTokens: MAX_OUTPUT_TOKENS, maxAttempts: MAX_GENERATION_ATTEMPTS, maxRequestUtf8Bytes: MAX_GENERATION_REQUEST_BYTES });

export async function generateArtifact() {
  throw new Error('External artifact generation retired');
}
