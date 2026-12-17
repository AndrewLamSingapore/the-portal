import { assertContract } from './generated/portfolio-contracts.js';
import { acknowledgePortfolioClaims, acknowledgePortfolioEvents, claimPortfolioEvents, enqueuePortfolioEvent, portfolioDeliveryReceipt, portfolioOutboxStatus, redrivePortfolioEvents } from './portfolio-events.js';
import { relayPrincipal } from './relay-auth.js';

export async function handlePortfolioRelay(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const principal = relayPrincipal(req.headers?.authorization);
  if (!principal.configured) return res.status(503).json({ error: 'relay_not_configured' });
  if (!principal.consumer && !principal.source) return res.status(401).json({ error: 'unauthorized' });
  const protocol = process.env.PORTFOLIO_RELAY_CLAIM_PROTOCOL;
  if (protocol !== undefined && protocol !== '2') return res.status(503).json({ error: 'invalid_claim_protocol_configuration' });
  const fenced = protocol === '2';
  const started = Date.now();
  try {
    if (req.method === 'GET') {
      if (!principal.consumer) return res.status(403).json({ error: 'operation_denied' });
      if (req.query?.claim_protocol !== (fenced ? '2' : undefined)) {
        return res.status(409).json({ error: 'claim_protocol_mismatch' });
      }
      const result = await claimPortfolioEvents({ limit: req.query?.limit, visibilitySeconds: req.query?.visibility_seconds, fenced });
      if (result.reason) return res.status(503).json({ ok: false, error: 'relay_storage_unavailable' });
      console.log(JSON.stringify({ level: 'info', message: 'portfolio_relay_claim', route: '/api/portfolio-relay', count: result.events.length, duration_ms: Date.now() - started }));
      return res.status(200).json({ ok: true, ...result });
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return res.status(405).json({ error: 'method_not_allowed' });
    }
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    if (body.action === 'receipt') {
      // Service-to-service scope only. Shared and consumer credentials cannot
      // read producer receipts; never accept caller-supplied source identity.
      if (!principal.source || principal.legacy || principal.consumer) {
        return res.status(403).json({ error: 'operation_denied' });
      }
      if (Object.keys(body).length !== 2 || typeof body.event_id !== 'string' ||
          body.event_id.length < 8 || body.event_id.length > 256 ||
          body.event_id !== body.event_id.trim()) {
        return res.status(422).json({ error: 'invalid_event_id' });
      }
      const result = await portfolioDeliveryReceipt(principal.source, body.event_id);
      if (result.unavailable) return res.status(503).json({ error: 'relay_storage_unavailable' });
      if (!result.receipt) return res.status(404).json({ error: 'receipt_not_found' });
      return res.status(200).json({ ok: true, receipt: result.receipt });
    }
    if (body.action === 'publish') {
      if (!principal.legacy && (!principal.source || principal.source !== body.event?.source)) {
        return res.status(403).json({ error: 'operation_denied' });
      }
    } else if (!principal.consumer || (body.action === 'redrive' && !principal.legacy)) {
      return res.status(403).json({ error: 'operation_denied' });
    }
    if (body.action === 'publish') {
      assertContract('portfolio-event-v1', body.event);
      const result = await enqueuePortfolioEvent(body.event);
      console.log(JSON.stringify({ level: 'info', message: 'portfolio_relay_publish', route: '/api/portfolio-relay', event_id: body.event.event_id, queued: result.queued, duration_ms: Date.now() - started }));
      return res.status(result.queued ? 202 : result.conflict ? 409 : 503).json({ ok: result.queued, ...result });
    }
    if (body.action === 'status') {
      const result = await portfolioOutboxStatus();
      console.log(JSON.stringify({ level: 'info', message: 'portfolio_relay_status', route: '/api/portfolio-relay', ready: result.ready, duration_ms: Date.now() - started }));
      return res.status(200).json({ ok: true, ...result });
    }
    if (body.action === 'redrive') {
      // Only an omitted selector requests bounded bulk recovery. Malformed or
      // empty explicit targets must never silently broaden the mutation.
      if (Object.hasOwn(body, 'event_ids') &&
          (!Array.isArray(body.event_ids) || body.event_ids.length === 0 || body.event_ids.length > 100 ||
           body.event_ids.some(id => typeof id !== 'string' || !id.trim() || id !== id.trim()))) {
        return res.status(422).json({ error: 'invalid_event_ids' });
      }
      const result = await redrivePortfolioEvents({ eventIds: body.event_ids ?? [], limit: body.limit });
      if (result.reason) return res.status(503).json({ ok: false, error: 'relay_storage_unavailable' });
      console.log(JSON.stringify({ level: 'info', message: 'portfolio_relay_redrive', route: '/api/portfolio-relay', count: result.redriven, duration_ms: Date.now() - started }));
      return res.status(200).json({ ok: true, ...result });
    }
    if (body.action === 'ack') {
      if (fenced) {
        if (body.claim_protocol !== 2 || Object.hasOwn(body, 'event_ids')) {
          return res.status(409).json({ error: 'claim_protocol_mismatch' });
        }
        const claims = body.claims;
        if (!Array.isArray(claims) || claims.length === 0 || claims.length > 100 ||
            claims.some(claim => !claim || typeof claim !== 'object' ||
              Object.keys(claim).length !== 2 || typeof claim.event_id !== 'string' ||
              !claim.event_id.trim() || claim.event_id !== claim.event_id.trim() ||
              typeof claim.claim_token !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(claim.claim_token)) ||
            new Set(claims.map(claim => claim.event_id)).size !== claims.length) {
          return res.status(422).json({ error: 'invalid_claims' });
        }
      } else if (Object.hasOwn(body, 'claim_protocol') || Object.hasOwn(body, 'claims')) {
        return res.status(409).json({ error: 'claim_protocol_mismatch' });
      }
      const result = fenced ? await acknowledgePortfolioClaims(body.claims)
        : await acknowledgePortfolioEvents(Array.isArray(body.event_ids) ? body.event_ids : []);
      if (result.reason) return res.status(503).json({ ok: false, error: 'relay_storage_unavailable' });
      console.log(JSON.stringify({ level: 'info', message: 'portfolio_relay_ack', route: '/api/portfolio-relay', count: result.acknowledged, duration_ms: Date.now() - started }));
      return res.status(200).json({ ok: true, ...result });
    }
    return res.status(400).json({ error: 'unsupported_action' });
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', message: 'portfolio_relay_failed', route: '/api/portfolio-relay', error_type: error?.name || 'Error', duration_ms: Date.now() - started }));
    const status = /contract|must|required|invalid/i.test(String(error?.message || error)) ? 422 : 500;
    return res.status(status).json({ error: status === 422 ? 'invalid_event' : 'relay_failed' });
  }
}
