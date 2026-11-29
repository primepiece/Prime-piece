export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { name, email, phone, piece, stone, notes, imageBase64, imageMime } = req.body;
  // Everything below is typed by the customer and goes into HTML email, so escape it.
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
      filename: /design studio/i.test(piece || '') ? 'design.jpg' : /png/i.test(imageMime || '') ? 'room.png' : 'room.jpg',
      content: imageBase64,
    });
  }

  // Oversize photos never get this far (rejected with 413 above), so the email's Photo row
  // simply reflects whether the photo is actually attached.
  const photoStatus = attachments.length ? 'Attached ✓' : 'Not uploaded';

  const html = `
    <h2 style="font-family:sans-serif;color:#2c2a26;">New Enquiry</h2>
    <table style="font-family:sans-serif;font-size:14px;line-height:2;color:#444;">
      <tr><td style="padding-right:16px;color:#7BA5A8;font-weight:600;">Name</td><td>${esc(name)}</td></tr>
      <tr><td style="padding-right:16px;color:#7BA5A8;font-weight:600;">Email</td><td><a href="mailto:${esc(email)}">${esc(email)}</a></td></tr>
      ${phone ? `<tr><td style="padding-right:16px;color:#7BA5A8;font-weight:600;">Phone</td><td><a href="tel:${esc(phone)}">${esc(phone)}</a></td></tr>` : ''}
      <tr><td style="padding-right:16px;color:#7BA5A8;font-weight:600;">Piece</td><td>${esc(piece)}</td></tr>
      ${stone ? `<tr><td style="padding-right:16px;color:#7BA5A8;font-weight:600;">Stone</td><td>${esc(stone)}</td></tr>` : ''}
      ${notes ? `<tr><td style="padding-right:16px;color:#7BA5A8;font-weight:600;vertical-align:top;">Notes</td><td style="line-height:1.6;">${esc(notes).replace(/\n/g, '<br>')}</td></tr>` : ''}
      <tr><td style="padding-right:16px;color:#7BA5A8;font-weight:600;">Photo</td><td>${photoStatus}</td></tr>
    </table>
    <p style="font-family:sans-serif;font-size:12px;color:#999;margin-top:24px;">Reply directly to this email to respond to ${esc(name)}.</p>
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
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#2c2a26;">
        <div style="background:#2c2a26;padding:28px 32px;margin-bottom:24px;">
          <div style="color:#C9A96E;font-size:11px;letter-spacing:0.28em;text-transform:uppercase;margin-bottom:4px;">Prime Piece</div>
          <div style="color:#fff;font-size:22px;font-weight:300;letter-spacing:0.04em;">Thanks, ${esc(name)}.</div>
        </div>
        <div style="padding:0 32px 32px;">
          <p style="font-size:14px;line-height:1.75;color:#444;margin-bottom:18px;">Your message has come through — James will be in touch personally within 24 hours.</p>
          <p style="font-size:14px;line-height:1.75;color:#444;margin-bottom:18px;">In the meantime, take a look at the full gallery to see more of the collection:</p>
          <a href="https://www.primepiece.co.nz/gallery.html" style="display:inline-block;padding:12px 24px;background:#7BA5A8;color:#fff;text-decoration:none;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;border-radius:1px;margin-bottom:28px;">View the Gallery →</a>
          <p style="font-size:13px;color:#888;line-height:1.6;border-top:1px solid #eee;padding-top:20px;margin-top:8px;">For anything urgent, text James directly: <a href="tel:0211466990" style="color:#7BA5A8;">021 146 6990</a><br>Or reply to this email — it goes straight to him.</p>
          <p style="font-size:12px;color:#bbb;margin-top:16px;">Prime Piece · Wairau Valley, Auckland NZ · <a href="https://www.primepiece.co.nz" style="color:#bbb;">primepiece.co.nz</a></p>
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
