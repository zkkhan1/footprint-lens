import { createHash } from "node:crypto";
import dns from "node:dns/promises";
import type { CountryCode } from "libphonenumber-js/max";
import type {
  EmailAnalysis,
  FootprintScanResult,
  ParsedIdentifier,
  PlatformPresenceItem,
} from "./footprint-types";
import { analyzePhoneNumber } from "./phone-check";

const REQUEST_HEADERS = {
  "User-Agent": "FootprintLens/0.1 (Privacy Self-Audit; +https://github.com)",
  Accept: "application/json",
};

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "10minutemail.com",
  "tempmail.com",
  "temp-mail.org",
  "yopmail.com",
  "trashmail.com",
  "sharklasers.com",
  "dispostable.com",
  "getnada.com",
  "maildrop.cc",
]);

function inferMailProvider(exchanges: string[]): string {
  const joined = exchanges.join(" ").toLowerCase();
  if (!joined) return "No MX records found";
  if (joined.includes("google.com") || joined.includes("googlemail.com")) {
    return "Google Workspace / Gmail";
  }
  if (joined.includes("outlook.com") || joined.includes("protection.outlook.com")) {
    return "Microsoft 365 / Outlook";
  }
  if (joined.includes("protonmail.ch") || joined.includes("proton.ch")) {
    return "Proton Mail";
  }
  if (joined.includes("icloud.com") || joined.includes("me.com")) {
    return "Apple iCloud Mail";
  }
  if (joined.includes("yahoodns.net")) {
    return "Yahoo Mail";
  }
  if (joined.includes("zoho.com") || joined.includes("zoho.eu")) {
    return "Zoho Mail";
  }
  if (joined.includes("messagingengine.com")) {
    return "Fastmail";
  }
  if (joined.includes("mimecast") || joined.includes("pphosted")) {
    return "Enterprise Gateway (Mimecast / Proofpoint)";
  }
  return exchanges[0];
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, {
    ...init,
    headers: { ...REQUEST_HEADERS, ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(5500),
    cache: "no-store",
  });
}

async function checkGravatarByEmail(email: string): Promise<EmailAnalysis["gravatar"]> {
  const hash = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
  const profileUrl = `https://gravatar.com/${hash}`;
  const avatarUrl = `https://www.gravatar.com/avatar/${hash}?d=404&s=128`;

  try {
    const res = await fetchWithTimeout(`https://en.gravatar.com/${hash}.json`);
    if (res.status === 200) {
      const json = (await res.json()) as {
        entry?: Array<{ displayName?: string; preferredUsername?: string; profileUrl?: string }>;
      };
      const entry = json.entry?.[0];
      return {
        found: true,
        profileUrl: entry?.profileUrl ?? profileUrl,
        avatarUrl,
        displayName: entry?.displayName ?? entry?.preferredUsername,
      };
    }
    return { found: false };
  } catch {
    return { found: false };
  }
}

async function checkGithubByEmail(email: string): Promise<EmailAnalysis["githubPublicMatch"]> {
  try {
    const res = await fetchWithTimeout(
      `https://api.github.com/search/users?q=${encodeURIComponent(email)}+in:email`
    );
    if (!res.ok) return { found: false };
    const data = (await res.json()) as {
      total_count?: number;
      items?: Array<{ login: string; html_url: string; avatar_url: string }>;
    };
    const first = data.items?.[0];
    if (!first) return { found: false };
    return {
      found: true,
      username: first.login,
      profileUrl: first.html_url,
      avatarUrl: first.avatar_url,
    };
  } catch {
    return { found: false };
  }
}

