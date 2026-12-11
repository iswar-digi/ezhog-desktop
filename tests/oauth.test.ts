import { describe, expect, it } from "vitest";
import { buildExternalOAuthStartUrl, formatProviderLabel } from "../src/bridge/oauth";

describe("formatProviderLabel", () => {
  it("formats known social OAuth providers with expected display casing", () => {
    expect(formatProviderLabel("web")).toBe("EzHog");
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
  it("builds live /login/ URL with mobile_oauth=1, next=/workspace, and marketingReturnTo=/", () => {
    const url = buildExternalOAuthStartUrl("web", "/workspace");
    expect(url).toContain("/login/?");
    expect(url).toContain("mobile_oauth=1");
    expect(url).toContain("next=%2Fworkspace");
    expect(url).toContain("marketingReturnTo=%2F");
  });
});
