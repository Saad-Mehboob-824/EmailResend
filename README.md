# EmailResend — serverless contact handler

This repository contains a Vercel-compatible serverless function that forwards contact form submissions to Resend.

Files of interest:

- `api/send-email.js` — serverless handler (CommonJS)
- `api/contact_email.html` — optional HTML template used for email body

Environment variables (set in Vercel Project Settings or locally):

- `RESEND_API_KEY` — required, your Resend API key
- `CONTACT_RECIPIENT` — required, recipient email address
- `SEND_FROM` — optional, override the From address

Local testing:

1. Install dependencies:

```powershell
npm install
```

2. Start local Vercel dev (recommended):

```powershell
npx vercel dev
```

Then POST to `http://localhost:3000/api/send-email`.

Quick PowerShell test (replace `<URL>` for deployed URL):

```powershell
$body = @{ firstName = 'Test'; email = 'test@example.com'; message = 'Hello'; company = 'ACME'; pageUrl = 'https://example.com' }
Invoke-RestMethod -Uri 'https://<URL>/api/send-email' -Method Post -Body ($body | ConvertTo-Json) -ContentType 'application/json' -Headers @{ Origin = 'http://localhost:3000' }
```

Or using `curl`:

```bash
curl -X POST "https://<URL>/api/send-email" -H "Content-Type: application/json" -H "Origin: http://localhost:3000" -d '{"firstName":"Test","email":"test@example.com","message":"Hello"}'
```

Notes:

- Keep `api/` as the directory for serverless functions; Vercel exposes files there under `/api/*`.
- Ensure environment variables are configured in Vercel (Production & Preview as needed).
