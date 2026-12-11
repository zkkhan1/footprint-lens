import type { FootprintScanResult, SelfAuditReport } from "./footprint-types";

export function scanResultToMarkdown(result: FootprintScanResult): string {
  const lines: string[] = [
    `# Footprint Lens Report`,
    ``,
    `- **Query**: \`${result.parsed.raw}\``,
    `- **Detected Type**: ${result.parsed.displayLabel}`,
    `- **Scanned At**: ${result.scannedAt}`,
    ``,
  ];

  if (result.emailAnalysis) {
    const e = result.emailAnalysis;
    lines.push(
      `## Email Signals`,
      `- **Provider**: ${e.mailProvider}`,
      `- **Disposable Domain**: ${e.isDisposable ? "Yes" : "No"}`,
      `- **SPF / DMARC**: SPF=${e.hasSpf ? "Yes" : "No"}, DMARC=${e.hasDmarc ? "Yes" : "No"}`,
      `- **Gravatar**: ${e.gravatar?.found ? e.gravatar.profileUrl : "Not found"}`,
      `- **Public GitHub Match**: ${e.githubPublicMatch?.found ? e.githubPublicMatch.profileUrl : "None"}`,
      `- **Breach Check**: ${e.breachCheck.note}`,
      ``
    );
  }

  if (result.phoneAnalysis) {
    const p = result.phoneAnalysis;
    lines.push(
      `## Phone & SIM Metadata`,
      `- **Valid**: ${p.isValid ? "Yes" : "No"}`,
      `- **E.164**: ${p.e164 ?? "N/A"}`,
      `- **SIM / Carrier**: ${p.carrier ?? "Unknown"}`,
      `- **Region**: ${p.regionLocation ?? p.countryCode ?? "Unknown"} (${p.callingCode ?? "N/A"})`,
      `- **Line Type**: ${p.lineType ?? "Unknown"}`,
      `- **Timezones**: ${p.timezones?.join(", ") ?? "N/A"}`,
      ``
    );
  }

  if (result.platforms.length > 0) {
    lines.push(`## Public Platform Presence`);
    for (const p of result.platforms) {
      lines.push(`- **${p.platform}** [${p.status}]: ${p.summary} (${p.profileUrl})`);
    }
    lines.push(``);
  }

  lines.push(`## Privacy Recommendations`);
  for (const rec of result.recommendations) {
    lines.push(`- ${rec}`);
  }

  return lines.join("\n");
}

export function selfAuditToMarkdown(report: SelfAuditReport): string {
  const lines: string[] = [
    `# Personal Privacy Self-Audit Report`,
    ``,
    `- **Detected Export Source**: ${report.detectedSource}`,
    `- **Analyzed At**: ${report.analyzedAt}`,
    `- **Files Processed**: ${report.filesProcessed.map((f) => f.name).join(", ")}`,
    ``,
    `## Discovered Identifiers`,
    `- **Emails (${report.identifiers.emails.length})**: ${report.identifiers.emails.join(", ") || "None"}`,
    `- **Phones (${report.identifiers.phones.length})**: ${report.identifiers.phones.join(", ") || "None"}`,
    `- **Usernames (${report.identifiers.usernames.length})**: ${report.identifiers.usernames.join(", ") || "None"}`,
    ``,
    `## Privacy Checklist`,
    ...report.checklist.map((c) => `- **[${c.priority.toUpperCase()}] ${c.title}**: ${c.detail}`),
  ];

  return lines.join("\n");
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = "text/plain;charset=utf-8"
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

