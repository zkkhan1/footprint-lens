import type { AuditFinding, SelfAuditReport } from "./footprint-types";

const EMAIL_FINDER = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_FINDER = /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{2,4}[\s.-]?)\d{3,4}[\s.-]?\d{3,4}\b/g;
const URL_FINDER = /https?:\/\/[^\s"',<>\]}]+/gi;

export interface ExportFileInput {
  name: string;
  content: string;
  sizeBytes: number;
}

function detectFormat(name: string, content: string): "json" | "csv" | "txt" {
  const lower = name.toLowerCase();
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".csv")) return "csv";
  const trimmed = content.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return "json";
  return "txt";
}

function detectExportSource(
  files: ExportFileInput[]
): SelfAuditReport["detectedSource"] {
  const combinedNames = files.map((f) => f.name.toLowerCase()).join(" ");
  const sampleContent = files
    .map((f) => f.content.slice(0, 4000).toLowerCase())
    .join(" ");

  if (
    combinedNames.includes("instagram") ||
    sampleContent.includes("profile_user") ||
    sampleContent.includes("instagram.com")
  ) {
    return "instagram";
  }
  if (
    combinedNames.includes("linkedin") ||
    combinedNames.includes("connections") ||
    sampleContent.includes("linkedin.com")
  ) {
    return "linkedin";
  }
  if (
    combinedNames.includes("snapchat") ||
    combinedNames.includes("snap_history") ||
    sampleContent.includes("snapchat")
  ) {
    return "snapchat";
  }
  if (combinedNames.includes("takeout") || sampleContent.includes("google")) {
    return "google";
  }
  return "generic";
}

function walkJsonStrings(
  node: unknown,
  path: string,
  cb: (keyPath: string, value: string) => void
): void {
  if (typeof node === "string") {
    cb(path, node);
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, idx) => walkJsonStrings(item, `${path}[${idx}]`, cb));
    return;
  }
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      walkJsonStrings(v, path ? `${path}.${k}` : k, cb);
    }
  }
}

function isPlausiblePhone(candidate: string): boolean {
  const digits = candidate.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15) return false;
  // Filter out plain timestamps or pure dates like 2026-12-11
  if (/^\d{4}[-/]\d{2}[-/]\d{2}$/.test(candidate.trim())) return false;
  if (/^1[67]\d{8}$/.test(digits)) return false;
  return candidate.includes("+") || candidate.includes("(") || candidate.includes("-") || candidate.includes(" ");
}

/**
 * Analyzes official user-exported JSON/CSV/TXT archives 100% locally in memory
 * so private account data never leaves the browser.
 */
