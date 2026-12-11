"use client";

import { Lock, Radar, Settings2 } from "lucide-react";
import { useEffect, useState } from "react";
import { CommandSearchBar } from "@/components/CommandSearchBar";
import { ScanWorkspace } from "@/components/ScanWorkspace";
import { SelfAuditWorkspace } from "@/components/SelfAuditWorkspace";
import { SettingsDrawer } from "@/components/SettingsDrawer";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { FootprintScanResult } from "@/lib/footprint-types";

type ActiveTab = "scanner" | "audit";

function detectCountryFromBrowser(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (tz === "Asia/Kolkata" || tz === "Asia/Calcutta") return "IN";
    if (tz === "Europe/London") return "GB";
    if (tz === "Europe/Berlin") return "DE";
    if (tz.startsWith("Australia/")) return "AU";
    if (tz === "America/Toronto" || tz === "America/Vancouver") return "CA";
  } catch {
    // ignore
  }
  return "US";
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("scanner");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FootprintScanResult | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hibpApiKey, setHibpApiKey] = useState("");
  const [numverifyApiKey, setNumverifyApiKey] = useState("");
  const [emailrepApiKey, setEmailrepApiKey] = useState("");
  const [defaultCountry, setDefaultCountry] = useState("US");

  useEffect(() => {
    setDefaultCountry(detectCountryFromBrowser());
  }, []);

  const runScan = async (overrideQuery?: string) => {
    const target = (overrideQuery ?? query).trim();
    if (!target) return;

    setActiveTab("scanner");
    setQuery(target);
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: target,
          defaultCountry,
          hibpApiKey: hibpApiKey.trim() || undefined,
          numverifyApiKey: numverifyApiKey.trim() || undefined,
          emailrepApiKey: emailrepApiKey.trim() || undefined,
        }),
      });
      const data = (await response.json()) as FootprintScanResult & { error?: string };
      if (!response.ok) {
        setResult(null);
        setError(data.error ?? "Failed to analyze identifier.");
      } else {
        setResult(data);
      }
    } catch {
      setResult(null);
      setError("Network error while reaching /api/scan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Top Studio Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight">Footprint Lens</h1>
              <p className="text-xs text-[var(--text-muted)]">
                Public Digital Footprint &amp; Personal Privacy Self-Audit
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="studio-card inline-flex rounded-xl p-1">
              <button
                type="button"
                onClick={() => setActiveTab("scanner")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === "scanner"
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Radar className="h-3.5 w-3.5" />
                Live Scanner
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("audit")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === "audit"
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Self-Audit Archive
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Region & API settings"
              className="studio-card inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition hover:opacity-80"
            >
              <Settings2 className="h-4 w-4" />
              <span className="font-mono-code hidden text-[11px] sm:inline">
                {defaultCountry}
              </span>
            </button>
            <ThemeToggle />
          </div>
        </header>

        {/* Hero & Unified Command Input */}
        <section className="space-y-4">
          {activeTab === "scanner" && (
            <>
              <div className="space-y-1.5">
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  Inspect any public identifier.
                </h2>
                <p className="max-w-2xl text-sm text-[var(--text-muted)]">
                  Enter an email, phone number, username, or LinkedIn / Instagram / Snapchat handle to inspect breach history, SIM carrier &amp; circle metadata, and cross-platform presence.
                </p>
              </div>
              <CommandSearchBar
                value={query}
                onChange={setQuery}
                onSubmit={(q) => void runScan(q)}
                loading={loading}
              />
            </>
          )}
        </section>

        {/* Active Workspace */}
        <main>
          {activeTab === "scanner" ? (
            <ScanWorkspace
              result={result}
              error={error}
              loading={loading}
              onPivotQuery={(q) => void runScan(q)}
              onOpenSelfAudit={() => setActiveTab("audit")}
            />
          ) : (
            <SelfAuditWorkspace onScanIdentifier={(id) => void runScan(id)} />
          )}
        </main>
      </div>

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        hibpApiKey={hibpApiKey}
        onHibpApiKeyChange={setHibpApiKey}
        numverifyApiKey={numverifyApiKey}
        onNumverifyApiKeyChange={setNumverifyApiKey}
        emailrepApiKey={emailrepApiKey}
        onEmailrepApiKeyChange={setEmailrepApiKey}
        defaultCountry={defaultCountry}
        onDefaultCountryChange={setDefaultCountry}
      />
    </div>
  );
}
