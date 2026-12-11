export type IdentifierKind =
  | "email"
  | "phone"
  | "username"
  | "social_url";

export type SourcePlatformHint =
  | "linkedin"
  | "instagram"
  | "snapchat"
  | "github"
  | "generic";

export interface ParsedIdentifier {
  raw: string;
  kind: IdentifierKind;
  normalized: string;
  sourcePlatform: SourcePlatformHint;
  candidateHandle?: string;
  emailLocalPart?: string;
  emailDomain?: string;
  phoneDefaultCountry?: string;
  displayLabel: string;
}

export type CheckStatus =
  | "found"
  | "not_found"
  | "unverified"
  | "manual_only"
  | "configured_required";

export interface PlatformPresenceItem {
  id: string;
  platform: string;
  category: "developer" | "community" | "identity" | "social" | "gaming" | "search";
  status: CheckStatus;
  profileUrl: string;
  summary: string;
  avatarUrl?: string;
  displayName?: string;
  bio?: string;
  followers?: number;
  publicRepos?: number;
  verifiedVia: "public_api" | "public_endpoint" | "manual_link";
}

export interface EmailAnalysis {
  email: string;
  domain: string;
  isDisposable: boolean;
  mxRecords: Array<{ exchange: string; priority: number }>;
  mailProvider: string;
  hasSpf: boolean;
  hasDmarc: boolean;
  gravatar?: {
    found: boolean;
    profileUrl?: string;
    avatarUrl?: string;
    displayName?: string;
    linkedAccounts?: Array<{ shortname: string; url: string }>;
  };
  openPgpKey?: {
    found: boolean;
    lookupUrl: string;
  };
  githubPublicMatch?: {
    found: boolean;
    username?: string;
    profileUrl?: string;
    avatarUrl?: string;
    matchedVia?: "profile" | "commit_history";
  };
  breachCheck: {
    status: "configured_required" | "clean" | "exposed" | "unverified";
    source: "XposedOrNot (Free)" | "Have I Been Pwned" | "None";
    riskLabel?: string;
    riskScore?: number;
    pasteCount?: number;
    breaches: Array<{
      name: string;
      domain?: string;
      breachDate?: string;
      industry?: string;
      dataClasses: string[];
    }>;
    note: string;
  };
  emailRep?: {
    configured: boolean;
    reputation?: string;
    suspicious?: boolean;
    references?: number;
    firstSeen?: string;
    lastSeen?: string;
    profiles?: string[];
    note?: string;
  };
}

export interface PhoneAnalysis {
  raw: string;
  isValid: boolean;
  isPossible: boolean;
  e164?: string;
  international?: string;
  national?: string;
  nationalNumber?: string;
  countryCode?: string;
  callingCode?: string;
  lineType?: string;
  carrier?: string;
  carrierSource?: "offline_prefix" | "numverify_live";
  regionLocation?: string;
  timezones?: string[];
  callerNameNote: string;
  note: string;
}

export interface FootprintScanResult {
  scannedAt: string;
  parsed: ParsedIdentifier;
  emailAnalysis?: EmailAnalysis;
  phoneAnalysis?: PhoneAnalysis;
  platforms: PlatformPresenceItem[];
  manualChecks: PlatformPresenceItem[];
  recommendations: string[];
}

export interface AuditFinding {
  id: string;
  category: "email" | "phone" | "username" | "url" | "app_permission" | "location";
  value: string;
  sourceFile: string;
  context: string;
  riskLevel: "high" | "medium" | "low";
}

export interface SelfAuditReport {
  analyzedAt: string;
  filesProcessed: Array<{ name: string; sizeBytes: number; format: "json" | "csv" | "txt" }>;
  detectedSource: "instagram" | "linkedin" | "snapchat" | "google" | "generic";
  identifiers: {
    emails: string[];
    phones: string[];
    usernames: string[];
    urls: string[];
  };
  findings: AuditFinding[];
  checklist: Array<{
    title: string;
    detail: string;
    priority: "high" | "medium" | "low";
  }>;
}
