// Serverless function to send a contact email via Resend API
// Place this file at /api/send-email for Vercel/Netlify serverless platforms

'use strict';

const path = require('path');
const fs = require('fs');

export default async function handler(req, res) {
  // Allowed origins: add your GitHub Pages origin or custom domain here
  const allowedOrigins = [
    'https://your-username.github.io',   // <-- replace with your GitHub Pages origin
    'https://vortyxtech.online',
    'https://www.vortyxtech.online',
    'http://localhost:3000',             // vercel dev
    'http://localhost:8000'              // local static server
  ];

  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    // restrict unknown origins
    res.setHeader('Access-Control-Allow-Origin', 'null');
  }
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS, POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight OPTIONS
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Only accept POST
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Ensure body available across runtimes
  let body = req.body;
  if (!body) {
    try {
      const raw = await new Promise((resolve, reject) => {
        let data = '';
        req.on('data', (chunk) => (data += chunk));
        req.on('end', () => resolve(data));
        req.on('error', reject);
      });
      body = raw ? JSON.parse(raw) : {};
    } catch (e) {
      body = {};
    }
  }

  const { firstName, lastName, email, company, message, pageUrl } = body || {};

  if (!firstName || !email || !message) {
    return res.status(400).json({ error: 'Missing required fields: firstName, email, message' });
  }

  const API_KEY = process.env.RESEND_API_KEY;
  const RECIPIENT = process.env.CONTACT_RECIPIENT;
  const SENDER = process.env.SEND_FROM || 'noreply@vortyxtech.ai';

  if (!API_KEY) return res.status(500).json({ error: 'RESEND_API_KEY is not set in environment' });
  if (!RECIPIENT) return res.status(500).json({ error: 'CONTACT_RECIPIENT is not set in environment' });

  try {
    // Load template from api/contact_email.html (you moved it into api/)
    let htmlTemplate = null;
    try {
      const templatePath = path.resolve(process.cwd(), 'api', 'contact_email.html');
      if (fs.existsSync(templatePath)) htmlTemplate = fs.readFileSync(templatePath, 'utf8');
    } catch (err) {
      htmlTemplate = null;
    }

    const escape = (v) => (v ? String(v).replace(/</g, '&lt;').replace(/>/g, '&gt;') : '');

    const html = (htmlTemplate ?
      htmlTemplate.replace(/{{firstName}}/g, escape(firstName))
                  .replace(/{{lastName}}/g, escape(lastName || ''))
                  .replace(/{{email}}/g, escape(email))
                  .replace(/{{company}}/g, escape(company || ''))
                  .replace(/{{message}}/g, escape(message))
                  .replace(/{{pageUrl}}/g, escape(pageUrl || 'website'))
      : `
      <div style="font-family: Inter, system-ui, -apple-system; color: #111; padding: 18px;">
        <h2>New contact: ${escape(firstName)} ${escape(lastName || '')}</h2>
        <p><strong>Email:</strong> ${escape(email)}</p>
        <p><strong>Company:</strong> ${escape(company || '')}</p>
        <p><strong>Message:</strong></p>
        <div style="white-space:pre-wrap; border-left: 3px solid #eee; padding-left: 12px; margin-top: 8px;">${escape(message)}</div>
        <p style="margin-top:8px; color:#666; font-size:12px;">Page: ${escape(pageUrl || 'website')}</p>
      </div>
    `);

    // Send email via Resend
    const payload = {
      from: SENDER,
      to: RECIPIENT,
      subject: `New contact — ${escape(firstName)}${lastName ? ' ' + escape(lastName) : ''}`.trim(),
      html
    };

    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!r.ok) {
      const text = await r.text();
      console.error('Resend API error', r.status, text);
      return res.status(502).json({ ok: false, error: 'Failed to send email' });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
};
