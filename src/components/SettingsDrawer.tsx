"use client";

import { KeyRound, Mail, Phone, ShieldCheck, X } from "lucide-react";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  hibpApiKey: string;
  onHibpApiKeyChange: (value: string) => void;
  numverifyApiKey: string;
  onNumverifyApiKeyChange: (value: string) => void;
  emailrepApiKey: string;
  onEmailrepApiKeyChange: (value: string) => void;
  defaultCountry: string;
  onDefaultCountryChange: (value: string) => void;
}

const COUNTRY_OPTIONS = [
  { code: "IN", label: "India (+91)" },
  { code: "US", label: "United States (+1)" },
  { code: "GB", label: "United Kingdom (+44)" },
  { code: "CA", label: "Canada (+1)" },
  { code: "AU", label: "Australia (+61)" },
  { code: "DE", label: "Germany (+49)" },
];

export function SettingsDrawer({
  open,
  onClose,
  hibpApiKey,
  onHibpApiKeyChange,
  numverifyApiKey,
  onNumverifyApiKeyChange,
  emailrepApiKey,
  onEmailrepApiKeyChange,
  defaultCountry,
  onDefaultCountryChange,
}: SettingsDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-xs">
      <div className="studio-card flex h-full w-full max-w-md flex-col justify-between overflow-y-auto p-6 shadow-2xl">
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Workspace Settings</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Auto-detected region &amp; optional API keys (kept in memory only).
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="studio-subtle rounded-lg p-1.5 hover:opacity-80"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Default Phone Region
            </label>
            <select
              value={defaultCountry}
              onChange={(e) => onDefaultCountryChange(e.target.value)}
              className="studio-subtle w-full rounded-xl px-3 py-2 text-sm outline-none"
            >
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--text-muted)]">
              Auto-detected from your browser timezone when you open the app. Used when no +country code is typed.
            </p>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Phone className="h-3.5 w-3.5 text-sky-500" />
              Numverify API Key (Optional)
            </label>
            <input
              type="password"
              value={numverifyApiKey}
              onChange={(e) => onNumverifyApiKeyChange(e.target.value)}
              placeholder="Paste Numverify key for live ported SIM lookup"
              className="font-mono-code studio-subtle w-full rounded-xl px-3 py-2 text-xs outline-none"
            />
            <p className="text-[11px] text-[var(--text-muted)]">
              Offline SIM operator &amp; telecom circle already work without a key. Add a Numverify key to check ported (MNP) operators.
            </p>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Mail className="h-3.5 w-3.5 text-emerald-500" />
              EmailRep.io API Key (Optional)
            </label>
            <input
              type="password"
              value={emailrepApiKey}
              onChange={(e) => onEmailrepApiKeyChange(e.target.value)}
              placeholder="Paste EmailRep key to list associated social profiles"
              className="font-mono-code studio-subtle w-full rounded-xl px-3 py-2 text-xs outline-none"
            />
            <p className="text-[11px] text-[var(--text-muted)]">
              Enriches email scans with registered social profile hints (LinkedIn, Spotify, Twitter, etc.) and reputation telemetry.
            </p>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <KeyRound className="h-3.5 w-3.5 text-indigo-500" />
              Have I Been Pwned API Key (Optional)
            </label>
            <input
              type="password"
              value={hibpApiKey}
              onChange={(e) => onHibpApiKeyChange(e.target.value)}
              placeholder="Paste HIBP v3 key (free XposedOrNot used by default)"
              className="font-mono-code studio-subtle w-full rounded-xl px-3 py-2 text-xs outline-none"
            />
            <p className="text-[11px] text-[var(--text-muted)]">
              Free XposedOrNot breach analytics run automatically without a key.
            </p>
          </div>

          <div className="studio-subtle space-y-2 rounded-xl p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              Privacy &amp; Ethics Boundaries
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Footprint Lens checks open public APIs, DNS/MX records, offline carrier/circle prefix tables, and local user-exported archives. It never scrapes login-gated databases like Truecaller, Instagram, LinkedIn, or Snapchat.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-[var(--text-primary)] py-2.5 text-xs font-medium text-[var(--bg-canvas)] transition hover:opacity-90"
        >
          Done
        </button>
      </div>
    </div>
  );
}
