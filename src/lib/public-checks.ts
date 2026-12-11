import { createHash } from "node:crypto";
import dns from "node:dns/promises";
import type { CountryCode } from "libphonenumber-js/max";
import type {
  EmailAnalysis,
  FootprintScanResult,
  ParsedIdentifier,
  PhoneAnalysis,
  PlatformPresenceItem,
} from "./footprint-types";
import { analyzePhoneNumber } from "./phone-check";

const REQUEST_HEADERS = {
  "User-Agent": "FootprintLens/0.2 (Privacy Self-Audit; +https://github.com)",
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
  const normalized = email.trim().toLowerCase();
  const sha256 = createHash("sha256").update(normalized).digest("hex");
  const md5 = createHash("md5").update(normalized).digest("hex");

  for (const hash of [sha256, md5]) {
    try {
      const res = await fetchWithTimeout(`https://en.gravatar.com/${hash}.json`);
      if (res.status !== 200) continue;
      const json = (await res.json()) as {
        entry?: Array<{
          displayName?: string;
          preferredUsername?: string;
          profileUrl?: string;
          accounts?: Array<{ shortname?: string; url?: string }>;
        }>;
      };
      const entry = json.entry?.[0];
      return {
        found: true,
        profileUrl: entry?.profileUrl ?? `https://gravatar.com/${hash}`,
        avatarUrl: `https://www.gravatar.com/avatar/${hash}?d=404&s=128`,
        displayName: entry?.displayName ?? entry?.preferredUsername,
        linkedAccounts: (entry?.accounts ?? [])
          .filter((a): a is { shortname: string; url: string } => Boolean(a.shortname && a.url))
          .slice(0, 6),
      };
    } catch {
      // try next hash format
    }
  }
  return { found: false };
}

async function checkOpenPgpByEmail(email: string): Promise<EmailAnalysis["openPgpKey"]> {
  const lookupUrl = `https://keys.openpgp.org/vks/v1/by-email/${encodeURIComponent(email)}`;
  try {
    const res = await fetchWithTimeout(lookupUrl, {
      headers: { Accept: "application/pgp-keys, text/plain" },
    });
    return {
      found: res.status === 200,
      lookupUrl: `https://keys.openpgp.org/search?q=${encodeURIComponent(email)}`,
    };
  } catch {
    return {
      found: false,
      lookupUrl: `https://keys.openpgp.org/search?q=${encodeURIComponent(email)}`,
    };
  }
}

async function checkGithubByEmail(email: string): Promise<EmailAnalysis["githubPublicMatch"]> {
  try {
    const userRes = await fetchWithTimeout(
      `https://api.github.com/search/users?q=${encodeURIComponent(email)}+in:email`
    );
    if (userRes.ok) {
      const data = (await userRes.json()) as {
        items?: Array<{ login: string; html_url: string; avatar_url: string }>;
      };
      const first = data.items?.[0];
      if (first) {
        return {
          found: true,
          username: first.login,
          profileUrl: first.html_url,
          avatarUrl: first.avatar_url,
          matchedVia: "profile",
        };
      }
    }

    const commitRes = await fetchWithTimeout(
      `https://api.github.com/search/commits?q=${encodeURIComponent(`author-email:${email}`)}&per_page=1`
    );
    if (commitRes.ok) {
      const commitData = (await commitRes.json()) as {
        items?: Array<{
          author?: { login?: string; html_url?: string; avatar_url?: string } | null;
        }>;
      };
      const author = commitData.items?.[0]?.author;
      if (author?.login) {
        return {
          found: true,
          username: author.login,
          profileUrl: author.html_url,
          avatarUrl: author.avatar_url,
          matchedVia: "commit_history",
        };
      }
    }
    return { found: false };
  } catch {
    return { found: false };
  }
}

