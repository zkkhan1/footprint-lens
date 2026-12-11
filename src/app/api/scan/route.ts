import { NextResponse } from "next/server";
import type { CountryCode } from "libphonenumber-js/max";
import { parseIdentifierInput } from "@/lib/input-parser";
import { runFootprintScan } from "@/lib/public-checks";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      query?: string;
      defaultCountry?: CountryCode;
      hibpApiKey?: string;
      numverifyApiKey?: string;
      emailrepApiKey?: string;
    };

    const query = body.query?.trim() ?? "";
    if (!query) {
      return NextResponse.json(
        { error: "Provide an email, phone number, username, or profile URL." },
        { status: 400 }
      );
    }

    const parsed = parseIdentifierInput(query, body.defaultCountry ?? "US");
    const result = await runFootprintScan(parsed, {
      defaultCountry: body.defaultCountry ?? "US",
      hibpApiKey: body.hibpApiKey,
      numverifyApiKey: body.numverifyApiKey,
      emailrepApiKey: body.emailrepApiKey,
    });

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to analyze identifier.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
