"use client";

import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  Mail,
  Phone,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";
import type { CheckStatus, FootprintScanResult, PlatformPresenceItem } from "@/lib/footprint-types";
import { downloadTextFile, scanResultToMarkdown } from "@/lib/report-export";

interface ScanWorkspaceProps {
  result: FootprintScanResult | null;
  error: string | null;
  loading: boolean;
  onPivotQuery: (query: string) => void;
}

const STATUS_BADGE: Record<CheckStatus, { label: string; classes: string }> = {
  found: {
    label: "Found",
    classes: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
  },
  not_found: {
    label: "Not Found",
    classes: "bg-slate-500/10 text-[var(--text-muted)] border-slate-500/15",
  },
  unverified: {
    label: "Unverified",
    classes: "bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/20",
  },
  manual_only: {
    label: "Manual Check",
    classes: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
  },
  configured_required: {
    label: "Key Optional",
    classes: "bg-slate-500/10 text-[var(--text-muted)] border-slate-500/15",
  },
};

function PlatformCard({ item }: { item: PlatformPresenceItem }) {
  const badge = STATUS_BADGE[item.status];
  return (
    <a
      href={item.profileUrl}
      target="_blank"
      rel="noreferrer"
      className="studio-card group flex items-start justify-between gap-3 rounded-2xl p-4 transition hover:border-indigo-500/35"
    >
      <div className="flex min-w-0 items-start gap-3">
        {item.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.avatarUrl}
            alt={item.platform}
            className="h-9 w-9 shrink-0 rounded-xl border border-[var(--border-hairline)] object-cover"
          />
        ) : (
          <div className="studio-subtle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)]">
            <Globe className="h-4 w-4" />
          </div>
        )}
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{item.platform}</span>
            <span
              className={`font-mono-code rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${badge.classes}`}
            >
              {badge.label}
            </span>
          </div>
          <p className="line-clamp-2 text-xs text-[var(--text-muted)]">{item.summary}</p>
          {item.bio && (
            <p className="line-clamp-1 text-[11px] italic text-[var(--text-secondary)]">
              &ldquo;{item.bio}&rdquo;
            </p>
          )}
        </div>
      </div>
      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] opacity-60 transition group-hover:opacity-100" />
    </a>
  );
}