async function checkXposedOrNot(email: string): Promise<EmailAnalysis["breachCheck"]> {
  try {
    const res = await fetchWithTimeout(
      `https://api.xposedornot.com/v1/breach-analytics?email=${encodeURIComponent(email)}`
    );

    if (res.status === 404) {
      return {
        status: "clean",
        source: "XposedOrNot (Free)",
        breaches: [],
        note: "No breaches returned by XposedOrNot for this email.",
      };
    }

    if (!res.ok) {
      return {
        status: "unverified",
        source: "XposedOrNot (Free)",
        breaches: [],
        note: `XposedOrNot returned HTTP ${res.status} (rate limit or temporary issue).`,
      };
    }

    const data = (await res.json()) as {
      Error?: string;
      BreachesSummary?: { site?: string };
      PastesSummary?: { cnt?: number };
      BreachMetrics?: {
        risk?: Array<{ risk_label?: string; risk_score?: number }>;
      };
      ExposedBreaches?: {
        breaches_details?: Array<{
          breach?: string;
          domain?: string;
          xposed_date?: string;
          xposed_data?: string;
          industry?: string;
        }>;
      };
    };

    if (data.Error === "Not found") {
      return {
        status: "clean",
        source: "XposedOrNot (Free)",
        breaches: [],
        note: "No breaches returned by XposedOrNot for this email.",
      };
    }

    const risk = data.BreachMetrics?.risk?.[0];
    const pasteCount = data.PastesSummary?.cnt ?? 0;
    const detailed = data.ExposedBreaches?.breaches_details ?? [];

    if (detailed.length > 0) {
      const breaches = detailed.map((b) => ({
        name: b.breach ?? "Unknown Breach",
        domain: b.domain,
        breachDate: b.xposed_date,
        industry: b.industry,
        dataClasses: (b.xposed_data ?? "")
          .split(/[;,]/)
          .map((s) => s.trim())
          .filter(Boolean),
      }));
      return {
        status: "exposed",
        source: "XposedOrNot (Free)",
        riskLabel: risk?.risk_label,
        riskScore: risk?.risk_score,
        pasteCount,
        breaches,
        note: `Found in ${breaches.length} public breach dataset(s) via XposedOrNot${risk?.risk_label ? ` (Risk: ${risk.risk_label})` : ""}.`,
      };
    }

    const summarySites = (data.BreachesSummary?.site ?? "")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    if (summarySites.length > 0) {
      return {
        status: "exposed",
        source: "XposedOrNot (Free)",
        riskLabel: risk?.risk_label,
        riskScore: risk?.risk_score,
        pasteCount,
        breaches: summarySites.map((name) => ({ name, dataClasses: [] })),
        note: `Found in ${summarySites.length} public breach dataset(s) via XposedOrNot.`,
      };
    }

    return {
      status: "clean",
      source: "XposedOrNot (Free)",
      pasteCount,
      breaches: [],
      note: "No breaches returned by XposedOrNot for this email.",
    };
  } catch {
    return {
      status: "unverified",
      source: "XposedOrNot (Free)",
      breaches: [],
      note: "Could not reach XposedOrNot breach API within timeout.",
    };
  }
}

async function checkEmailRep(
  email: string,
  emailrepApiKey?: string
): Promise<EmailAnalysis["emailRep"]> {
  const key = emailrepApiKey?.trim() || process.env.EMAILREP_API_KEY?.trim();
  if (!key) {
    return {
      configured: false,
      note: "Optional: add an EmailRep.io key in Settings to enrich social profiles & reputation.",
    };
  }

  try {
    const res = await fetchWithTimeout(
      `https://emailrep.io/${encodeURIComponent(email)}`,
      {
        headers: {
          Key: key,
          "User-Agent": "FootprintLens/0.2",
        },
      }
    );
    if (!res.ok) {
      return {
        configured: true,
        note: `EmailRep returned HTTP ${res.status}.`,
      };
    }
    const data = (await res.json()) as {
      reputation?: string;
      suspicious?: boolean;
      references?: number;
      details?: {
        first_seen?: string;
        last_seen?: string;
        profiles?: string[];
      };
    };
    return {
      configured: true,
      reputation: data.reputation,
      suspicious: data.suspicious,
      references: data.references,
      firstSeen: data.details?.first_seen,
      lastSeen: data.details?.last_seen,
      profiles: data.details?.profiles ?? [],
    };
  } catch {
    return {
      configured: true,
      note: "Timed out querying EmailRep.io.",
    };
  }
}

