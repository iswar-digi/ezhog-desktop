import { describe, expect, it } from "vitest";
import { buildExternalOAuthStartUrl, formatProviderLabel } from "../src/bridge/oauth";

describe("formatProviderLabel", () => {
  it("formats known social OAuth providers with expected display casing", () => {
    expect(formatProviderLabel("google")).toBe("Google");
    expect(formatProviderLabel("azure-ad")).toBe("Microsoft");
    expect(formatProviderLabel("linkedin")).toBe("LinkedIn");
    expect(formatProviderLabel("facebook")).toBe("Facebook");
    expect(formatProviderLabel("apple")).toBe("Apple");
    expect(formatProviderLabel("yahoo")).toBe("Yahoo");
  });

  it("falls back gracefully for unknown or blank providers", () => {
    expect(formatProviderLabel("github")).toBe("Github");
    expect(formatProviderLabel("")).toBe("Browser");
  });
});

describe("buildExternalOAuthStartUrl", () => {
  it("builds mobile-handoff URL targeting /workspace cleanly", () => {
    const url = buildExternalOAuthStartUrl("google", "/workspace");
    expect(url).toContain("/api/auth/mobile-handoff?");
    expect(url).toContain("next=%2Fworkspace");
    expect(url).toContain("provider=google");
  });
});
