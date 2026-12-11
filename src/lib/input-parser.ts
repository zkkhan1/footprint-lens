import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";
import type { ParsedIdentifier, SourcePlatformHint } from "./footprint-types";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

const PLATFORM_PREFIXES: Array<{
  prefixes: string[];
  platform: SourcePlatformHint;
  urlBuilder: (handle: string) => string;
}> = [
  {
    prefixes: ["li:", "linkedin:"],
    platform: "linkedin",
    urlBuilder: (h) => `https://www.linkedin.com/in/${encodeURIComponent(h)}`,
  },
  {
    prefixes: ["ig:", "insta:", "instagram:"],
    platform: "instagram",
    urlBuilder: (h) => `https://www.instagram.com/${encodeURIComponent(h)}`,
  },
  {
    prefixes: ["sc:", "snap:", "snapchat:"],
    platform: "snapchat",
    urlBuilder: (h) => `https://www.snapchat.com/add/${encodeURIComponent(h)}`,
  },
  {
    prefixes: ["gh:", "github:"],
    platform: "github",
    urlBuilder: (h) => `https://github.com/${encodeURIComponent(h)}`,
  },
];

function stripAtAndSlashes(value: string): string {
  return value.trim().replace(/^@+/, "").replace(/^\/+|\/+$/g, "");
}

function tryParseSocialUrl(raw: string): ParsedIdentifier | null {
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const segments = url.pathname.split("/").filter(Boolean);

  if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
    const inIdx = segments.indexOf("in");
    const pubIdx = segments.indexOf("pub");
    const rawHandle =
      inIdx >= 0 && segments[inIdx + 1]
        ? segments[inIdx + 1]
        : pubIdx >= 0 && segments[pubIdx + 1]
          ? segments[pubIdx + 1]
          : segments[0] ?? "";
    const handle = stripAtAndSlashes(rawHandle);
    return {
      raw,
      kind: "social_url",
      normalized: handle
        ? `https://www.linkedin.com/in/${handle}`
        : url.toString(),
      sourcePlatform: "linkedin",
      candidateHandle: handle || undefined,
      displayLabel: handle ? `LinkedIn · ${handle}` : "LinkedIn Profile",
    };
  }

  if (host === "instagram.com" || host === "instagr.am") {
    const reserved = new Set(["p", "reel", "reels", "stories", "explore", "accounts"]);
    const first = segments[0] ?? "";
    const handle = first && !reserved.has(first.toLowerCase()) ? stripAtAndSlashes(first) : "";
    return {
      raw,
      kind: "social_url",
      normalized: handle ? `https://www.instagram.com/${handle}` : url.toString(),
      sourcePlatform: "instagram",
      candidateHandle: handle || undefined,
      displayLabel: handle ? `Instagram · @${handle}` : "Instagram URL",
    };
  }

  if (host === "snapchat.com" || host === "t.snapchat.com") {
    const addIdx = segments.indexOf("add");
    const first = addIdx >= 0 && segments[addIdx + 1] ? segments[addIdx + 1] : segments[0] ?? "";
    const handle = stripAtAndSlashes(first);
    return {
      raw,
      kind: "social_url",
      normalized: handle ? `https://www.snapchat.com/add/${handle}` : url.toString(),
      sourcePlatform: "snapchat",
      candidateHandle: handle || undefined,
      displayLabel: handle ? `Snapchat · ${handle}` : "Snapchat URL",
    };
  }

  if (host === "github.com") {
    const handle = stripAtAndSlashes(segments[0] ?? "");
    return {
      raw,
      kind: "social_url",
      normalized: handle ? `https://github.com/${handle}` : url.toString(),
      sourcePlatform: "github",
      candidateHandle: handle || undefined,
      displayLabel: handle ? `GitHub · @${handle}` : "GitHub URL",
    };
  }

  return null;
}

function looksLikePhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^[+\d()\s.-]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

/**
 * Automatically classifies an email, phone number, social URL, prefixed handle
 * (e.g. `ig:user`, `snap:user`, `li:user`), or plain username into a normalized descriptor.
 */
export function parseIdentifierInput(
  input: string,
  defaultCountry: CountryCode = "US"
): ParsedIdentifier {
  const raw = input.trim();
  if (!raw) {
    throw new Error("Please enter an email, phone number, username, or profile URL.");
  }

  if (EMAIL_REGEX.test(raw)) {
    const normalized = raw.toLowerCase();
    const [localPart, domain] = normalized.split("@");
    return {
      raw,
      kind: "email",
      normalized,
      sourcePlatform: "generic",
      emailLocalPart: localPart,
      emailDomain: domain,
      candidateHandle: localPart.replace(/[+.].*$/, (m) => (m.startsWith("+") ? "" : m)),
      displayLabel: `Email · ${normalized}`,
    };
  }

  const lower = raw.toLowerCase();
  for (const entry of PLATFORM_PREFIXES) {
    const matched = entry.prefixes.find((p) => lower.startsWith(p));
    if (matched) {
      const handle = stripAtAndSlashes(raw.slice(matched.length));
      if (!handle) {
        throw new Error(`Please provide a handle after "${matched}".`);
      }
      return {
        raw,
        kind: "social_url",
        normalized: entry.urlBuilder(handle),
        sourcePlatform: entry.platform,
        candidateHandle: handle,
        displayLabel: `${entry.platform.charAt(0).toUpperCase() + entry.platform.slice(1)} · ${handle}`,
      };
    }
  }

  if (
    /^(https?:\/\/)?(www\.)?(linkedin\.com|instagram\.com|instagr\.am|snapchat\.com|github\.com)\//i.test(
      raw
    )
  ) {
    const parsedUrl = tryParseSocialUrl(raw);
    if (parsedUrl) return parsedUrl;
  }

  if (looksLikePhone(raw)) {
    const parsed = parsePhoneNumberFromString(raw, defaultCountry);
    return {
      raw,
      kind: "phone",
      normalized: parsed?.number ?? raw.replace(/[^\d+]/g, ""),
      sourcePlatform: "generic",
      phoneDefaultCountry: defaultCountry,
      displayLabel: `Phone · ${parsed?.formatInternational() ?? raw}`,
    };
  }

  const cleanHandle = stripAtAndSlashes(raw);
  return {
    raw,
    kind: "username",
    normalized: cleanHandle,
    sourcePlatform: "generic",
    candidateHandle: cleanHandle,
    displayLabel: `Handle · @${cleanHandle}`,
  };
}