async function checkHibpBreaches(
  email: string,
  hibpApiKey?: string
): Promise<EmailAnalysis["breachCheck"]> {
  const key = hibpApiKey?.trim() || process.env.HIBP_API_KEY?.trim();
  if (!key) {
    return checkXposedOrNot(email);
  }

  try {
    const res = await fetchWithTimeout(
      `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(
        email
      )}?truncateResponse=false`,
      {
        headers: {
          "hibp-api-key": key,
          "User-Agent": "FootprintLens/0.2",
        },
      }
    );

    if (res.status === 404) {
      return {
        status: "clean",
        source: "Have I Been Pwned",
        breaches: [],
        note: "No breaches returned by Have I Been Pwned for this email.",
      };
    }

    if (!res.ok) {
      return checkXposedOrNot(email);
    }

    const items = (await res.json()) as Array<{
      Name: string;
      Domain: string;
      BreachDate: string;
      DataClasses: string[];
    }>;

    return {
      status: items.length > 0 ? "exposed" : "clean",
      source: "Have I Been Pwned",
      breaches: items.map((b) => ({
        name: b.Name,
        domain: b.Domain,
        breachDate: b.BreachDate,
        dataClasses: b.DataClasses,
      })),
      note: `Found in ${items.length} breach dataset(s) via Have I Been Pwned.`,
    };
  } catch {
    return checkXposedOrNot(email);
  }
}

export async function analyzeEmail(
  email: string,
  domain: string,
  hibpApiKey?: string,
  emailrepApiKey?: string
): Promise<EmailAnalysis> {
  const [
    mxRes,
    txtRes,
    dmarcRes,
    gravatar,
    openPgpKey,
    githubMatch,
    breachCheck,
    emailRep,
  ] = await Promise.all([
    dns.resolveMx(domain).catch(() => []),
    dns.resolveTxt(domain).catch(() => []),
    dns.resolveTxt(`_dmarc.${domain}`).catch(() => []),
    checkGravatarByEmail(email),
    checkOpenPgpByEmail(email),
    checkGithubByEmail(email),
    checkHibpBreaches(email, hibpApiKey),
    checkEmailRep(email, emailrepApiKey),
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
    openPgpKey,
    githubPublicMatch: githubMatch,
    breachCheck,
    emailRep,
  };
}

async function checkTelegramHandle(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://t.me/${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; FootprintLens/0.2)",
        Accept: "text/html",
      },
    });
    if (!res.ok) {
      return {
        id: "telegram",
        platform: "Telegram",
        category: "social",
        status: "unverified",
        profileUrl: url,
        summary: `Telegram returned HTTP ${res.status}.`,
        verifiedVia: "public_endpoint",
      };
    }
    const html = await res.text();
    const titleMatch = html.match(
      /<div class="tgme_page_title"[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/i
    );
    if (!titleMatch) {
      return {
        id: "telegram",
        platform: "Telegram",
        category: "social",
        status: "not_found",
        profileUrl: url,
        summary: "No public Telegram user or channel found.",
        verifiedVia: "public_endpoint",
      };
    }
    const displayName = titleMatch[1].replace(/<[^>]+>/g, "").trim() || handle;
    return {
      id: "telegram",
      platform: "Telegram",
      category: "social",
      status: "found",
      profileUrl: url,
      summary: `Public Telegram profile/channel (${displayName}).`,
      displayName,
      verifiedVia: "public_endpoint",
    };
  } catch {
    return {
      id: "telegram",
      platform: "Telegram",
      category: "social",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking t.me public preview.",
      verifiedVia: "public_endpoint",
    };
  }
}

