import { escapeHtml } from '../lib/vouchers.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { name, email, phone, piece, stone, notes, imageBase64, imageMime } = req.body;

  if (!name || !email) return res.status(400).json({ error: 'Missing required fields' });

  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) return res.status(500).json({ error: 'Email not configured' });

  // Photos arrive already resized in the browser (photo-upload.js). Anything still over the
  // attachment cap is rejected outright rather than silently dropped, so the customer sees an
  // error instead of a "sent" message for a photo that never reached us.
  const MAX_IMAGE_B64 = 3000000;
  if (imageBase64 && (typeof imageBase64 !== 'string' || imageBase64.length >= MAX_IMAGE_B64)) {
    return res.status(413).json({ error: 'Photo too large' });
  }
  const attachments = [];
  if (imageBase64) {
    attachments.push({
      filename: /png/i.test(imageMime || '') ? 'room.png' : 'room.jpg',
      content: imageBase64,
    });
  }

  // Oversize photos never get this far (rejected with 413 above), so the email's Photo row
  // simply reflects whether the photo is actually attached.
  const photoStatus = attachments.length ? 'Attached ✓' : 'Not uploaded';

  // Everything below came from a public form, so it's escaped before going into an email.
  const e = {
    name: escapeHtml(name), email: escapeHtml(email), phone: escapeHtml(String(phone || '').trim().slice(0, 60)),
    piece: escapeHtml(piece), stone: escapeHtml(stone), notes: escapeHtml(notes).replace(/\n/g, '<br>'),
  };

  const html = `
    <h2 style="font-family:sans-serif;color:#141311;">New Enquiry</h2>
    <table style="font-family:sans-serif;font-size:14px;line-height:2;color:#444;">
      <tr><td style="padding-right:16px;color:#141311;font-weight:600;">Name</td><td>${e.name}</td></tr>
      <tr><td style="padding-right:16px;color:#141311;font-weight:600;">Email</td><td><a href="mailto:${e.email}">${e.email}</a></td></tr>
      <tr><td style="padding-right:16px;color:#141311;font-weight:600;">Phone</td><td>${e.phone ? `<a href="tel:${e.phone.replace(/[^\d+]/g, '')}">${e.phone}</a>` : 'Not given'}</td></tr>
      <tr><td style="padding-right:16px;color:#141311;font-weight:600;">Piece</td><td>${e.piece}</td></tr>
      ${stone ? `<tr><td style="padding-right:16px;color:#141311;font-weight:600;">Stone</td><td>${e.stone}</td></tr>` : ''}
      ${notes ? `<tr><td style="padding-right:16px;color:#141311;font-weight:600;">Notes</td><td>${e.notes}</td></tr>` : ''}
      <tr><td style="padding-right:16px;color:#141311;font-weight:600;">Photo</td><td>${photoStatus}</td></tr>
    </table>
    <p style="font-family:sans-serif;font-size:12px;color:#6A6358;margin-top:24px;">Reply directly to this email to respond to ${e.name}.</p>
  `;

  try {
    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${resendKey}`,
      },
      body: JSON.stringify({
        from: 'Prime Piece <james@primepiece.co.nz>',
        to: ['james@primepiece.co.nz'],
        reply_to: email,
        subject: `Enquiry — ${name}${piece && piece !== 'Get in touch' ? ' · ' + piece : ''}`,
        html,
        attachments,
      }),
    });

    const emailData = await emailRes.json();
    if (!emailRes.ok || emailData.error) {
      console.error('Resend error:', JSON.stringify(emailData));
      return res.status(500).json({ error: emailData.message || emailData.error || 'Failed to send email' });
    }

    // Auto-reply to customer
    const replyHtml = `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#141311;">
        <div style="background:#141311;padding:28px 32px;margin-bottom:24px;">
          <div style="font-family:Georgia,'Times New Roman',serif;font-size:18px;letter-spacing:0.32em;color:#F5F1EA;margin-bottom:12px;">PRIME PIECE</div>
          <div style="color:#fff;font-size:22px;font-weight:300;letter-spacing:0.04em;">Thanks, ${e.name}.</div>
        </div>
        <div style="padding:0 32px 32px;">
          <p style="font-size:14px;line-height:1.75;color:#444;margin-bottom:18px;">Your message has come through — James will be in touch personally within 24 hours.</p>
          <p style="font-size:14px;line-height:1.75;color:#444;margin-bottom:18px;">In the meantime, take a look at the full gallery to see more of the collection:</p>
          <a href="https://www.primepiece.co.nz/gallery.html" style="display:inline-block;padding:12px 24px;background:#141311;color:#fff;text-decoration:none;font-size:12px;letter-spacing:0.22em;text-transform:uppercase;border-radius:1px;margin-bottom:28px;">View the Gallery →</a>
          <p style="font-size:13px;color:#6A6358;line-height:1.6;border-top:1px solid #eee;padding-top:20px;margin-top:8px;">For anything urgent, text James directly: <a href="tel:0211466990" style="color:#141311;">021 146 6990</a><br>Or reply to this email — it goes straight to him.</p>
          <p style="font-size:12px;color:#6A6358;margin-top:16px;">Prime Piece · Wairau Valley, Auckland NZ · <a href="https://www.primepiece.co.nz" style="color:#6A6358;">primepiece.co.nz</a></p>
        </div>
      </div>
    `;

    // Send auto-reply (awaited so Vercel doesn't freeze the function before it sends;
    // .catch keeps a failure here from failing the main request)
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${resendKey}` },
      body: JSON.stringify({
        from: 'James at Prime Piece <james@primepiece.co.nz>',
        to: [email],
        subject: `Got your message, ${name} — Prime Piece`,
        html: replyHtml,
      }),
    }).catch(err => console.error('Auto-reply error:', err));

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('Enquire error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
}
