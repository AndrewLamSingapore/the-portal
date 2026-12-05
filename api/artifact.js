// Retired paid generation endpoint; the replacement runs in the visitor's browser.
// Historical admission records remain untouched.
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  return res.status(410).json({ error: 'Paid artifact generation retired', replacement: '/local-discovery.html', generation_mode: 'DETERMINISTIC_LOCAL', model_calls: 0 });
}
