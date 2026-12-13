import { timingSafeEqual } from 'node:crypto';

export function authorized(authorization, expected = process.env.PORTFOLIO_RELAY_TOKEN) {
  if (typeof authorization !== 'string' || typeof expected !== 'string' || !expected) return false;
  const match = /^Bearer ([A-Za-z0-9._~+\/-]+=*)$/i.exec(authorization);
  if (!match) return false;
  const supplied = Buffer.from(match[1], 'utf8');
  const secret = Buffer.from(expected, 'utf8');
  if (supplied.length !== secret.length) return false;
  return timingSafeEqual(supplied, secret);
}

const SOURCES = new Set(['orqevia', 'the-portal', 'velyqua', 'game-platform', 'authority-engine']);

// Scoped mode is selected by the presence of its configuration, even if invalid.
// Never fall back to a shared credential after a failed scoped authentication.
export function relayPrincipal(authorization, env = process.env) {
  const raw = env.PORTFOLIO_RELAY_PRODUCER_TOKENS;
  const consumer = env.PORTFOLIO_RELAY_CONSUMER_TOKEN;
  if (raw !== undefined || consumer !== undefined) {
    let entries;
    try {
      const parsed = JSON.parse(raw ?? '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { configured: false };
      entries = Object.entries(parsed);
    } catch {
      return { configured: false };
    }
    const valid = token => typeof token === 'string' && /^[A-Za-z0-9._~+\\/-]+=*$/.test(token) && token.length >= 32;
    const tokens = [consumer, ...entries.map(([, token]) => token)];
    if (!valid(consumer) || entries.some(([source, token]) => !SOURCES.has(source) || !valid(token))
        || new Set(tokens).size !== tokens.length
        || tokens.some(token => token === env.PORTFOLIO_RELAY_TOKEN || token === env.PRIME_TRUST_ABEX_RELAY_TOKEN)) {
      return { configured: false };
    }
    if (authorized(authorization, consumer)) return { configured: true, consumer: true };
    const match = entries.find(([, token]) => authorized(authorization, token));
    return { configured: true, source: match?.[0] };
  }
  // Existing installations can migrate without an unannounced credential outage.
  const shared = env.PORTFOLIO_RELAY_TOKEN || '';
  const oldConsumer = env.PRIME_TRUST_ABEX_RELAY_TOKEN || '';
  const legacy = authorized(authorization, shared);
  return { configured: Boolean(shared || oldConsumer), legacy, consumer: legacy || authorized(authorization, oldConsumer) };
}
