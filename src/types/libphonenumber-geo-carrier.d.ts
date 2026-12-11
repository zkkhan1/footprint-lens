declare module "libphonenumber-geo-carrier" {
  import type { PhoneNumber } from "libphonenumber-js/max";

  export function carrier(
    phoneNumber: PhoneNumber,
    locale?: string
  ): Promise<string | null>;
  export function geocoder(
    phoneNumber: PhoneNumber,
    locale?: string
  ): Promise<string | null>;
  export function timezones(phoneNumber: PhoneNumber): Promise<string[]>;
}
