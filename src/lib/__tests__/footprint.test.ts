import assert from "node:assert/strict";
import test from "node:test";
import { analyzeDataExports, SAMPLE_EXPORT_FILES } from "../export-analyzer.ts";
import { parseIdentifierInput } from "../input-parser.ts";
import { analyzePhoneNumber } from "../phone-check.ts";
import { scanResultToMarkdown } from "../report-export.ts";

test("parseIdentifierInput detects email and normalizes lowercase", () => {
  const parsed = parseIdentifierInput("  Alice.Smith@Example.COM ");
  assert.equal(parsed.kind, "email");
  assert.equal(parsed.normalized, "alice.smith@example.com");
  assert.equal(parsed.emailDomain, "example.com");
});

test("parseIdentifierInput detects LinkedIn, Instagram, and Snapchat inputs", () => {
  const li = parseIdentifierInput("https://www.linkedin.com/in/satyanadella/");
  assert.equal(li.kind, "social_url");
  assert.equal(li.sourcePlatform, "linkedin");
  assert.equal(li.candidateHandle, "satyanadella");

  const ig = parseIdentifierInput("ig:@nasa");
  assert.equal(ig.kind, "social_url");
  assert.equal(ig.sourcePlatform, "instagram");
  assert.equal(ig.candidateHandle, "nasa");

  const snap = parseIdentifierInput("https://snapchat.com/add/teamsnapchat");
  assert.equal(snap.kind, "social_url");
  assert.equal(snap.sourcePlatform, "snapchat");
  assert.equal(snap.candidateHandle, "teamsnapchat");
});

test("analyzePhoneNumber extracts carrier, region, and timezones offline", async () => {
  const parsed = parseIdentifierInput("+1 (415) 555-0199");
  assert.equal(parsed.kind, "phone");
  assert.equal(parsed.normalized, "+14155550199");

  const usMeta = await analyzePhoneNumber("+1 (650) 253-0000");
  assert.equal(usMeta.isValid, true);
  assert.equal(usMeta.countryCode, "US");
  assert.equal(usMeta.regionLocation, "Mountain View, CA");
  assert.ok(usMeta.timezones?.includes("America/Los_Angeles"));

  const inMeta = await analyzePhoneNumber("+91 98200 00000");
  assert.equal(inMeta.isValid, true);
  assert.equal(inMeta.countryCode, "IN");
  assert.equal(inMeta.carrier, "Vodafone Idea");
  assert.equal(inMeta.regionLocation, "Maharashtra & Goa Telecom Circle (India)");
  assert.equal(inMeta.carrierSource, "offline_prefix");

  const localIn = await analyzePhoneNumber("9910123456", "IN");
  assert.equal(localIn.isValid, true);
  assert.equal(localIn.carrier, "Airtel");
  assert.equal(localIn.regionLocation, "Delhi Telecom Circle (India)");
});

test("analyzeDataExports extracts identifiers and builds privacy checklist", () => {
  const report = analyzeDataExports(SAMPLE_EXPORT_FILES);
  assert.equal(report.detectedSource, "instagram");
  assert.ok(report.identifiers.emails.includes("alex.rivera@example.com"));
  assert.ok(report.identifiers.usernames.includes("alex.rivera.dev"));
  assert.ok(report.identifiers.phones.length >= 1);
  assert.ok(report.checklist.length >= 2);
});

test("scanResultToMarkdown formats key sections", () => {
  const parsed = parseIdentifierInput("@torvalds");
  const md = scanResultToMarkdown({
    scannedAt: "2026-12-11T00:00:00.000Z",
    parsed,
    platforms: [
      {
        id: "github",
        platform: "GitHub",
        category: "developer",
        status: "found",
        profileUrl: "https://github.com/torvalds",
        summary: "Public GitHub profile",
        verifiedVia: "public_api",
      },
    ],
    manualChecks: [],
    recommendations: ["Review public handle reuse."],
  });

  assert.match(md, /# Footprint Lens Report/);
  assert.match(md, /GitHub/);
  assert.match(md, /Review public handle reuse\./);
});