async function checkHibpBreaches(
  email: string,
  hibpApiKey?: string
): Promise<EmailAnalysis["breachCheck"]> {
  const key = hibpApiKey?.trim() || process.env.HIBP_API_KEY?.trim();
  if (!key) {
    return {
      status: "configured_required",
      breaches: [],
      note: "Add an optional Have I Been Pwned API key in Settings or .env.local to check breach exposure.",
    };
  }

  try {
    const res = await fetchWithTimeout(
      `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(
        email
      )}?truncateResponse=false`,
      {
        headers: {
          "hibp-api-key": key,
          "User-Agent": "FootprintLens/0.1",
        },
      }
    );

    if (res.status === 404) {
      return {
        status: "clean",
        breaches: [],
        note: "No breaches returned by Have I Been Pwned for this email.",
      };
    }

    if (!res.ok) {
      return {
        status: "unverified",
        breaches: [],
        note: `HIBP returned HTTP ${res.status}. Verify your API key or rate limit.`,
      };
    }

    const items = (await res.json()) as Array<{
      Name: string;
      Domain: string;
      BreachDate: string;
      DataClasses: string[];
    }>;

    return {
      status: items.length > 0 ? "exposed" : "clean",
      breaches: items.map((b) => ({
        name: b.Name,
        domain: b.Domain,
        breachDate: b.BreachDate,
        dataClasses: b.DataClasses,
      })),
      note: `Found in ${items.length} breach dataset(s) via Have I Been Pwned.`,
    };
  } catch {
    return {
      status: "unverified",
      breaches: [],
      note: "Could not reach Have I Been Pwned API within timeout.",
    };
  }
}

export async function analyzeEmail(
  email: string,
  domain: string,
  hibpApiKey?: string
): Promise<EmailAnalysis> {
  const [mxRes, txtRes, dmarcRes, gravatar, githubMatch, breachCheck] =
    await Promise.all([
      dns.resolveMx(domain).catch(() => []),
      dns.resolveTxt(domain).catch(() => []),
      dns.resolveTxt(`_dmarc.${domain}`).catch(() => []),
      checkGravatarByEmail(email),
      checkGithubByEmail(email),
      checkHibpBreaches(email, hibpApiKey),
    ]);

  const sortedMx = [...mxRes].sort((a, b) => a.priority - b.priority);
  const flatTxt = txtRes.map((parts) => parts.join("")).join(" ").toLowerCase();
  const flatDmarc = dmarcRes.map((parts) => parts.join("")).join(" ").toLowerCase();

  return {
    email,
    domain,
    isDisposable: DISPOSABLE_DOMAINS.has(domain.toLowerCase()),
    mxRecords: sortedMx.map((r) => ({ exchange: r.exchange, priority: r.priority })),
    mailProvider: inferMailProvider(sortedMx.map((r) => r.exchange)),
    hasSpf: flatTxt.includes("v=spf1"),
    hasDmarc: flatDmarc.includes("v=dmarc1"),
    gravatar,
    githubPublicMatch: githubMatch,
    breachCheck,
  };
}

