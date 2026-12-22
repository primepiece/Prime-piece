import { escapeHtml } from '../lib/vouchers.js';
import { handleUnsubscribe, unsubscribeHeaders, unsubscribeUrl } from '../lib/unsubscribe.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  // /api/subscribe?unsubscribe=… — the link in our marketing emails (lib/unsubscribe.js).
  if (req.query && req.query.unsubscribe !== undefined) return handleUnsubscribe(req, res);
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { email, name, source, ref } = req.body;
  if (typeof email !== 'string' || !/^[^\s@<>"]+@[^\s@<>"]+$/.test(email.trim())) return res.status(400).json({ error: 'Email required' });

  // Every real signup form on the site passes an explicit source (see the
  // fetch('/api/subscribe') calls across index.html, boards.html, cart.js,
  // etc.) — there is no legitimate path that omits it. A request with no
  // source, or one outside this list, isn't coming from the site itself;
  // it's a direct hit on this endpoint (bot/script), so reject it before it
  // reaches Klaviyo or sends anyone an email.
  const KNOWN_SOURCES = new Set(['Footer Signup', 'Homepage Welcome', 'Cart Drawer', 'basin-collection-teaser', 'christmas-release']);
  if (!KNOWN_SOURCES.has(source)) {
    return res.status(400).json({ error: 'Invalid source' });
  }

  // Campaign attribution (e.g. ?ref=simone) — purely informational, never
  // changes which branch below runs, so it can't reopen the discount-email
  // or waitlist paths by accident.
  const campaignRef = typeof ref === 'string' ? ref.slice(0, 60) : undefined;

  const klaviyoKey = process.env.KLAVIYO_API_KEY;
  const listId = process.env.KLAVIYO_LIST_ID;
  const resendKey = process.env.RESEND_API_KEY;
  const firstName = escapeHtml(String(name || '').split(' ')[0]) || 'there';
  const isBasinWaitlist = source === 'basin-collection-teaser';
  const isReleaseWaitlist = source === 'christmas-release';
  const isCartDrawer = source === 'Cart Drawer';

  // Klaviyo is best-effort — a Klaviyo outage or misconfiguration must never
  // cause a lead to be lost. James's notification email below is the
  // guaranteed capture path.
  let klaviyoOk = false;
  if (klaviyoKey && listId) {
    try {
      const profileRes = await fetch('https://a.klaviyo.com/api/profiles/', {
        method: 'POST',
        headers: {
          'Authorization': `Klaviyo-API-Key ${klaviyoKey}`,
          'Content-Type': 'application/json',
          'revision': '2023-12-15',
        },
        body: JSON.stringify({
          data: {
            type: 'profile',
            attributes: { email, first_name: name || '', properties: campaignRef ? { source, ref: campaignRef } : { source } },
          },
        }),
      });

      let profileId;
      if (profileRes.status === 201) {
        profileId = (await profileRes.json()).data.id;
      } else if (profileRes.status === 409) {
        const profileData = await profileRes.json();
        profileId = profileData.errors?.[0]?.meta?.duplicate_profile_id;
      } else {
        console.error('Klaviyo profile error:', JSON.stringify(await profileRes.json().catch(() => ({}))));
      }

      if (profileId) {
        const listRes = await fetch(`https://a.klaviyo.com/api/lists/${listId}/relationships/profiles/`, {
          method: 'POST',
          headers: {
            'Authorization': `Klaviyo-API-Key ${klaviyoKey}`,
            'Content-Type': 'application/json',
            'revision': '2023-12-15',
          },
          body: JSON.stringify({ data: [{ type: 'profile', id: profileId }] }),
        });
        // 204 = already on list (idempotent success), 2xx = added
        klaviyoOk = listRes.ok || listRes.status === 204;
        if (!klaviyoOk) console.error('Klaviyo list error:', JSON.stringify(await listRes.json().catch(() => ({}))));
      }
    } catch (err) {
      console.error('Klaviyo error:', err);
    }
  } else {
    console.error('Klaviyo env vars missing');
  }

  // Instant notification to James — this is the guaranteed capture path.
  // Runs regardless of whether Klaviyo succeeded, so a subscriber is never
  // silently lost.
  let notifyOk = false;
  if (resendKey) {
    try {
      const notifyRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${resendKey}` },
        body: JSON.stringify({
          from: 'Prime Piece <james@primepiece.co.nz>',
          to: ['james@primepiece.co.nz'],
          reply_to: email,
          subject: `New subscriber — ${email}${isBasinWaitlist ? ' · Basin Waitlist' : ''}${isReleaseWaitlist ? ' · Christmas Release first look' : ''}`,
          html: `
            <div style="font-family:sans-serif;font-size:14px;line-height:2;color:#444;max-width:480px;">
              <div style="background:#141311;padding:20px 28px;margin-bottom:24px;">
                <div style="font-family:Georgia,'Times New Roman',serif;font-size:18px;letter-spacing:0.32em;color:#F5F1EA;margin-bottom:12px;">PRIME PIECE</div><div style="color:#CFC8BB;font-size:13px;">New Subscriber</div>
                <div style="color:#fff;font-size:18px;font-weight:300;">${escapeHtml(email)}</div>
              </div>
              <table style="font-size:14px;line-height:2;color:#444;width:100%;">
                <tr><td style="padding-right:16px;color:#141311;font-weight:600;white-space:nowrap;">Email</td><td><a href="mailto:${email}">${email}</a></td></tr>
                ${name ? `<tr><td style="padding-right:16px;color:#141311;font-weight:600;white-space:nowrap;">Name</td><td>${escapeHtml(name)}</td></tr>` : ''}
                <tr><td style="padding-right:16px;color:#141311;font-weight:600;white-space:nowrap;">Source</td><td>${source}</td></tr>
                <tr><td style="padding-right:16px;color:#141311;font-weight:600;white-space:nowrap;">Klaviyo</td><td>${klaviyoOk ? 'Added ✓' : 'Not added — check KLAVIYO_API_KEY / KLAVIYO_LIST_ID'}</td></tr>
              </table>
            </div>`,
        }),
      });
      notifyOk = notifyRes.ok;
      if (!notifyOk) console.error('Notify email error:', JSON.stringify(await notifyRes.json().catch(() => ({}))));
    } catch (err) {
      console.error('Notify email error:', err);
    }

    // Customer-facing confirmation email — fire and forget. Styled to match
    // the Klaviyo abandoned-checkout email's template (same cream page,
    // same eyebrow/serif-headline/footer system) so every automated email
    // a customer gets from us feels like one consistent brand.
    const emailHeader = `
      <tr>
        <td style="padding-bottom:40px;border-bottom:1px solid rgba(44,42,38,0.12);">
          <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:20px;letter-spacing:0.32em;color:#141311;">PRIME PIECE</p>
        </td>
      </tr>`;
    const emailFooter = `
      <tr>
        <td style="padding-top:32px;">
          <p style="margin:0 0 4px;font-size:12px;color:#6A6358;line-height:1.7;">Prime Piece, Auckland</p>
          <p style="margin:0;font-size:12px;color:#6A6358;line-height:1.7;"><a href="https://primepiece.co.nz" style="color:#6A6358;">primepiece.co.nz</a> &middot; <a href="${unsubscribeUrl(email)}" style="color:#6A6358;">Unsubscribe</a></p>
        </td>
      </tr>`;

    const emailPayload = isReleaseWaitlist ? {
      from: 'James at Prime Piece <james@primepiece.co.nz>',
      to: [email],
      subject: "You're on the first-look list — Christmas Release",
      html: `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><meta content="width=device-width, initial-scale=1.0" name="viewport"/><title>You're on the first-look list</title></head>
<body style="margin:0;padding:0;background:#F5F1EA;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<table border="0" cellpadding="0" cellspacing="0" style="background:#F5F1EA;" width="100%"><tr><td align="center" style="padding:40px 16px;">
<table border="0" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;" width="560">
${emailHeader}
<tr><td style="padding:40px 0 24px;">
  <p style="margin:0 0 12px;font-size:12px;letter-spacing:0.32em;text-transform:uppercase;color:#141311;font-weight:500;">Christmas Release 2026</p>
  <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:32px;font-weight:400;color:#141311;line-height:1.2;">You're on the list, ${firstName}.</h1>
  <p style="margin:16px 0 0;font-size:14px;line-height:1.8;color:#554F45;">Three natural stone grazing boards — burgundy red, deep green, and white with grey veining. One of each, never repeated.</p>
  <p style="margin:16px 0 0;font-size:14px;line-height:1.8;color:#554F45;">They go on sale <strong>Sunday 15 November at 7pm</strong>. You'll get the link on <strong>Saturday 14 November at 7pm</strong>, 24 hours before anyone else.</p>
</td></tr>
<tr><td style="padding-bottom:40px;border-bottom:1px solid rgba(44,42,38,0.12);">
  <p style="margin:0;font-size:13px;line-height:1.9;color:#554F45;">Each board is cut and finished by hand in our Wairau Valley workshop. Questions? Reply to this email or call James on <a href="tel:0211466990" style="color:#141311;text-decoration:none;">021 146 6990</a>.</p>
</td></tr>
${emailFooter}
</table>
</td></tr></table>
</body></html>`,
    } : isBasinWaitlist ? {
      from: 'James at Prime Piece <james@primepiece.co.nz>',
      to: [email],
      subject: "You're on the list — Prime Piece Stone Basins",
      html: `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><meta content="width=device-width, initial-scale=1.0" name="viewport"/><title>You're on the list</title></head>
<body style="margin:0;padding:0;background:#F5F1EA;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<table border="0" cellpadding="0" cellspacing="0" style="background:#F5F1EA;" width="100%"><tr><td align="center" style="padding:40px 16px;">
<table border="0" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;" width="560">
${emailHeader}
<tr><td style="padding:40px 0 24px;">
  <p style="margin:0 0 12px;font-size:12px;letter-spacing:0.32em;text-transform:uppercase;color:#141311;font-weight:500;">Basin waitlist</p>
  <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:32px;font-weight:400;color:#141311;line-height:1.2;">You're on the list, ${firstName}.</h1>
  <p style="margin:16px 0 0;font-size:14px;line-height:1.8;color:#554F45;">Our natural stone vessel basin collection launches on <strong>14 September 2026</strong>. You'll hear from us first — before anyone else gets access.</p>
</td></tr>
<tr><td style="padding-bottom:40px;border-bottom:1px solid rgba(44,42,38,0.12);">
  <p style="margin:0;font-size:13px;line-height:1.9;color:#554F45;">The collection is internationally sourced, and each basin&rsquo;s material is named on its page. Most are made to order, and we confirm the lead time in writing before you pay a deposit. Questions? Reply to this email or call James directly on <a href="tel:0211466990" style="color:#141311;text-decoration:none;">021 146 6990</a>.</p>
</td></tr>
${emailFooter}
</table>
</td></tr></table>
</body></html>`,
    } : {
      from: 'James at Prime Piece <james@primepiece.co.nz>',
      to: [email],
      bcc: ['james@primepiece.co.nz'],
      reply_to: 'james@primepiece.co.nz',
      subject: 'You\u2019re on the list',
      html: welcomeEmailHtml(unsubscribeUrl(email)),
    };

    // Awaited, not fire-and-forget: on Vercel the function can be frozen as
    // soon as the response is sent, which silently dropped this email.
    // Cart Drawer signups skip this entirely — no welcome email promised there,
    // so none is sent. James's notification above already captured the lead.
    if (!isCartDrawer) {
      try {
        const confirmRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${resendKey}` },
          body: JSON.stringify({ ...emailPayload, headers: unsubscribeHeaders(email) }),
        });
        if (!confirmRes.ok) console.error('Confirmation email error:', JSON.stringify(await confirmRes.json().catch(() => ({}))));
      } catch (err) {
        console.error('Confirmation email error:', err);
      }
    }
  } else {
    console.error('Resend env var missing — no notification or confirmation email sent');
  }

  if (!klaviyoOk && !notifyOk) {
    // Both capture paths failed — this lead genuinely was not recorded anywhere.
    return res.status(500).json({ success: false, error: 'Subscription failed — please try again or contact us directly' });
  }

  return res.status(200).json({ success: true });
}

