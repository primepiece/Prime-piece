// Temporary one-off admin helper: manually mark Christmas Release boards sold without a real
// Stripe order (e.g. sold in person at a market). Protected by ADMIN_ACTION_KEY. Safe to delete
// once it's no longer needed — it only touches the "SOLD — Christmas Release …" Stripe products
// that lib/release.js already manages.
import { markSold, isRelease } from '../lib/release.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const { key, items } = req.query;
  if (!process.env.ADMIN_ACTION_KEY || key !== process.env.ADMIN_ACTION_KEY) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const itemIds = String(items || '').split(',').map(s => s.trim()).filter(Boolean);
  const invalid = itemIds.filter(id => !isRelease(id));
  if (!itemIds.length || invalid.length) {
    return res.status(400).json({ error: 'Pass ?items=release-red,release-green (valid Christmas Release ids only)', invalid });
  }

  try {
    const boards = await markSold(itemIds, 'manual-admin');
    return res.status(200).json({ ok: true, markedSold: boards });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
