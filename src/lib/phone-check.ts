import { lookup as lookupIndianCircle } from "@philotheephilix/phone-number-circle-locator";
import { carrier, geocoder, timezones } from "libphonenumber-geo-carrier";
import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";
import type { PhoneAnalysis } from "./footprint-types";

const LINE_TYPE_LABELS: Record<string, string> = {
  MOBILE: "Mobile",
  FIXED_LINE: "Fixed Line / Landline",
  FIXED_LINE_OR_MOBILE: "Fixed Line or Mobile",
  VOIP: "VoIP",
  TOLL_FREE: "Toll-Free",
  PREMIUM_RATE: "Premium Rate",
  SHARED_COST: "Shared Cost",
  PERSONAL_NUMBER: "Personal Number",
  PAGER: "Pager",
  UAN: "UAN",
  VOICEMAIL: "Voicemail",
};

interface NumverifyResponse {
  valid?: boolean;
  carrier?: string;
  location?: string;
  line_type?: string;
  error?: { info?: string };
}

async function queryNumverify(
  e164: string,
  apiKey: string
): Promise<{ carrier?: string; location?: string; lineType?: string } | null> {
  try {
    const digits = e164.replace(/^\+/, "");
    const res = await fetch(
      `https://apilayer.net/api/validate?access_key=${encodeURIComponent(
        apiKey
      )}&number=${encodeURIComponent(digits)}`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as NumverifyResponse;
    if (data.error || !data.valid) return null;
    return {
      carrier: data.carrier || undefined,
      location: data.location || undefined,
      lineType: data.line_type || undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Extracts ITU formatting, offline SIM operator & telecom circle (including
 * Indian 4-digit mobile series), geocoded region, and timezones, plus optional
 * live Numverify enrichment.
 */
export async function analyzePhoneNumber(
  raw: string,
  defaultCountry: CountryCode = "US",
  options?: { numverifyApiKey?: string }
): Promise<PhoneAnalysis> {
  const parsed = parsePhoneNumberFromString(raw, defaultCountry);
  if (!parsed) {
    return {
      raw,
      isValid: false,
      isPossible: false,
      callerNameNote:
        "Truecaller/caller names are proprietary and cannot be scraped automatically; use the Truecaller manual link below.",
      note: "Could not parse as a standard international or national phone number. Try including a country code like +91 or +1.",
    };
  }

  const rawType = parsed.getType();
  let lineType = rawType ? LINE_TYPE_LABELS[rawType] ?? rawType : "Unknown";

  const [offlineCarrier, offlineGeo, tzList] = await Promise.all([
    carrier(parsed, "en").catch(() => null),
    geocoder(parsed, "en").catch(() => null),
    timezones(parsed).catch(() => []),
  ]);

  let resolvedCarrier = offlineCarrier || undefined;
  let carrierSource: PhoneAnalysis["carrierSource"] = resolvedCarrier
    ? "offline_prefix"
    : undefined;
  let regionLocation = offlineGeo || undefined;

  if (parsed.country === "IN" && parsed.nationalNumber) {
    const inLookup = lookupIndianCircle(parsed.nationalNumber);
    if (inLookup) {
      if (inLookup.operator) {
        resolvedCarrier = inLookup.operator;
        carrierSource = "offline_prefix";
      }
      if (inLookup.circle && !regionLocation) {
        regionLocation = `${inLookup.circle} Telecom Circle (India)`;
      }
    }
  }

  const numverifyKey =
    options?.numverifyApiKey?.trim() || process.env.NUMVERIFY_API_KEY?.trim();
  if (numverifyKey && parsed.isValid()) {
    const live = await queryNumverify(parsed.number, numverifyKey);
    if (live) {
      if (live.carrier) {
        resolvedCarrier = live.carrier;
        carrierSource = "numverify_live";
      }
      if (live.location) {
        regionLocation = live.location;
      }
      if (live.lineType && lineType === "Unknown") {
        lineType = live.lineType;
      }
    }
  }

  return {
    raw,
    isValid: parsed.isValid(),
    isPossible: parsed.isPossible(),
    e164: parsed.number,
    international: parsed.formatInternational(),
    national: parsed.formatNational(),
    nationalNumber: parsed.nationalNumber,
    countryCode: parsed.country,
    callingCode: `+${parsed.countryCallingCode}`,
    lineType,
    carrier: resolvedCarrier,
    carrierSource,
    regionLocation,
    timezones: tzList.length > 0 ? tzList : undefined,
    callerNameNote:
      "Caller names (like Truecaller) are stored in private, login-gated databases rather than public telecom metadata. Use the Truecaller link below in your browser, or check WhatsApp/Telegram directly.",
    note:
      carrierSource === "numverify_live"
        ? "Carrier and location enriched via live Numverify lookup."
        : resolvedCarrier
          ? "Original SIM operator & telecom circle resolved from offline prefix tables (note: ported MNP numbers may now use a different carrier)."
          : "Validated against ITU-T E.164 numbering metadata.",
  };
}
