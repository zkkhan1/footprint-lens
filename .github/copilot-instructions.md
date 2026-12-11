# GitHub Copilot Instructions for Footprint Lens

## Project Overview
Footprint Lens is a Next.js (App Router) + TypeScript + Tailwind CSS application for:
1. **Public Digital Footprint Scanning** (`POST /api/scan`): Accepts an email, phone number, username, or LinkedIn/Instagram/Snapchat URL/handle, normalizes it, and inspects public/API-backed exposure signals.
2. **Personal Privacy Self-Audit** (`src/lib/export-analyzer.ts`): Parses user-exported JSON/CSV/TXT archives 100% client-side in the browser without uploading files to a backend.

## Architecture & Key Files
- `src/lib/footprint-types.ts`: Shared TypeScript contracts for live scans and self-audits.
- `src/lib/input-parser.ts`: Auto-classifies emails, phone numbers, prefixed handles (`ig:`, `li:`, `snap:`), URLs, and plain handles.
- `src/lib/phone-check.ts`: ITU-T E.164 validation & line-type metadata via `libphonenumber-js/max`.
- `src/lib/public-checks.ts`: Server-side public API/DNS checks (`resolveMx`, `resolveTxt`, Gravatar, GitHub, GitLab, DEV.to, Hacker News, Reddit, Keybase, npm, optional HIBP v3).
- `src/lib/export-analyzer.ts`: Client-side archive analyzer for Instagram/LinkedIn/Snapchat/Google exports.
- `src/app/api/scan/route.ts`: API endpoint orchestrating input parsing and `runFootprintScan`.
- `src/components/`: Antigravity-inspired Light/Dark studio UI components.

## Ethical & Safety Boundaries (Do Not Violate)
- Never add automated scraping, headless browser automation, or auth/anti-bot bypass logic targeting LinkedIn, Instagram, Snapchat, or private subscriber databases.
- Platforms that restrict automated lookups must remain manual verification links (`verifiedVia: "manual_link"`).
- Never persist user-entered `hibpApiKey` values or private export archive contents to disk or logs.

## Commands
- `npm run dev`: Start local dev server
- `npm test`: Run Node unit tests (`node --test`)
- `npm run build`: Verify TypeScript and Next.js production build