export function ScanWorkspace({
  result,
  error,
  loading,
  onPivotQuery,
}: ScanWorkspaceProps) {
  if (error) {
    return (
      <div className="studio-card flex items-start gap-3 rounded-2xl border-rose-500/30 p-4 text-sm">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
        <div>
          <p className="font-medium text-rose-600 dark:text-rose-400">Scan could not run</p>
          <p className="text-xs text-[var(--text-muted)]">{error}</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="studio-card h-28 animate-pulse rounded-2xl p-4" />
        ))}
      </div>
    );
  }

  if (!result) {
    return (
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="studio-card space-y-2 rounded-2xl p-5">
          <Mail className="h-5 w-5 text-indigo-500" />
          <h3 className="text-sm font-medium">Email Exposure</h3>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Inspects MX/mail provider, SPF/DMARC posture, disposable domain status, Gravatar, and public GitHub matches.
          </p>
        </div>
        <div className="studio-card space-y-2 rounded-2xl p-5">
          <Phone className="h-5 w-5 text-sky-500" />
          <h3 className="text-sm font-medium">Phone Metadata</h3>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Normalizes E.164/national formats, country codes, and line-type classification via ITU numbering plans.
          </p>
        </div>
        <div className="studio-card space-y-2 rounded-2xl p-5">
          <User className="h-5 w-5 text-emerald-500" />
          <h3 className="text-sm font-medium">Handle &amp; Social Pivot</h3>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Extracts handles from LinkedIn, Instagram, or Snapchat links and checks open public APIs plus manual links.
          </p>
        </div>
      </div>
    );
  }

  const foundCount = result.platforms.filter((p) => p.status === "found").length;

  return (
    <div className="space-y-6">
      {/* Summary Header */}
      <div className="studio-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-code rounded-lg bg-indigo-500/12 px-2.5 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
              {result.parsed.displayLabel}
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              {foundCount} public hit{foundCount === 1 ? "" : "s"} ·{" "}
              {result.manualChecks.length} manual check
              {result.manualChecks.length === 1 ? "" : "s"}
            </span>
          </div>
          <p className="font-mono-code text-xs text-[var(--text-secondary)]">
            Target: {result.parsed.normalized}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                "footprint-report.md",
                scanResultToMarkdown(result),
                "text/markdown;charset=utf-8"
              )
            }
            className="studio-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition hover:opacity-80"
          >
            <Download className="h-3.5 w-3.5" />
            Markdown
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                "footprint-report.json",
                JSON.stringify(result, null, 2),
                "application/json;charset=utf-8"
              )
            }
            className="studio-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition hover:opacity-80"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>
        </div>
      </div>

      {/* Email Signals */}
      {result.emailAnalysis && (
        <section className="studio-card space-y-4 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-indigo-500" />
              <h2 className="text-sm font-semibold">Email Domain &amp; Identity Signals</h2>
            </div>
            {result.parsed.candidateHandle && (
              <button
                type="button"
                onClick={() => onPivotQuery(result.parsed.candidateHandle!)}
                className="font-mono-code studio-subtle rounded-lg px-2.5 py-1 text-[11px] text-indigo-600 transition hover:border-indigo-500/40 dark:text-indigo-400"
              >
                Pivot handle @{result.parsed.candidateHandle}
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Mail Provider</p>
              <p className="mt-1 text-xs font-medium">{result.emailAnalysis.mailProvider}</p>
            </div>
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Domain Posture</p>
              <p className="font-mono-code mt-1 text-xs font-medium">
                SPF: {result.emailAnalysis.hasSpf ? "Yes" : "No"} · DMARC:{" "}
                {result.emailAnalysis.hasDmarc ? "Yes" : "No"}
              </p>
            </div>
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Disposable Address</p>
              <p className="mt-1 text-xs font-medium">
                {result.emailAnalysis.isDisposable ? "Yes (Temporary)" : "No"}
              </p>
            </div>
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Gravatar Profile</p>
              <p className="mt-1 text-xs font-medium">
                {result.emailAnalysis.gravatar?.found ? (
                  <a
                    href={result.emailAnalysis.gravatar.profileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-500 underline"
                  >
                    {result.emailAnalysis.gravatar.displayName || "Public profile found"}
                  </a>
                ) : (
                  "None found"
                )}
              </p>
            </div>
          </div>

          {result.emailAnalysis.githubPublicMatch?.found && (
            <div className="studio-subtle flex items-center justify-between rounded-xl p-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <span className="text-xs">
                  Public GitHub match:{" "}
                  <strong className="font-mono-code">
                    @{result.emailAnalysis.githubPublicMatch.username}
                  </strong>
                </span>
              </div>
              <a
                href={result.emailAnalysis.githubPublicMatch.profileUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-indigo-500 hover:underline"
              >
                Open GitHub
              </a>
            </div>
          )}

          <div className="studio-subtle flex items-start gap-2.5 rounded-xl p-3">
            {result.emailAnalysis.breachCheck.status === "exposed" ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
            ) : (
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            )}
            <div className="space-y-1">
              <p className="text-xs font-medium">
                Breach Check ({result.emailAnalysis.breachCheck.status.replace("_", " ")})
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {result.emailAnalysis.breachCheck.note}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Phone Metadata */}
      {result.phoneAnalysis && (
        <section className="studio-card space-y-4 rounded-2xl p-5">
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-sky-500" />
            <h2 className="text-sm font-semibold">Phone Number Metadata</h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Validation</p>
              <p className="mt-1 text-xs font-medium">
                {result.phoneAnalysis.isValid ? "Valid E.164 Number" : "Unverified / Invalid"}
              </p>
            </div>
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">E.164 Format</p>
              <p className="font-mono-code mt-1 text-xs font-medium">
                {result.phoneAnalysis.e164 ?? "—"}
              </p>
            </div>
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Country / Code</p>
              <p className="font-mono-code mt-1 text-xs font-medium">
                {result.phoneAnalysis.countryCode ?? "—"} ({result.phoneAnalysis.callingCode ?? "—"})
              </p>
            </div>
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Line Type</p>
              <p className="mt-1 text-xs font-medium">{result.phoneAnalysis.lineType ?? "Unknown"}</p>
            </div>
          </div>
          <p className="text-xs text-[var(--text-muted)]">{result.phoneAnalysis.note}</p>
        </section>
      )}

      {/* Public Platform Matrix */}
      {result.platforms.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold">Open Public Platform Checks</h2>
            <span className="text-xs text-[var(--text-muted)]">
              Verified via public APIs &amp; endpoints
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {result.platforms.map((item) => (
              <PlatformCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}

      {/* Manual Verification Links */}
      {result.manualChecks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold">Manual Platform Verification</h2>
            <span className="text-xs text-[var(--text-muted)]">
              Direct links (no automated login-bypass scraping)
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {result.manualChecks.map((item) => (
              <PlatformCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}

      {/* Privacy Recommendations */}
      <section className="studio-card space-y-3 rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-semibold">Privacy &amp; Footprint Takeaways</h2>
        </div>
        <ul className="space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          {result.recommendations.map((rec, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
              <span>{rec}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
