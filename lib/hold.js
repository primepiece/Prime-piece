// Holds a piece for the person paying for it, so two people can't pay for the same one.
//
// Pressing Pay asks for a hold on everything in the cart first. All of it is held, or none of
// it, in one step that can't be interrupted, so of two people pressing Pay together only one
// gets through to the card payment; the other is told someone is paying for it right now.
//
// A hold lasts HOLD_MINUTES. After that the next customer can take the piece over, but only once
// the first customer's payment has been cancelled in Stripe. If it can't be cancelled because it
// went through, the piece is gone and nobody else is charged.
//
// The record of what has sold is still the "SOLD — …" markers in Stripe (lib/stock.js). Holds
// live in the site's Redis database (Vercel → Storage). If that is ever unreachable, checkout
// carries on without holds: the Stripe check still applies, and the order email warns James if
// a piece was paid for twice.
//
// Repeatable pieces and vouchers never need a hold. Made-to-order basins aren't bought online.

import { stripe } from './release.js';
import { heldUnits, unitsLeft } from './stock.js';

export const HOLD_MINUTES = 10;
const KEEP_DAYS = 30; // an unresolved hold stays until someone checks its payment
const key = unit => `pp:hold:${unit}`;

async function redis(...command) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('No Redis database connected');
  const r = await fetch(url, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command), signal: AbortSignal.timeout(2500),
  });
  const data = await r.json();
  if (!r.ok || data.error) throw new Error(`Redis: ${data.error || r.status}`);
  return data.result;
}

// One hash per piece: payment → "how many:held until". Takes every hold, or none.
// ARGV: payment, held until, key lifetime, then (wanted, left) for each key.
// Returns [1], or [0, key number, payment, value, …] listing who holds what.
export const TAKE = `
local free, holders = 1, {0}
for i, k in ipairs(KEYS) do
  local want, left, others = tonumber(ARGV[2 + i * 2]), tonumber(ARGV[3 + i * 2]), 0
  local h = redis.call('HGETALL', k)
  for j = 1, #h, 2 do
    if h[j] ~= ARGV[1] then
      others = others + tonumber(string.match(h[j + 1], '^%d+'))
      holders[#holders + 1] = i; holders[#holders + 1] = h[j]; holders[#holders + 1] = h[j + 1]
    end
  end
  if others + want > left then free = 0 end
end
if free == 0 then return holders end
for i, k in ipairs(KEYS) do
  redis.call('HSET', k, ARGV[1], ARGV[2 + i * 2] .. ':' .. ARGV[2])
  redis.call('EXPIRE', k, ARGV[3])
end
return {1}`;

// Drops a payment's holds. With a value, only if the hold hasn't been renewed since it was read.
export const DROP = `
for _, k in ipairs(KEYS) do
  if ARGV[2] == '' or redis.call('HGET', k, ARGV[1]) == ARGV[2] then redis.call('HDEL', k, ARGV[1]) end
end
return 1`;

const take = (payment, wanted, left) => redis('EVAL', TAKE, String(wanted.size), ...[...wanted.keys()].map(key), payment,
  String(Date.now() + HOLD_MINUTES * 60000), String(KEEP_DAYS * 86400), ...[...wanted].flatMap(([u, n]) => [String(n), String(left.get(u))]));
const drop = (payment, units, value = '') => redis('EVAL', DROP, String(units.length), ...units.map(key), payment, value);

// Someone's hold ran out. True once it's certain their payment can't go through as well.
async function clearExpired(payment, unit, value) {
  if (payment.startsWith('pi_')) {
    const { status, data: pi } = await stripe(`payment_intents/${payment}`);
    if (status !== 404) {
      if (pi.error) throw new Error(pi.error.message);
      if (!/^requires_|^canceled$/.test(pi.status)) return false; // paid, or being processed
      if (pi.status !== 'canceled' && heldUnits(pi.metadata).has(unit)) {
        const { data } = await stripe(`payment_intents/${payment}/cancel`, { method: 'POST', params: { cancellation_reason: 'abandoned' } });
        if (data.error) return false;
        value = '';
      }
    }
  }
  await drop(payment, [unit], value);
  return true;
}

// Hold everything in this order. → { ok: true }, { sold: [units] } or { busy: [units] }.
// Throws only if Stripe can't say what's left.
export async function holdPieces(payment, metadata) {
  const wanted = heldUnits(metadata);
  if (!wanted.size) return { ok: true };
  const units = [...wanted.keys()];
  let busy = units;
  for (let tries = 0; tries < 4; tries++) {
    const left = await unitsLeft(units);
    const sold = units.filter(u => left.get(u) < wanted.get(u));
    if (sold.length) return { sold };

    let holders;
    try { holders = await take(payment, wanted, left); } catch (err) {
      console.error('Hold not taken, carrying on without it:', err.message);
      return { ok: true, unheld: true };
    }
    if (holders[0] === 1) {
      // A sale could have finished between counting and holding: count again now it's held.
      const now = await unitsLeft(units);
      if (units.every(u => now.get(u) >= left.get(u))) return { ok: true };
      await releaseHold(payment, units);
      continue;
    }

    const others = [];
    for (let i = 1; i < holders.length; i += 3) {
      const [n, until] = holders[i + 2].split(':').map(Number);
      others.push({ unit: units[holders[i] - 1], payment: holders[i + 1], value: holders[i + 2], n, until });
    }
    const held = u => others.filter(o => o.unit === u).reduce((sum, o) => sum + o.n, 0);
    busy = units.filter(u => held(u) + wanted.get(u) > left.get(u));
    let cleared = 0;
    for (const o of others.filter(o => busy.includes(o.unit) && o.until < Date.now())) {
      try { if (await clearExpired(o.payment, o.unit, o.value)) cleared++; } catch (err) { console.error('Expired hold not cleared:', err.message); }
    }
    if (!cleared) break;
  }
  return { busy };
}

// Let go: the order is recorded as sold, or didn't go ahead. Never throws.
export async function releaseHold(payment, units) {
  if (!units.length) return;
  try { await drop(payment, units); } catch (err) { console.error('Hold not released:', err.message); }
}