export function analyzeDataExports(files: ExportFileInput[]): SelfAuditReport {
  const emails = new Set<string>();
  const phones = new Set<string>();
  const usernames = new Set<string>();
  const urls = new Set<string>();
  const findings: AuditFinding[] = [];
  const seenFindingKey = new Set<string>();

  const pushFinding = (finding: Omit<AuditFinding, "id">) => {
    const key = `${finding.category}:${finding.value.toLowerCase()}:${finding.sourceFile}`;
    if (seenFindingKey.has(key)) return;
    seenFindingKey.add(key);
    findings.push({
      id: `${finding.category}-${findings.length + 1}`,
      ...finding,
    });
  };

  const filesProcessed = files.map((file) => {
    const format = detectFormat(file.name, file.content);
    const extractFromText = (text: string, contextLabel: string) => {
      for (const m of text.match(EMAIL_FINDER) ?? []) {
        const lower = m.toLowerCase();
        emails.add(lower);
        pushFinding({
          category: "email",
          value: lower,
          sourceFile: file.name,
          context: contextLabel,
          riskLevel: "high",
        });
      }

      for (const m of text.match(PHONE_FINDER) ?? []) {
        const cleaned = m.trim();
        if (!isPlausiblePhone(cleaned)) continue;
        phones.add(cleaned);
        pushFinding({
          category: "phone",
          value: cleaned,
          sourceFile: file.name,
          context: contextLabel,
          riskLevel: "high",
        });
      }

      for (const m of text.match(URL_FINDER) ?? []) {
        const cleaned = m.replace(/[).,;]+$/, "");
        urls.add(cleaned);
        pushFinding({
          category: "url",
          value: cleaned,
          sourceFile: file.name,
          context: contextLabel,
          riskLevel: "low",
        });
      }
    };

    if (format === "json") {
      try {
        const parsed = JSON.parse(file.content) as unknown;
        walkJsonStrings(parsed, "", (keyPath, val) => {
          const lowerKey = keyPath.toLowerCase();
          if (
            (lowerKey.includes("username") ||
              lowerKey.includes("handle") ||
              lowerKey.endsWith(".user") ||
              lowerKey.includes("screen_name")) &&
            val.trim().length >= 2 &&
            val.trim().length <= 40 &&
            !/\s/.test(val.trim())
          ) {
            const cleanHandle = val.trim().replace(/^@+/, "");
            usernames.add(cleanHandle);
            pushFinding({
              category: "username",
              value: cleanHandle,
              sourceFile: file.name,
              context: keyPath,
              riskLevel: "medium",
            });
          }

          if (lowerKey.includes("app_name") || lowerKey.includes("third_party")) {
            pushFinding({
              category: "app_permission",
              value: val.trim(),
              sourceFile: file.name,
              context: keyPath,
              riskLevel: "medium",
            });
          }

          if (lowerKey.includes("ip_address") || lowerKey.includes("last_login_location")) {
            pushFinding({
              category: "location",
              value: val.trim(),
              sourceFile: file.name,
              context: keyPath,
              riskLevel: "medium",
            });
          }

          extractFromText(val, keyPath || "json_value");
        });
      } catch {
        extractFromText(file.content, "raw_text_fallback");
      }
    } else {
      extractFromText(file.content, format === "csv" ? "csv_row" : "text_line");
    }

    return {
      name: file.name,
      sizeBytes: file.sizeBytes,
      format,
    };
  });

  const detectedSource = detectExportSource(files);

  const checklist: SelfAuditReport["checklist"] = [];
  if (phones.size > 0) {
    checklist.push({
      title: "Restrict phone-number discoverability",
      detail: `Found ${phones.size} phone number(s) in your export. Disable "Allow others to find me by phone number" on LinkedIn, Instagram, and Snapchat.`,
      priority: "high",
    });
  }
  if (emails.size > 1) {
    checklist.push({
      title: "Consolidate or isolate recovery emails",
      detail: `Found ${emails.size} distinct email addresses across your archive. Use email aliases for social accounts and keep your primary recovery email private.`,
      priority: "high",
    });
  }
  if (usernames.size > 0) {
    checklist.push({
      title: "Audit public username reuse",
      detail: `Click any discovered username below to run a live public footprint scan and see where the handle appears publicly.`,
      priority: "medium",
    });
  }
  if (findings.some((f) => f.category === "app_permission")) {
    checklist.push({
      title: "Revoke stale third-party connected apps",
      detail: "Connected OAuth apps appeared in your archive. Remove integrations you no longer actively use.",
      priority: "medium",
    });
  }
  if (checklist.length === 0) {
    checklist.push({
      title: "No high-risk identifiers detected in uploaded file(s)",
      detail: "Try uploading account profile, security, or contact-info JSON/CSV files from your platform data download.",
      priority: "low",
    });
  }

  return {
    analyzedAt: new Date().toISOString(),
    filesProcessed,
    detectedSource,
    identifiers: {
      emails: Array.from(emails),
      phones: Array.from(phones),
      usernames: Array.from(usernames),
      urls: Array.from(urls).slice(0, 30),
    },
    findings: findings.slice(0, 80),
    checklist,
  };
}

export const SAMPLE_EXPORT_FILES: ExportFileInput[] = [
  {
    name: "instagram_personal_information.json",
    sizeBytes: 642,
    content: JSON.stringify(
      {
        profile_user: [
          {
            string_map_data: {
              Username: { value: "alex.rivera.dev" },
              Email: { value: "alex.rivera@example.com" },
              "Phone Number": { value: "+1 (415) 555-0192" },
              Website: { value: "https://github.com/alexrivera" },
            },
          },
        ],
        connected_apps: [
          { app_name: "VSCO Studio Sync" },
          { app_name: "Linktree Legacy Integration" },
        ],
      },
      null,
      2
    ),
  },
  {
    name: "linkedin_Profile.csv",
    sizeBytes: 210,
    content: [
      "First Name,Last Name,Email Address,Phone,Public Profile URL",
      "Alex,Rivera,alex.rivera@example.com,+1 415-555-0192,https://www.linkedin.com/in/alexrivera",
    ].join("\n"),
  },
];
