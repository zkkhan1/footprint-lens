declare module "@philotheephilix/phone-number-circle-locator" {
  export interface LookupResult {
    phone: string;
    prefix: string;
    operator: string;
    circle: string;
  }

  export function lookup(phoneNumber: string): LookupResult | null;
  export function getCircle(phoneNumber: string): string | null;
  export function getOperator(phoneNumber: string): string | null;
}