// The welcome email: early access to new work, no discount. Nothing the visitor typed goes into it.
export function welcomeEmailHtml(unsubscribe) {
  const site = 'https://www.primepiece.co.nz';
  const sans = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;";
  const text = `${sans}font-size:16px;line-height:1.65;color:#4B463E;`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>You&rsquo;re on the list</title></head>
<body style="margin:0;padding:0;background:#F5F1EA;">
<div style="display:none;max-height:0;overflow:hidden;">New pieces and collections, before they&rsquo;re announced.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F5F1EA;"><tr><td align="center" style="padding:36px 20px 44px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
  <tr><td style="padding-bottom:28px;font-family:Georgia,'Times New Roman',serif;font-size:20px;letter-spacing:0.32em;color:#141311;">PRIME PIECE</td></tr>
  <tr><td style="line-height:0;"><img src="${site}/home/email-lunar.jpg" width="560" alt="Lunar River, a solid marble bedside table" style="display:block;width:100%;height:auto;border:0;"></td></tr>
  <tr><td style="padding:34px 0 0;">
    <h1 style="margin:0 0 18px;font-family:Georgia,'Times New Roman',serif;font-size:36px;line-height:1.12;font-weight:400;color:#141311;">You&rsquo;ll see it first.</h1>
    <p style="margin:0 0 16px;${text}">Thank you for joining us. When there&rsquo;s a new piece or a new collection, you&rsquo;ll hear about it before it&rsquo;s announced.</p>
    <p style="margin:0 0 28px;${text}">Some of what we offer is crafted here in Auckland. Some comes from collections we source carefully from makers overseas. Every piece is chosen for its material, its character and how it will live in a room, and each listing tells you what it&rsquo;s made of.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:#141311;"><a href="${site}/gallery.html" style="display:inline-block;padding:17px 30px;${sans}font-size:15px;color:#F5F1EA;text-decoration:none;">Explore the collection</a></td></tr></table>
    <p style="margin:30px 0 0;${text}">If you have a room in mind already, reply to this email. It comes straight to me.</p>
    <p style="margin:18px 0 0;${text}">James Hopwood<br>Founder, Prime Piece</p>
  </td></tr>
  <tr><td style="padding-top:36px;"><div style="border-top:1px solid #D5CEC1;padding-top:18px;${sans}font-size:13px;line-height:1.7;color:#6A6358;">Prime Piece, 209B Archers Road, Wairau Valley, Auckland<br>You&rsquo;re receiving this because you signed up at primepiece.co.nz. <a href="${unsubscribe}" style="color:#6A6358;">Unsubscribe</a></div></td></tr>
</table></td></tr></table>
</body></html>`;
}
