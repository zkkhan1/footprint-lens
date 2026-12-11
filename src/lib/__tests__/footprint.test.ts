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

test("parseIdentifierInput and analyzePhoneNumber parse international numbers", () => {
  const parsed = parseIdentifierInput("+1 (415) 555-0199");
  assert.equal(parsed.kind, "phone");
  assert.equal(parsed.normalized, "+14155550199");

  const meta = analyzePhoneNumber("+1 (650) 253-0000");
  assert.equal(meta.isValid, true);
  assert.equal(meta.countryCode, "US");
  assert.equal(meta.callingCode, "+1");
  assert.equal(meta.e164, "+16502530000");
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
