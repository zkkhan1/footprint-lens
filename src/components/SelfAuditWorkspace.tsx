"use client";

import {
  Download,
  FileArchive,
  Lock,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import { useState } from "react";
import { analyzeDataExports, SAMPLE_EXPORT_FILES } from "@/lib/export-analyzer";
import type { AuditFinding, SelfAuditReport } from "@/lib/footprint-types";
import { downloadTextFile, selfAuditToMarkdown } from "@/lib/report-export";

interface SelfAuditWorkspaceProps {
  onScanIdentifier: (identifier: string) => void;
}

const PRIORITY_BADGE = {
  high: "bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/20",
  medium: "bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/20",
  low: "bg-slate-500/10 text-[var(--text-muted)] border-slate-500/15",
};

export function SelfAuditWorkspace({ onScanIdentifier }: SelfAuditWorkspaceProps) {
  const [report, setReport] = useState<SelfAuditReport | null>(null);
  const [filter, setFilter] = useState<"all" | AuditFinding["category"]>("all");
  const [dragging, setDragging] = useState(false);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const loaded = await Promise.all(
      Array.from(fileList).map(async (f) => ({
        name: f.name,
        sizeBytes: f.size,
        content: await f.text(),
      }))
    );
    setReport(analyzeDataExports(loaded));
  };

  const loadSample = () => {
    setReport(analyzeDataExports(SAMPLE_EXPORT_FILES));
  };

  const filteredFindings =
    report?.findings.filter((f) => filter === "all" || f.category === filter) ?? [];

  return (
    <div className="space-y-6">
      {/* Local Privacy Banner & Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`studio-card rounded-2xl border-dashed p-6 text-center transition ${
          dragging ? "border-indigo-500 ring-2 ring-indigo-500/25" : ""
        }`}
      >
        <div className="mx-auto flex max-w-lg flex-col items-center space-y-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-500">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold">
              Personal Privacy Self-Audit (100% Client-Side)
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Drop JSON or CSV files from your official <strong>Instagram</strong>,{" "}
              <strong>LinkedIn</strong>, <strong>Snapchat</strong>, or{" "}
              <strong>Google Takeout</strong> data export. Files are parsed locally in your
              browser and never uploaded.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--text-primary)] px-4 py-2 text-xs font-medium text-[var(--bg-canvas)] transition hover:opacity-90">
              <Upload className="h-3.5 w-3.5" />
              Select Export Files
              <input
                type="file"
                multiple
                accept=".json,.csv,.txt"
                onChange={(e) => void handleFiles(e.target.files)}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={loadSample}
              className="studio-subtle inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium transition hover:opacity-80"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
              Try Sample Export
            </button>
          </div>
        </div>
      </div>

      {report && (
        <div className="space-y-6">
          {/* Summary */}
          <div className="studio-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FileArchive className="h-4 w-4 text-indigo-500" />
                <span className="text-sm font-semibold capitalize">
                  Detected Archive: {report.detectedSource}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Processed {report.filesProcessed.length} file(s) ·{" "}
                {report.identifiers.emails.length} email(s) ·{" "}
                {report.identifiers.phones.length} phone(s) ·{" "}
                {report.identifiers.usernames.length} handle(s)
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  "privacy-self-audit.md",
                  selfAuditToMarkdown(report),
                  "text/markdown;charset=utf-8"
                )
              }
              className="studio-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition hover:opacity-80"
            >
              <Download className="h-3.5 w-3.5" />
              Export Audit
            </button>
          </div>

          {/* Click-to-scan Discovered Identifiers */}
          <section className="studio-card space-y-4 rounded-2xl p-5">
            <div>
              <h3 className="text-sm font-semibold">Discovered Identifiers</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Click any identifier to run a live public footprint check on it.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {[
                { title: "Emails", items: report.identifiers.emails },
                { title: "Phone Numbers", items: report.identifiers.phones },
                { title: "Usernames / Handles", items: report.identifiers.usernames },
              ].map((group) => (
                <div key={group.title} className="studio-subtle space-y-2 rounded-xl p-3.5">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    {group.title} ({group.items.length})
                  </p>
                  {group.items.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">None detected</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {group.items.map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => onScanIdentifier(item)}
                          className="font-mono-code inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] transition hover:border-indigo-500/40"
                        >
                          <Search className="h-2.5 w-2.5 text-indigo-500" />
                          {item}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Privacy Checklist */}
          <section className="studio-card space-y-3 rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold">Privacy Hardening Checklist</h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {report.checklist.map((item, idx) => (
                <div key={idx} className="studio-subtle space-y-1.5 rounded-xl p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{item.title}</span>
                    <span
                      className={`font-mono-code rounded-md border px-1.5 py-0.5 text-[10px] uppercase ${PRIORITY_BADGE[item.priority]}`}
                    >
                      {item.priority}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Findings List */}
          <section className="studio-card space-y-3 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                Extracted Signals ({filteredFindings.length})
              </h3>
              <div className="flex flex-wrap gap-1">
                {(["all", "email", "phone", "username", "app_permission", "url"] as const).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFilter(cat)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                        filter === cat
                          ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                          : "studio-subtle text-[var(--text-muted)]"
                      }`}
                    >
                      {cat.replace("_", " ")}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {filteredFindings.map((finding) => (
                <div
                  key={finding.id}
                  className="studio-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-mono-code truncate font-medium">{finding.value}</p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {finding.sourceFile} · {finding.context}
                    </p>
                  </div>
                  <span
                    className={`font-mono-code rounded-md border px-1.5 py-0.5 text-[10px] ${PRIORITY_BADGE[finding.riskLevel === "high" ? "high" : finding.riskLevel === "medium" ? "medium" : "low"]}`}
                  >
                    {finding.category}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
