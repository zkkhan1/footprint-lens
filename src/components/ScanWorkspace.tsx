"use client";

import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  Info,
  Lock,
  Mail,
  Phone,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";
import { useState } from "react";
import type { CheckStatus, FootprintScanResult, PlatformPresenceItem } from "@/lib/footprint-types";
import { downloadTextFile, scanResultToMarkdown } from "@/lib/report-export";

interface ScanWorkspaceProps {
  result: FootprintScanResult | null;
  error: string | null;
  loading: boolean;
  onPivotQuery: (query: string) => void;
  onOpenSelfAudit: () => void;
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
    label: "Open Link",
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
  onOpenSelfAudit,
}: ScanWorkspaceProps) {
  const [showAllPlatforms, setShowAllPlatforms] = useState(true);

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
            Checks free breach datasets (XposedOrNot), MX/SPF/DMARC, Gravatar, OpenPGP keys, and GitHub profile/commit matches.
          </p>
        </div>
        <div className="studio-card space-y-2 rounded-2xl p-5">
          <Phone className="h-5 w-5 text-sky-500" />
          <h3 className="text-sm font-medium">Phone &amp; SIM Metadata</h3>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Extracts original SIM carrier, region/city, timezone, line type, E.164 format, plus Truecaller &amp; WhatsApp links.
          </p>
        </div>
        <div className="studio-card space-y-2 rounded-2xl p-5">
          <User className="h-5 w-5 text-emerald-500" />
          <h3 className="text-sm font-medium">Cross-Platform Handles</h3>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Checks 15 open social, gaming, and developer APIs (Telegram, Linktree, Bluesky, Mastodon, Reddit, Chess.com, Roblox, GitHub, etc.).
          </p>
        </div>
      </div>
    );
  }

  const foundCount = result.platforms.filter((p) => p.status === "found").length;
  const visiblePlatforms =
    !showAllPlatforms && foundCount > 0
      ? result.platforms.filter((p) => p.status === "found")
      : result.platforms;

  const isSocialUrl =
    result.parsed.kind === "social_url" &&
    ["instagram", "linkedin", "snapchat"].includes(result.parsed.sourcePlatform);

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
              {result.manualChecks.length} direct link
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

      {/* Social Platform Note for IG/LinkedIn/Snapchat */}
      {isSocialUrl && (
        <section className="studio-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
          <div className="flex max-w-2xl items-start gap-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <div className="space-y-1">
              <p className="text-sm font-semibold capitalize">
                {result.parsed.sourcePlatform} Profile Handling
              </p>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                {result.parsed.sourcePlatform.charAt(0).toUpperCase() +
                  result.parsed.sourcePlatform.slice(1)}{" "}
                requires a signed-in browser session and blocks automated server lookups (often showing &ldquo;Sorry, this page isn&apos;t available&rdquo; when logged out). Below we checked handle reuse for{" "}
                <code className="font-mono-code">@{result.parsed.candidateHandle}</code> across 13 open public APIs—and you can open the profile logged-in or audit your official data export locally.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={result.parsed.normalized}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text-primary)] px-3.5 py-2 text-xs font-medium text-[var(--bg-canvas)] transition hover:opacity-90"
            >
              Open {result.parsed.sourcePlatform}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={onOpenSelfAudit}
              className="studio-subtle inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition hover:opacity-80"
            >
              <Lock className="h-3.5 w-3.5 text-emerald-500" />
              Audit Export
            </button>
          </div>
        </section>
      )}

      {/* Email Signals */}
      {result.emailAnalysis && (
        <section className="studio-card space-y-4 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-indigo-500" />
              <h2 className="text-sm font-semibold">Email Exposure &amp; Identity Signals</h2>
            </div>
            {result.parsed.candidateHandle && (
              <button
                type="button"
                onClick={() => onPivotQuery(result.parsed.candidateHandle!)}
                className="font-mono-code studio-subtle rounded-lg px-2.5 py-1 text-[11px] text-indigo-600 transition hover:border-indigo-500/40 dark:text-indigo-400"
              >
                Scan handle @{result.parsed.candidateHandle}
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
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">OpenPGP Public Key</p>
              <p className="mt-1 text-xs font-medium">
                {result.emailAnalysis.openPgpKey?.found ? (
                  <a
                    href={result.emailAnalysis.openPgpKey.lookupUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-600 underline dark:text-emerald-400"
                  >
                    Verified key published
                  </a>
                ) : (
                  "None on keys.openpgp.org"
                )}
              </p>
            </div>
          </div>

          {result.emailAnalysis.githubPublicMatch?.found && (
            <div className="studio-subtle flex items-center justify-between rounded-xl p-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <span className="text-xs">
                  GitHub match ({result.emailAnalysis.githubPublicMatch.matchedVia?.replace("_", " ")}
                  ):{" "}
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

          {result.emailAnalysis.gravatar?.linkedAccounts &&
            result.emailAnalysis.gravatar.linkedAccounts.length > 0 && (
              <div className="studio-subtle space-y-2 rounded-xl p-3">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                  Gravatar Verified Accounts
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {result.emailAnalysis.gravatar.linkedAccounts.map((acc) => (
                    <a
                      key={acc.url}
                      href={acc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono-code inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {acc.shortname}
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  ))}
                </div>
              </div>
            )}

          {result.emailAnalysis.emailRep?.configured &&
            result.emailAnalysis.emailRep.profiles &&
            result.emailAnalysis.emailRep.profiles.length > 0 && (
              <div className="studio-subtle space-y-2 rounded-xl p-3">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                  EmailRep Associated Platforms (Reputation:{" "}
                  {result.emailAnalysis.emailRep.reputation ?? "unknown"})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {result.emailAnalysis.emailRep.profiles.map((prof) => (
                    <span
                      key={prof}
                      className="font-mono-code rounded-lg border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 text-[11px] text-indigo-600 dark:text-indigo-400"
                    >
                      {prof}
                    </span>
                  ))}
                </div>
              </div>
            )}

          {/* Breach Exposure Card */}
          <div className="studio-subtle space-y-2.5 rounded-xl p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {result.emailAnalysis.breachCheck.status === "exposed" ? (
                  <ShieldAlert className="h-4 w-4 text-rose-500" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                )}
                <span className="text-xs font-semibold">
                  Breach Exposure ({result.emailAnalysis.breachCheck.source})
                </span>
              </div>
              <div className="flex items-center gap-2">
                {result.emailAnalysis.breachCheck.riskLabel && (
                  <span className="font-mono-code rounded-md border border-rose-500/25 bg-rose-500/10 px-1.5 py-0.5 text-[10px] text-rose-600 dark:text-rose-400">
                    Risk: {result.emailAnalysis.breachCheck.riskLabel}
                  </span>
                )}
                <span className="font-mono-code text-[11px] text-[var(--text-muted)]">
                  {result.emailAnalysis.breachCheck.status}
                </span>
              </div>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {result.emailAnalysis.breachCheck.note}
            </p>
            {result.emailAnalysis.breachCheck.breaches.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {result.emailAnalysis.breachCheck.breaches.map((b, i) => (
                  <span
                    key={`${b.name}-${i}`}
                    title={b.dataClasses.join(", ") || b.domain || b.name}
                    className="font-mono-code rounded-lg border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[11px] text-rose-600 dark:text-rose-400"
                  >
                    {b.name}
                    {b.breachDate ? ` (${b.breachDate.slice(0, 4)})` : ""}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Phone Metadata */}
      {result.phoneAnalysis && (
        <section className="studio-card space-y-4 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-sky-500" />
              <h2 className="text-sm font-semibold">Phone, SIM Carrier &amp; Region Metadata</h2>
            </div>
            {result.phoneAnalysis.carrierSource && (
              <span className="font-mono-code studio-subtle rounded-lg px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                {result.phoneAnalysis.carrierSource === "numverify_live"
                  ? "Live Numverify"
                  : "Offline Prefix DB"}
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">SIM / Telecom Carrier</p>
              <p className="mt-1 text-xs font-semibold">
                {result.phoneAnalysis.carrier ?? "Not listed in prefix DB"}
              </p>
            </div>
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Region / Location</p>
              <p className="mt-1 text-xs font-medium">
                {result.phoneAnalysis.regionLocation ??
                  result.phoneAnalysis.countryCode ??
                  "Unknown"}
              </p>
            </div>
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Line Type &amp; Validation</p>
              <p className="mt-1 text-xs font-medium">
                {result.phoneAnalysis.lineType ?? "Unknown"} ·{" "}
                {result.phoneAnalysis.isValid ? "Valid" : "Unverified"}
              </p>
            </div>
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">E.164 / International</p>
              <p className="font-mono-code mt-1 text-xs font-medium">
                {result.phoneAnalysis.international ?? result.phoneAnalysis.e164 ?? "—"}
              </p>
            </div>
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Country / Calling Code</p>
              <p className="font-mono-code mt-1 text-xs font-medium">
                {result.phoneAnalysis.countryCode ?? "—"} ({result.phoneAnalysis.callingCode ?? "—"})
              </p>
            </div>
            <div className="studio-subtle rounded-xl p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Timezones</p>
              <p className="font-mono-code mt-1 truncate text-xs font-medium">
                {result.phoneAnalysis.timezones?.join(", ") ?? "—"}
              </p>
            </div>
          </div>

          <div className="studio-subtle space-y-1 rounded-xl p-3 text-xs text-[var(--text-muted)]">
            <p>{result.phoneAnalysis.note}</p>
            <p>{result.phoneAnalysis.callerNameNote}</p>
          </div>
        </section>
      )}

      {/* Public Platform Matrix */}
      {result.platforms.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h2 className="text-sm font-semibold">
                Open Public Platform Checks ({foundCount} found / {result.platforms.length} checked)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Verified via official public JSON APIs &amp; endpoints
              </p>
            </div>
            {foundCount > 0 && (
              <div className="studio-card inline-flex rounded-xl p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setShowAllPlatforms(true)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition ${
                    showAllPlatforms
                      ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  All ({result.platforms.length})
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllPlatforms(false)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition ${
                    !showAllPlatforms
                      ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  Found Only ({foundCount})
                </button>
              </div>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {visiblePlatforms.map((item) => (
              <PlatformCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}

      {/* Manual Verification Links */}
      {result.manualChecks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold">Direct Browser Verification</h2>
            <span className="text-xs text-[var(--text-muted)]">
              Login-gated &amp; search portals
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
