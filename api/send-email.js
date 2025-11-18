"use strict";

/*
  Serverless handler for Vercel / Netlify.
  - Reads template from api/contact_email.html (if present)
  - Sends email via Resend (API key in RESEND_API_KEY)
  - Uses CONTACT_RECIPIENT and optional SEND_FROM env vars
  - Sets CORS headers for specified origins and handles preflight
*/

const fs = require('fs');
const path = require('path');

// Load local .env for testing when available (optional)
if (process.env.NODE_ENV !== 'production') {
  try { require('dotenv').config(); } catch (e) { /* dotenv optional */ }
}

// Use global fetch if available (Vercel), otherwise try node-fetch
let fetchFn = global.fetch;
if (!fetchFn) {
  try { fetchFn = require('node-fetch'); } catch (e) { /* node-fetch optional */ }
}

async function handler(req, res) {
  // Allowed origins — add your exact GitHub Pages/custom domain(s) here
  const allowedOrigins = [
    'https://vortyxtech.online',
    'https://www.vortyxtech.online',
    'https://your-username.github.io', // replace if needed
    'http://localhost:3000',           // vercel dev
    'http://127.0.0.1:3004',           // local preview you used
    'http://localhost:8000'            // static server
  ];

  const originHeader = req.headers.origin || (req.headers.referer ? new URL(req.headers.referer).origin : null);
  const origin = originHeader && allowedOrigins.includes(originHeader) ? originHeader : null;

  // Always set CORS headers early so preflight receives them
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'null');
  }
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS, POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  res.setHeader('Access-Control-Max-Age', '600');

  // Preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Parse body (works in Vercel and other runtimes)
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
    } catch (err) {
      body = {};
    }
  }

  const { firstName, lastName, email, company, message, pageUrl } = body || {};

  if (!firstName || !email || !message) {
    return res.status(400).json({ error: 'Missing required fields: firstName, email, message' });
  }

  const API_KEY = process.env.RESEND_API_KEY;
  const RECIPIENT = process.env.CONTACT_RECIPIENT;
  const SENDER = process.env.SEND_FROM || `noreply@${(new URL(origin || 'https://vortyxtech.online')).hostname}`;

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

    const escape = (v) => (v ? String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : '');

    const html = (htmlTemplate
      ? htmlTemplate
          .replace(/{{firstName}}/g, escape(firstName))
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

    const payload = {
      from: SENDER,
      to: RECIPIENT,
      subject: `New contact — ${escape(firstName)}${lastName ? ' ' + escape(lastName) : ''}`.trim(),
      html
    };

    if (!fetchFn) {
      console.error('No fetch available in runtime and node-fetch not installed');
      return res.status(500).json({ error: 'Server missing fetch implementation' });
    }

    const r = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!r.ok) {
      const text = await r.text().catch(() => '');
      console.error('Resend API error', r.status, text);
      return res.status(502).json({ ok: false, error: 'Failed to send email' });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
}

// Export for CommonJS (Vercel supports both; using CommonJS ensures compatibility)
module.exports = handler;
