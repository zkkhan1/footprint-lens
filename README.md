# Footprint Lens

An Antigravity-inspired studio web app for inspecting **public digital footprints** and performing **100% local personal privacy self-audits**.

## Features

- **Smart Omnibar Input**: Auto-detects emails, phone numbers, `@handles`, prefixed handles (`ig:user`, `li:user`, `snap:user`), and LinkedIn / Instagram / Snapchat URLs.
- **Email Exposure Signals**: MX mail-provider detection, SPF/DMARC domain checks, disposable-domain detection, Gravatar profile lookup, public GitHub email lookup, and optional Have I Been Pwned v3 integration.
- **Phone Number Metadata**: Offline E.164 normalization, country/region code, and line-type classification using `libphonenumber-js`.
- **Open Platform Presence + Manual Links**: Checks public APIs/endpoints (GitHub, GitLab, DEV.to, Hacker News, Reddit, Keybase, npm) and generates direct manual-check links for LinkedIn, Instagram, Snapchat, and web search (without login-bypass scraping).
- **Personal Privacy Self-Audit**: Drag-and-drop JSON/CSV data exports from Instagram, LinkedIn, Snapchat, or Google Takeout. Parsed 100% locally in your browser with one-click live scan pivots and a privacy hardening checklist.
- **Report Export**: Download scan or self-audit results as Markdown or JSON.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Optional Breach Check Key

Copy `.env.example` to `.env.local` and set `HIBP_API_KEY`, or paste a key temporarily in the in-app **Settings** drawer.

## Verification

```bash
npm test
npm run build
```
