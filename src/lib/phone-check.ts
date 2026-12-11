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

/**
 * Parses phone metadata locally using libphonenumber-js numbering plans
 * without querying invasive subscriber databases.
 */
export function analyzePhoneNumber(
  raw: string,
  defaultCountry: CountryCode = "US"
): PhoneAnalysis {
  const parsed = parsePhoneNumberFromString(raw, defaultCountry);
  if (!parsed) {
    return {
      raw,
      isValid: false,
      isPossible: false,
      note: "Could not parse as a standard international or national phone number. Try including a country code like +1 or +91.",
    };
  }

  const rawType = parsed.getType();
  const lineType = rawType ? LINE_TYPE_LABELS[rawType] ?? rawType : "Unknown";

  return {
    raw,
    isValid: parsed.isValid(),
    isPossible: parsed.isPossible(),
    e164: parsed.number,
    international: parsed.formatInternational(),
    national: parsed.formatNational(),
    countryCode: parsed.country,
    callingCode: `+${parsed.countryCallingCode}`,
    lineType,
    note: parsed.isValid()
      ? "Validated against ITU-T E.164 numbering metadata."
      : "Number matches length heuristics but failed strict regional validation.",
  };
}
