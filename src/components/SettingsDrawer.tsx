"use client";

import { KeyRound, ShieldCheck, X } from "lucide-react";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  hibpApiKey: string;
  onHibpApiKeyChange: (value: string) => void;
  defaultCountry: string;
  onDefaultCountryChange: (value: string) => void;
}

const COUNTRY_OPTIONS = [
  { code: "US", label: "United States (+1)" },
  { code: "IN", label: "India (+91)" },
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
  defaultCountry,
  onDefaultCountryChange,
}: SettingsDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-xs">
      <div className="studio-card flex h-full w-full max-w-md flex-col justify-between p-6 shadow-2xl">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Workspace Settings</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Optional preferences stored only in your browser.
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
              Used when a phone number is entered without an explicit +country code.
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
              placeholder="Paste HIBP v3 key or leave blank"
              className="font-mono-code studio-subtle w-full rounded-xl px-3 py-2 text-xs outline-none"
            />
            <p className="text-[11px] text-[var(--text-muted)]">
              Sent only with your live email scan requests to check breach exposure. Never saved to disk by the server.
            </p>
          </div>

          <div className="studio-subtle space-y-2 rounded-xl p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              Privacy &amp; Ethics Boundaries
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Footprint Lens only checks official public APIs, DNS/MX records, standard ITU phone metadata, and local user-exported archives. It never scrapes behind logins or bypasses platform protections on LinkedIn, Instagram, or Snapchat.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl bg-[var(--text-primary)] py-2.5 text-xs font-medium text-[var(--bg-canvas)] transition hover:opacity-90"
        >
          Done
        </button>
      </div>
    </div>
  );
}
