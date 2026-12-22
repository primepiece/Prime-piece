// Unsubscribe links for marketing emails (welcome, waitlists).
//
// Each link carries the person's address and a signature, so nobody can unsubscribe someone else.
// Opening the link shows a page with one button; pressing it unsubscribes. (Mail scanners open
// links automatically, so opening alone does nothing.) Gmail and Apple Mail's own Unsubscribe
// button posts to the same address through the List-Unsubscribe headers.
//
// The signature uses UNSUBSCRIBE_SECRET if it's set, otherwise the Klaviyo key. Set
// UNSUBSCRIBE_SECRET in Vercel so links in old emails keep working when the Klaviyo key changes.
//
// Lives outside /api so it isn't deployed as its own serverless function (Hobby plan limit).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { escapeHtml, sendEmail } from './vouchers.js';

const secret = () => process.env.UNSUBSCRIBE_SECRET || process.env.KLAVIYO_API_KEY || '';
const sign = email => createHmac('sha256', secret()).update(`unsubscribe:${email}`).digest('base64url').slice(0, 32);
const site = () => process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_BRANCH_URL
  ? `https://${process.env.VERCEL_BRANCH_URL}` : 'https://www.primepiece.co.nz';

export function unsubscribeUrl(email) {
  const e = String(email).trim().toLowerCase();
  return `${site()}/api/subscribe?unsubscribe=${Buffer.from(e).toString('base64url')}.${sign(e)}`;
}
export const unsubscribeHeaders = email => ({
  'List-Unsubscribe': `<${unsubscribeUrl(email)}>, <mailto:james@primepiece.co.nz?subject=unsubscribe>`,
  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
});

function readToken(token) {
  const [data, sig = ''] = String(token || '').split('.');
  const email = Buffer.from(data || '', 'base64url').toString('utf8');
  if (!secret() || !/^[^\s@]+@[^\s@]+$/.test(email)) return null;
  const want = Buffer.from(sign(email)), got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? email : null;
}

// Turns off all Klaviyo marketing email for this address (no list given, so it covers every list).
async function klaviyoUnsubscribe(email) {
  if (!process.env.KLAVIYO_API_KEY) return false;
  try {
    const r = await fetch('https://a.klaviyo.com/api/profile-subscription-bulk-delete-jobs/', {
      method: 'POST',
      headers: { Authorization: `Klaviyo-API-Key ${process.env.KLAVIYO_API_KEY}`, 'Content-Type': 'application/json', revision: '2024-10-15' },
      body: JSON.stringify({ data: { type: 'profile-subscription-bulk-delete-job', attributes: { profiles: { data: [
        { type: 'profile', attributes: { email, subscriptions: { email: { marketing: { consent: 'UNSUBSCRIBED' } } } } },
      ] } } } }),
    });
    if (!r.ok) console.error('Klaviyo unsubscribe error:', r.status, await r.text().catch(() => ''));
    return r.ok;
  } catch (err) { console.error('Klaviyo unsubscribe error:', err); return false; }
}

const page = (title, body) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title} | Prime Piece</title>
<link rel="icon" type="image/png" href="/logo.png"><link rel="stylesheet" href="/fonts/fonts.css"><style>
body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:#F5F1EA;color:#141311;font:400 17px/1.6 'Inter Tight',sans-serif}
.mark{padding:32px 24px;font:400 20px/1 'Cormorant Garamond',serif;letter-spacing:.35em;color:inherit;text-decoration:none}
main{margin:auto;max-width:30em;padding:24px 24px 18vh}h1{margin:0 0 16px;font:400 44px/1.05 'Cormorant Garamond',serif;letter-spacing:-.015em}p{margin:0 0 26px;color:#4B463E;overflow-wrap:anywhere}
button{min-height:52px;padding:0 30px;border:1px solid #141311;border-radius:0;background:#141311;color:#F5F1EA;font:500 15px 'Inter Tight',sans-serif;cursor:pointer}button:hover{background:transparent;color:#141311}main a{color:inherit}</style></head>
<body><a class="mark" href="/">PRIME PIECE</a><main>${body}</main></body></html>`;

export async function handleUnsubscribe(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const send = (code, title, body) => res.status(code).send(page(title, body));
  const email = readToken(req.query.unsubscribe);
  if (!email) return send(400, 'Unsubscribe', '<h1>This link isn&rsquo;t complete.</h1><p>Open it again from your email, or write to <a href="mailto:james@primepiece.co.nz?subject=unsubscribe">james@primepiece.co.nz</a> and we&rsquo;ll take you off the list.</p>');
  if (req.method !== 'POST') return send(200, 'Unsubscribe', `<h1>Leave the list?</h1><p>We&rsquo;ll stop sending news and early access to ${escapeHtml(email)}. You&rsquo;ll still get emails about any order you place.</p><form method="post"><button type="submit">Unsubscribe</button></form>`);
  if (!(await klaviyoUnsubscribe(email))) {
    await sendEmail({ to: 'james@primepiece.co.nz', subject: `Unsubscribe by hand: ${email}`, html: `<p style="font-family:sans-serif;font-size:15px;">${escapeHtml(email)} pressed Unsubscribe, but Klaviyo didn&rsquo;t accept the request. Please unsubscribe them in Klaviyo within 5 working days.</p>` });
  }
  return send(200, 'Unsubscribed', '<h1>You&rsquo;re off the list.</h1><p>You won&rsquo;t get any more news from us. If that was a mistake, you can sign up again at the bottom of any page on <a href="/">our site</a>.</p>');
}