async function checkLinktreeHandle(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://linktr.ee/${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        Accept: "text/html",
      },
    });
    if (res.status === 404) {
      return {
        id: "linktree",
        platform: "Linktree",
        category: "identity",
        status: "not_found",
        profileUrl: url,
        summary: "No Linktree bio page found.",
        verifiedVia: "public_endpoint",
      };
    }
    if (res.status === 200) {
      return {
        id: "linktree",
        platform: "Linktree",
        category: "identity",
        status: "found",
        profileUrl: url,
        summary: "Public Linktree hub found (often links Instagram/LinkedIn/YouTube).",
        verifiedVia: "public_endpoint",
      };
    }
    return {
      id: "linktree",
      platform: "Linktree",
      category: "identity",
      status: "unverified",
      profileUrl: url,
      summary: `Linktree returned HTTP ${res.status}.`,
      verifiedVia: "public_endpoint",
    };
  } catch {
    return {
      id: "linktree",
      platform: "Linktree",
      category: "identity",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking Linktree.",
      verifiedVia: "public_endpoint",
    };
  }
}

async function checkBlueskyHandle(handle: string): Promise<PlatformPresenceItem> {
  const actor = handle.includes(".") ? handle : `${handle}.bsky.social`;
  const url = `https://bsky.app/profile/${encodeURIComponent(actor)}`;
  try {
    const res = await fetchWithTimeout(
      `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(actor)}`
    );
    if (res.status === 400 || res.status === 404) {
      return {
        id: "bluesky",
        platform: "Bluesky",
        category: "social",
        status: "not_found",
        profileUrl: url,
        summary: "No public Bluesky account for this handle.",
        verifiedVia: "public_api",
      };
    }
    if (!res.ok) {
      return {
        id: "bluesky",
        platform: "Bluesky",
        category: "social",
        status: "unverified",
        profileUrl: url,
        summary: `Bluesky API returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const data = (await res.json()) as {
      displayName?: string;
      description?: string;
      avatar?: string;
      followersCount?: number;
    };
    return {
      id: "bluesky",
      platform: "Bluesky",
      category: "social",
      status: "found",
      profileUrl: url,
      summary: `Public Bluesky profile (${data.followersCount ?? 0} followers).`,
      displayName: data.displayName ?? actor,
      bio: data.description,
      avatarUrl: data.avatar,
      followers: data.followersCount,
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "bluesky",
      platform: "Bluesky",
      category: "social",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking Bluesky public API.",
      verifiedVia: "public_api",
    };
  }
}

async function checkMastodonHandle(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://mastodon.social/@${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(
      `https://mastodon.social/api/v1/accounts/lookup?acct=${encodeURIComponent(handle)}`
    );
    if (res.status === 404) {
      return {
        id: "mastodon",
        platform: "Mastodon",
        category: "social",
        status: "not_found",
        profileUrl: url,
        summary: "No account on mastodon.social for this handle.",
        verifiedVia: "public_api",
      };
    }
    if (!res.ok) {
      return {
        id: "mastodon",
        platform: "Mastodon",
        category: "social",
        status: "unverified",
        profileUrl: url,
        summary: `Mastodon API returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const data = (await res.json()) as {
      display_name?: string;
      url?: string;
      avatar?: string;
      followers_count?: number;
    };
    return {
      id: "mastodon",
      platform: "Mastodon",
      category: "social",
      status: "found",
      profileUrl: data.url ?? url,
      summary: `Public Mastodon profile (${data.followers_count ?? 0} followers).`,
      displayName: data.display_name || handle,
      avatarUrl: data.avatar,
      followers: data.followers_count,
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "mastodon",
      platform: "Mastodon",
      category: "social",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking Mastodon public API.",
      verifiedVia: "public_api",
    };
  }
}

async function checkChessComHandle(handle: string): Promise<PlatformPresenceItem> {
  const clean = handle.toLowerCase();
  const url = `https://www.chess.com/member/${encodeURIComponent(clean)}`;
  try {
    const res = await fetchWithTimeout(
      `https://api.chess.com/pub/player/${encodeURIComponent(clean)}`
    );
    if (res.status === 404) {
      return {
        id: "chesscom",
        platform: "Chess.com",
        category: "gaming",
        status: "not_found",
        profileUrl: url,
        summary: "No public Chess.com player profile.",
        verifiedVia: "public_api",
      };
    }
    if (!res.ok) {
      return {
        id: "chesscom",
        platform: "Chess.com",
        category: "gaming",
        status: "unverified",
        profileUrl: url,
        summary: `Chess.com API returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const data = (await res.json()) as {
      name?: string;
      avatar?: string;
      followers?: number;
      status?: string;
    };
    return {
      id: "chesscom",
      platform: "Chess.com",
      category: "gaming",
      status: "found",
      profileUrl: url,
      summary: `Public Chess.com profile (${data.followers ?? 0} followers).`,
      displayName: data.name ?? handle,
      avatarUrl: data.avatar,
      followers: data.followers,
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "chesscom",
      platform: "Chess.com",
      category: "gaming",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking Chess.com API.",
      verifiedVia: "public_api",
    };
  }
}

async function checkRobloxHandle(handle: string): Promise<PlatformPresenceItem> {
  const fallbackUrl = `https://www.roblox.com/search/users?keyword=${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout("https://users.roblox.com/v1/usernames/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usernames: [handle], excludeBannedUsers: false }),
    });
    if (!res.ok) {
      return {
        id: "roblox",
        platform: "Roblox",
        category: "gaming",
        status: "unverified",
        profileUrl: fallbackUrl,
        summary: `Roblox API returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const json = (await res.json()) as {
      data?: Array<{ id: number; name: string; displayName: string }>;
    };
    const match = json.data?.[0];
    if (!match) {
      return {
        id: "roblox",
        platform: "Roblox",
        category: "gaming",
        status: "not_found",
        profileUrl: fallbackUrl,
        summary: "No Roblox account matches this exact username.",
        verifiedVia: "public_api",
      };
    }
    return {
      id: "roblox",
      platform: "Roblox",
      category: "gaming",
      status: "found",
      profileUrl: `https://www.roblox.com/users/${match.id}/profile`,
      summary: `Public Roblox profile (${match.displayName}).`,
      displayName: match.displayName,
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "roblox",
      platform: "Roblox",
      category: "gaming",
      status: "unverified",
      profileUrl: fallbackUrl,
      summary: "Timed out checking Roblox Users API.",
      verifiedVia: "public_api",
    };
  }
}

async function checkWikipediaHandle(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://en.wikipedia.org/wiki/User:${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(
      `https://en.wikipedia.org/w/api.php?action=query&list=users&ususers=${encodeURIComponent(
        handle
      )}&usprop=editcount|registration&format=json`
    );
    if (!res.ok) {
      return {
        id: "wikipedia",
        platform: "Wikipedia",
        category: "community",
        status: "unverified",
        profileUrl: url,
        summary: `Wikipedia API returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const json = (await res.json()) as {
      query?: { users?: Array<{ name?: string; missing?: string; editcount?: number }> };
    };
    const user = json.query?.users?.[0];
    if (!user || "missing" in user) {
      return {
        id: "wikipedia",
        platform: "Wikipedia",
        category: "community",
        status: "not_found",
        profileUrl: url,
        summary: "No English Wikipedia user account found.",
        verifiedVia: "public_api",
      };
    }
    return {
      id: "wikipedia",
      platform: "Wikipedia",
      category: "community",
      status: "found",
      profileUrl: url,
      summary: `Registered Wikipedia account (${user.editcount ?? 0} edits).`,
      displayName: user.name,
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "wikipedia",
      platform: "Wikipedia",
      category: "community",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking Wikipedia API.",
      verifiedVia: "public_api",
    };
  }
}

async function checkGravatarHandle(handle: string): Promise<PlatformPresenceItem> {
  const url = `https://gravatar.com/${encodeURIComponent(handle)}`;
  try {
    const res = await fetchWithTimeout(`https://en.gravatar.com/${encodeURIComponent(handle)}.json`);
    if (res.status === 404) {
      return {
        id: "gravatar-handle",
        platform: "Gravatar",
        category: "identity",
        status: "not_found",
        profileUrl: url,
        summary: "No Gravatar profile found for this handle.",
        verifiedVia: "public_api",
      };
    }
    if (!res.ok) {
      return {
        id: "gravatar-handle",
        platform: "Gravatar",
        category: "identity",
        status: "unverified",
        profileUrl: url,
        summary: `Gravatar returned HTTP ${res.status}.`,
        verifiedVia: "public_api",
      };
    }
    const json = (await res.json()) as {
      entry?: Array<{ displayName?: string; thumbnailUrl?: string; profileUrl?: string }>;
    };
    const entry = json.entry?.[0];
    return {
      id: "gravatar-handle",
      platform: "Gravatar",
      category: "identity",
      status: "found",
      profileUrl: entry?.profileUrl ?? url,
      summary: "Public Gravatar profile found.",
      displayName: entry?.displayName ?? handle,
      avatarUrl: entry?.thumbnailUrl,
      verifiedVia: "public_api",
    };
  } catch {
    return {
      id: "gravatar-handle",
      platform: "Gravatar",
      category: "identity",
      status: "unverified",
      profileUrl: url,
      summary: "Timed out checking Gravatar API.",
      verifiedVia: "public_api",
    };
  }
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
    const data = (await res.json()) as { id?: string; karma?: number } | null;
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

function buildManualChecks(
  parsed: ParsedIdentifier,
  phoneAnalysis?: PhoneAnalysis
): PlatformPresenceItem[] {
  const items: PlatformPresenceItem[] = [];
  const handle = parsed.candidateHandle;

  if (handle) {
    items.push(
      {
        id: "manual-instagram",
        platform: "Instagram",
        category: "social",
        status: "manual_only",
        profileUrl: `https://www.instagram.com/${encodeURIComponent(handle)}/`,
        summary:
          "Instagram requires a signed-in browser session (unauthenticated checks often show 'Sorry, this page isn't available' or a login wall).",
        verifiedVia: "manual_link",
      },
      {
        id: "manual-linkedin",
        platform: "LinkedIn",
        category: "social",
        status: "manual_only",
        profileUrl: `https://www.linkedin.com/in/${encodeURIComponent(handle)}`,
        summary:
          "Requires signed-in browser inspection (LinkedIn blocks automated profile scraping).",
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
        id: "manual-youtube",
        platform: "YouTube",
        category: "social",
        status: "manual_only",
        profileUrl: `https://www.youtube.com/@${encodeURIComponent(handle)}`,
        summary: `Check public YouTube channel @${handle}.`,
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
    const cc = phoneAnalysis?.countryCode?.toLowerCase();
    const national = phoneAnalysis?.nationalNumber;
    const e164Digits = phoneAnalysis?.e164?.replace(/^\+/, "");

    if (cc && national) {
      items.push({
        id: "manual-truecaller",
        platform: "Truecaller Caller ID",
        category: "identity",
        status: "manual_only",
        profileUrl: `https://www.truecaller.com/search/${cc}/${national}`,
        summary:
          "Open Truecaller in your browser (sign-in required) to view crowdsourced caller name & spam score.",
        verifiedVia: "manual_link",
      });
    }

    if (e164Digits) {
      items.push({
        id: "manual-whatsapp",
        platform: "WhatsApp Check",
        category: "social",
        status: "manual_only",
        profileUrl: `https://wa.me/${e164Digits}`,
        summary: "Verify in WhatsApp whether this number has an active account.",
        verifiedVia: "manual_link",
      });
    }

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
        "A public Gravatar profile is linked to this email hash, exposing your avatar and display name to any site supporting Gravatar."
      );
    }
    if (emailAnalysis.openPgpKey?.found) {
      recs.push(
        "A verified OpenPGP public key is published for this email on keys.openpgp.org."
      );
    }
    if (emailAnalysis.githubPublicMatch?.found) {
      recs.push(
        `This email is publicly indexed on GitHub (@${emailAnalysis.githubPublicMatch.username} via ${emailAnalysis.githubPublicMatch.matchedVia?.replace("_", " ")}). Enable GitHub's private noreply email if unintentional.`
      );
    }
    if (emailAnalysis.breachCheck.status === "exposed") {
      recs.push(
        `This email appeared in ${emailAnalysis.breachCheck.breaches.length} breach dataset(s). Rotate reused passwords and enable app/hardware MFA.`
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
      "For LinkedIn, Instagram, and Snapchat, download your official account data archive and run it in the Self-Audit Archive tab to inspect private login IPs, connected apps, and exposed contact info locally."
    );
  }

  if (recs.length === 0) {
    recs.push(
      "Minimal open-API footprint detected for this query. Use the manual verification links or upload your platform export in Self-Audit Archive for deeper personal inspection."
    );
  }

  return recs;
}

export async function runFootprintScan(
  parsed: ParsedIdentifier,
  options?: {
    hibpApiKey?: string;
    numverifyApiKey?: string;
    emailrepApiKey?: string;
    defaultCountry?: CountryCode;
  }
): Promise<FootprintScanResult> {
  const emailPromise =
    parsed.kind === "email" && parsed.emailDomain
      ? analyzeEmail(
          parsed.normalized,
          parsed.emailDomain,
          options?.hibpApiKey,
          options?.emailrepApiKey
        )
      : Promise.resolve(undefined);

  const phonePromise =
    parsed.kind === "phone"
      ? analyzePhoneNumber(parsed.raw, options?.defaultCountry ?? "US", {
          numverifyApiKey: options?.numverifyApiKey,
        })
      : Promise.resolve(undefined);

  const handle = parsed.candidateHandle;
  const platformPromise = handle
    ? Promise.all([
        checkTelegramHandle(handle),
        checkLinktreeHandle(handle),
        checkBlueskyHandle(handle),
        checkMastodonHandle(handle),
        checkRedditHandle(handle),
        checkChessComHandle(handle),
        checkRobloxHandle(handle),
        checkWikipediaHandle(handle),
        checkGravatarHandle(handle),
        checkGithubHandle(handle),
        checkGitlabHandle(handle),
        checkDevToHandle(handle),
        checkHackerNewsHandle(handle),
        checkKeybaseHandle(handle),
        checkNpmMaintainer(handle),
      ])
    : Promise.resolve([]);

  const [emailAnalysis, phoneAnalysis, platforms] = await Promise.all([
    emailPromise,
    phonePromise,
    platformPromise,
  ]);

  const sortedPlatforms = [...platforms].sort((a, b) => {
    const order = { found: 0, unverified: 1, not_found: 2, manual_only: 3, configured_required: 4 };
    return order[a.status] - order[b.status];
  });

  const manualChecks = buildManualChecks(parsed, phoneAnalysis);
  const recommendations = buildRecommendations(parsed, sortedPlatforms, emailAnalysis);

  return {
    scannedAt: new Date().toISOString(),
    parsed,
    emailAnalysis,
    phoneAnalysis,
    platforms: sortedPlatforms,
    manualChecks,
    recommendations,
  };
}