async function checkGithubHandle(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://github.com/${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(
      `https://api.github.com/users/${encodeURIComponent(handle)}`
    );
    if (res.status === 404) {
      return {
        id: "github",
        platform: "GitHub",
        category: "developer",
        status: "not_found",
        profileUrl: url,
        summary: "No public GitHub account with this username.",
        verifiedVia: "public_api",
      };
    }
    if (!res.ok) {
      return {
        id: "github",
        platform: "GitHub",
        category: "developer",
        status: "unverified",
        profileUrl: url,
        summary: `GitHub API returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const data = (await res.json()) as {
      name?: string;
      bio?: string;
      avatar_url?: string;
      followers?: number;
      public_repos?: number;
      html_url?: string;
    };
    return {
      id: "github",
      platform: "GitHub",
      category: "developer",
      status: "found",
      profileUrl: data.html_url ?? url,
      summary: `Public GitHub profile (${data.public_repos ?? 0} repos, ${data.followers ?? 0} followers).`,
      avatarUrl: data.avatar_url,
      displayName: data.name ?? handle,
      bio: data.bio ?? undefined,
      followers: data.followers,
      publicRepos: data.public_repos,
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "github",
      platform: "GitHub",
      category: "developer",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking GitHub public API.",
      verifiedVia: "public_api",
    };
  }
}

async function checkGitlabHandle(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://gitlab.com/${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(
      `https://gitlab.com/api/v4/users?username=${encodeURIComponent(handle)}`
    );
    if (!res.ok) {
      return {
        id: "gitlab",
        platform: "GitLab",
        category: "developer",
        status: "unverified",
        profileUrl: url,
        summary: `GitLab API returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const users = (await res.json()) as Array<{
      name?: string;
      username?: string;
      avatar_url?: string;
      web_url?: string;
    }>;
    const match = users[0];
    if (!match) {
      return {
        id: "gitlab",
        platform: "GitLab",
        category: "developer",
        status: "not_found",
        profileUrl: url,
        summary: "No public GitLab account found for this username.",
        verifiedVia: "public_api",
      };
    }
    return {
      id: "gitlab",
      platform: "GitLab",
      category: "developer",
      status: "found",
      profileUrl: match.web_url ?? url,
      summary: "Public GitLab user record found.",
      avatarUrl: match.avatar_url,
      displayName: match.name ?? match.username,
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "gitlab",
      platform: "GitLab",
      category: "developer",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking GitLab public API.",
      verifiedVia: "public_api",
    };
  }
}

async function checkDevToHandle(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://dev.to/${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(
      `https://dev.to/api/users/by_username?url=${encodeURIComponent(handle)}`
    );
    if (res.status === 404) {
      return {
        id: "devto",
        platform: "DEV Community",
        category: "developer",
        status: "not_found",
        profileUrl: url,
        summary: "No public DEV.to profile found.",
        verifiedVia: "public_api",
      };
    }
    if (!res.ok) {
      return {
        id: "devto",
        platform: "DEV Community",
        category: "developer",
        status: "unverified",
        profileUrl: url,
        summary: `DEV.to API returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const data = (await res.json()) as {
      name?: string;
      summary?: string;
      profile_image?: string;
    };
    return {
      id: "devto",
      platform: "DEV Community",
      category: "developer",
      status: "found",
      profileUrl: url,
      summary: "Public DEV Community profile found.",
      displayName: data.name ?? handle,
      bio: data.summary ?? undefined,
      avatarUrl: data.profile_image,
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "devto",
      platform: "DEV Community",
      category: "developer",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking DEV.to public API.",
      verifiedVia: "public_api",
    };
  }
}

async function checkHackerNewsHandle(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://news.ycombinator.com/user?id=${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(
      `https://hacker-news.firebaseio.com/v0/user/${encodeURIComponent(handle)}.json`
    );
    if (!res.ok) {
      return {
        id: "hackernews",
        platform: "Hacker News",
        category: "community",
        status: "unverified",
        profileUrl: url,
        summary: `HN API returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const data = (await res.json()) as { id?: string; karma?: number; about?: string } | null;
    if (!data || !data.id) {
      return {
        id: "hackernews",
        platform: "Hacker News",
        category: "community",
        status: "not_found",
        profileUrl: url,
        summary: "No Hacker News user found.",
        verifiedVia: "public_api",
      };
    }
    return {
      id: "hackernews",
      platform: "Hacker News",
      category: "community",
      status: "found",
      profileUrl: url,
      summary: `Public Hacker News account (${data.karma ?? 0} karma).`,
      displayName: data.id,
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "hackernews",
      platform: "Hacker News",
      category: "community",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking Hacker News Firebase API.",
      verifiedVia: "public_api",
    };
  }
}

async function checkRedditHandle(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://www.reddit.com/user/${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(
      `https://www.reddit.com/user/${encodeURIComponent(handle)}/about.json`
    );
    if (res.status === 404) {
      return {
        id: "reddit",
        platform: "Reddit",
        category: "community",
        status: "not_found",
        profileUrl: url,
        summary: "No public Reddit user found.",
        verifiedVia: "public_endpoint",
      };
    }
    if (!res.ok) {
      return {
        id: "reddit",
        platform: "Reddit",
        category: "community",
        status: "unverified",
        profileUrl: url,
        summary: `Reddit returned HTTP ${res.status} (verify manually).`,
        verifiedVia: "public_endpoint",
      };
    }
    const json = (await res.json()) as {
      data?: { name?: string; total_karma?: number; is_suspended?: boolean };
    };
    if (json.data?.is_suspended) {
      return {
        id: "reddit",
        platform: "Reddit",
        category: "community",
        status: "found",
        profileUrl: url,
        summary: "Reddit username exists (currently suspended).",
        verifiedVia: "public_endpoint",
      };
    }
    return {
      id: "reddit",
      platform: "Reddit",
      category: "community",
      status: "found",
      profileUrl: url,
      summary: `Public Reddit account (${json.data?.total_karma ?? 0} total karma).`,
      displayName: json.data?.name ?? handle,
      verifiedVia: "public_endpoint",
    };
  } catch {
    return {
      id: "reddit",
      platform: "Reddit",
      category: "community",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking Reddit public profile endpoint.",
      verifiedVia: "public_endpoint",
    };
  }
}

async function checkKeybaseHandle(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://keybase.io/${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(
      `https://keybase.io/_/api/1.0/user/lookup.json?usernames=${encodeURIComponent(handle)}`
    );
    if (!res.ok) {
      return {
        id: "keybase",
        platform: "Keybase",
        category: "identity",
        status: "unverified",
        profileUrl: url,
        summary: `Keybase returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const json = (await res.json()) as {
      them?: Array<{ basics?: { username?: string }; profile?: { full_name?: string; bio?: string } } | null>;
    };
    const match = json.them?.[0];
    if (!match) {
      return {
        id: "keybase",
        platform: "Keybase",
        category: "identity",
        status: "not_found",
        profileUrl: url,
        summary: "No Keybase identity found.",
        verifiedVia: "public_api",
      };
    }
    return {
      id: "keybase",
      platform: "Keybase",
      category: "identity",
      status: "found",
      profileUrl: url,
      summary: "Public Keybase cryptographic identity found.",
      displayName: match.profile?.full_name ?? match.basics?.username ?? handle,
      bio: match.profile?.bio ?? undefined,
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "keybase",
      platform: "Keybase",
      category: "identity",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking Keybase public API.",
      verifiedVia: "public_api",
    };
  }
}

async function checkNpmMaintainer(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://www.npmjs.com/~${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(
      `https://registry.npmjs.org/-/v1/search?text=maintainer:${encodeURIComponent(handle)}&size=1`
    );
    if (!res.ok) {
      return {
        id: "npm",
        platform: "npm Registry",
        category: "developer",
        status: "unverified",
        profileUrl: url,
        summary: `npm registry returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const json = (await res.json()) as { total?: number };
    const total = json.total ?? 0;
    return {
      id: "npm",
      platform: "npm Registry",
      category: "developer",
      status: total > 0 ? "found" : "not_found",
      profileUrl: url,
      summary:
        total > 0
          ? `Maintains ${total} public package(s) on npm.`
          : "No public npm packages maintained under this handle.",
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "npm",
      platform: "npm Registry",
      category: "developer",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking npm registry.",
      verifiedVia: "public_api",
    };
  }
}

function buildManualChecks(parsed: ParsedIdentifier): PlatformPresenceItem[] {
  const items: PlatformPresenceItem[] = [];
  const handle = parsed.candidateHandle;

  if (handle) {
    items.push(
      {
        id: "manual-linkedin",
        platform: "LinkedIn",
        category: "social",
        status: "manual_only",
        profileUrl: `https://www.linkedin.com/in/${encodeURIComponent(handle)}`,
        summary:
          "Requires signed-in browser inspection (LinkedIn restricts automated scraping).",
        verifiedVia: "manual_link",
      },
      {
        id: "manual-instagram",
        platform: "Instagram",
        category: "social",
        status: "manual_only",
        profileUrl: `https://www.instagram.com/${encodeURIComponent(handle)}/`,
        summary:
          "Requires manual browser check (Instagram blocks automated unauthenticated lookups).",
        verifiedVia: "manual_link",
      },
      {
        id: "manual-snapchat",
        platform: "Snapchat",
        category: "social",
        status: "manual_only",
        profileUrl: `https://www.snapchat.com/add/${encodeURIComponent(handle)}`,
        summary: "Open directly in browser or Snapchat to inspect public profile status.",
        verifiedVia: "manual_link",
      },
      {
        id: "manual-search-handle",
        platform: "Web Search (Handle)",
        category: "search",
        status: "manual_only",
        profileUrl: `https://duckduckgo.com/?q=${encodeURIComponent(`"${handle}"`)}`,
        summary: `Search public web mentions of "${handle}".`,
        verifiedVia: "manual_link",
      }
    );
  }

  if (parsed.kind === "email") {
    items.push({
      id: "manual-search-email",
      platform: "Web Search (Email)",
      category: "search",
      status: "manual_only",
      profileUrl: `https://duckduckgo.com/?q=${encodeURIComponent(`"${parsed.normalized}"`)}`,
      summary: "Check whether this email appears verbatim on public web pages.",
      verifiedVia: "manual_link",
    });
  }

  if (parsed.kind === "phone") {
    items.push({
      id: "manual-search-phone",
      platform: "Web Search (Phone)",
      category: "search",
      status: "manual_only",
      profileUrl: `https://duckduckgo.com/?q=${encodeURIComponent(`"${parsed.normalized}"`)}`,
      summary: "Check whether this phone number is indexed on public directories or sites.",
      verifiedVia: "manual_link",
    });
  }

  return items;
}

function buildRecommendations(
  parsed: ParsedIdentifier,
  platforms: PlatformPresenceItem[],
  emailAnalysis?: EmailAnalysis
): string[] {
  const recs: string[] = [];
  const foundCount = platforms.filter((p) => p.status === "found").length;

  if (foundCount >= 3) {
    recs.push(
      `The handle "${parsed.candidateHandle}" appears across ${foundCount} public platforms. Consider using unique handles across sensitive and public accounts to reduce cross-platform correlation.`
    );
  }

  if (emailAnalysis) {
    if (emailAnalysis.gravatar?.found) {
      recs.push(
        "A public Gravatar profile is linked to this email hash, exposing your avatar/display name to any site supporting Gravatar."
      );
    }
    if (emailAnalysis.githubPublicMatch?.found) {
      recs.push(
        `This email is publicly indexed on GitHub (@${emailAnalysis.githubPublicMatch.username}). Enable GitHub's private noreply email if unintentional.`
      );
    }
    if (emailAnalysis.breachCheck.status === "exposed") {
      recs.push(
        "This email appeared in known breach datasets. Rotate reused passwords and enable hardware/app-based MFA."
      );
    }
    if (!emailAnalysis.hasDmarc && !emailAnalysis.isDisposable) {
      recs.push(
        `Domain "${emailAnalysis.domain}" has no DMARC TXT record detected, increasing spoofing risk if you own this custom domain.`
      );
    }
  }

  if (parsed.kind === "phone") {
    recs.push(
      "Phone numbers are frequently used for account recovery and social discovery. Review LinkedIn, Instagram, and Snapchat 'Find me by phone number' privacy settings."
    );
  }

  if (parsed.kind === "social_url") {
    recs.push(
      "For LinkedIn, Instagram, and Snapchat, download your official account data archive and run it in the Self-Audit tab to inspect private login IPs, connected apps, and exposed contact info locally."
    );
  }

  if (recs.length === 0) {
    recs.push(
      "Minimal public developer/community footprint detected for this query. Run a Self-Audit export check to inspect private platform settings."
    );
  }

  return recs;
}

export async function runFootprintScan(
  parsed: ParsedIdentifier,
  options?: { hibpApiKey?: string; defaultCountry?: CountryCode }
): Promise<FootprintScanResult> {
  const emailPromise =
    parsed.kind === "email" && parsed.emailDomain
      ? analyzeEmail(parsed.normalized, parsed.emailDomain, options?.hibpApiKey)
      : Promise.resolve(undefined);

  const phoneAnalysis =
    parsed.kind === "phone"
      ? analyzePhoneNumber(parsed.raw, options?.defaultCountry ?? "US")
      : undefined;

  const handle = parsed.candidateHandle;
  const platformPromise = handle
    ? Promise.all([
        checkGithubHandle(handle),
        checkGitlabHandle(handle),
        checkDevToHandle(handle),
        checkHackerNewsHandle(handle),
        checkRedditHandle(handle),
        checkKeybaseHandle(handle),
        checkNpmMaintainer(handle),
      ])
    : Promise.resolve([]);

  const [emailAnalysis, platforms] = await Promise.all([emailPromise, platformPromise]);
  const manualChecks = buildManualChecks(parsed);
  const recommendations = buildRecommendations(parsed, platforms, emailAnalysis);

  return {
    scannedAt: new Date().toISOString(),
    parsed,
    emailAnalysis,
    phoneAnalysis,
    platforms,
    manualChecks,
    recommendations,
  };
}
