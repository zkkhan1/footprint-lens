"use client";

import { ArrowRight, Loader2, Search, Sparkles } from "lucide-react";

interface CommandSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (query?: string) => void;
  loading: boolean;
}

const EXAMPLES = [
  { label: "@torvalds", value: "@torvalds" },
  { label: "ig:nasa", value: "ig:nasa" },
  { label: "li:satyanadella", value: "https://www.linkedin.com/in/satyanadella" },
  { label: "snap:teamsnapchat", value: "snap:teamsnapchat" },
  { label: "+1 415 555 0199", value: "+1 415 555 0199" },
];

function detectPreviewBadge(raw: string): string {
  const v = raw.trim().toLowerCase();
  if (!v) return "Auto-detect";
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return "Email";
  if (v.includes("linkedin.com") || v.startsWith("li:") || v.startsWith("linkedin:")) {
    return "LinkedIn";
  }
  if (
    v.includes("instagram.com") ||
    v.includes("instagr.am") ||
    v.startsWith("ig:") ||
    v.startsWith("instagram:")
  ) {
    return "Instagram";
  }
  if (
    v.includes("snapchat.com") ||
    v.startsWith("sc:") ||
    v.startsWith("snap:") ||
    v.startsWith("snapchat:")
  ) {
    return "Snapchat";
  }
  if (/^[+\d()\s.-]{7,20}$/.test(v) && v.replace(/\D/g, "").length >= 7) {
    return "Phone";
  }
  return "Handle";
}

export function CommandSearchBar({
  value,
  onChange,
  onSubmit,
  loading,
}: CommandSearchBarProps) {
  const badge = detectPreviewBadge(value);

  return (
    <div className="space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="studio-card flex items-center gap-2 rounded-2xl p-2 shadow-sm transition focus-within:ring-2 focus-within:ring-indigo-500/30"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500">
          <Search className="h-4 w-4" />
        </div>

        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Paste email, phone (+1...), @handle, or LinkedIn / Instagram / Snapchat URL..."
          className="w-full bg-transparent px-1 py-2 text-sm outline-none placeholder:text-[var(--text-muted)]"
        />

        <span className="font-mono-code hidden shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] studio-subtle sm:inline-flex">
          {badge}
        </span>

        <button
          type="submit"
          disabled={loading || !value.trim()}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--text-primary)] px-4 text-xs font-medium text-[var(--bg-canvas)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Scanning
            </>
          ) : (
            <>
              Analyze
              <ArrowRight className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-1.5 px-1">
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
          <Sparkles className="h-3 w-3" />
          Try:
        </span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            onClick={() => {
              onChange(ex.value);
              onSubmit(ex.value);
            }}
            className="font-mono-code studio-subtle rounded-lg px-2.5 py-1 text-[11px] text-[var(--text-secondary)] transition hover:border-indigo-500/40 hover:text-[var(--text-primary)]"
          >
            {ex.label}
          </button>
        ))}
      </div>
    </div>
  );
}
