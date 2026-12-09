import { describe, expect, it } from "vitest";
import {
  buildFormResponsesPath,
  buildShareUrl,
  classifyUrl,
  extractActiveItemIdFromPath,
  parseDesktopDeepLink,
  sanitizeInternalPath,
  stripLocalePrefix,
} from "../src/shared/routing";

describe("parseDesktopDeepLink", () => {
  it("parses live EzHog encrypted auth-callback handoff URLs", () => {
    const parsed = parseDesktopDeepLink(
      "ezhog://auth-callback?handoff=enc_jwt_token_123&next=%2Fworkspace",
    );
    expect(parsed).toEqual({
      kind: "auth-handoff",
      handoff: "enc_jwt_token_123",
      next: "/workspace",
    });
  });

  it("parses desktop single-use authorization code URLs", () => {
    const parsed = parseDesktopDeepLink(
      "ezhog://auth/callback?code=one_time_code_xyz&next=%2Fcreate",
    );
    expect(parsed).toEqual({
      kind: "auth-code",
      code: "one_time_code_xyz",
      next: "/create",
    });
  });

  it("rejects open-redirect next parameters safely", () => {
    const parsed = parseDesktopDeepLink(
      "ezhog://auth-callback?handoff=tok&next=https%3A%2F%2Fevil.com",
    );
    expect(parsed).toEqual({
      kind: "auth-handoff",
      handoff: "tok",
      next: "/workspace",
    });
  });

  it("parses billing refresh deep link with optional session_id", () => {
    expect(parseDesktopDeepLink("ezhog://billing/refresh?session_id=cs_live_1")).toEqual({
      kind: "billing-refresh",
      sessionId: "cs_live_1",
    });
    expect(parseDesktopDeepLink("ezhog://billing/refresh")).toEqual({
      kind: "billing-refresh",
      sessionId: undefined,
    });
  });

  it("parses direct form responses deep link", () => {
    expect(parseDesktopDeepLink("ezhog://forms/6712abcd/responses")).toEqual({
      kind: "form-responses",
      formId: "6712abcd",
    });
  });
});

describe("classifyUrl", () => {
  it("keeps authenticated EzHog workspace routes in-app", () => {
    expect(classifyUrl("https://app.ezhog.com/workspace")).toBe("in-app");
    expect(classifyUrl("https://app.ezhog.com/en/item/abc123/results/responses")).toBe("in-app");
    expect(classifyUrl("https://app.ezhog.com/account-management")).toBe("in-app");
  });

  it("routes Stripe checkout and customer portal to external browser", () => {
    expect(classifyUrl("https://checkout.stripe.com/c/pay/cs_123")).toBe("stripe-external");
    expect(classifyUrl("https://billing.stripe.com/p/session/bps_123")).toBe("stripe-external");
  });

  it("routes OAuth identity providers to external browser", () => {
    expect(classifyUrl("https://accounts.google.com/o/oauth2/v2/auth")).toBe("oauth-external");
    expect(classifyUrl("https://appleid.apple.com/auth/authorize")).toBe("oauth-external");
    expect(classifyUrl("https://login.microsoftonline.com/common/oauth2/v2.0/authorize")).toBe(
      "oauth-external",
    );
  });

  it("routes external URLs, legal links, and public /play/ previews to external browser", () => {
    expect(classifyUrl("https://www.ezhog.com/terms/")).toBe("external-browser");
    expect(classifyUrl("https://www.ezhog.com/privacy-policy/")).toBe("external-browser");
    expect(classifyUrl("https://app.ezhog.com/play/publicForm99")).toBe("external-browser");
    expect(classifyUrl("https://example.org/user-submitted-link")).toBe("external-browser");
  });
});

describe("path helpers", () => {
  it("strips supported locale prefixes", () => {
    expect(stripLocalePrefix("/en/item/form1/edit")).toBe("/item/form1/edit");
    expect(stripLocalePrefix("/ja/workspace/")).toBe("/workspace");
    expect(stripLocalePrefix("/workspace")).toBe("/workspace");
  });

  it("extracts active form ID from item and forms paths", () => {
    expect(extractActiveItemIdFromPath("/en/item/66f0a1b2/results/responses")).toBe("66f0a1b2");
    expect(extractActiveItemIdFromPath("/item/xyz789/edit")).toBe("xyz789");
    expect(extractActiveItemIdFromPath("/forms/f123/responses")).toBe("f123");
    expect(extractActiveItemIdFromPath("/workspace")).toBeNull();
  });

  it("builds canonical share and response URLs", () => {
    expect(buildShareUrl("pub_42", "https://app.ezhog.com")).toBe(
      "https://app.ezhog.com/play/pub_42",
    );
    expect(buildFormResponsesPath("form_9")).toBe("/item/form_9/results/responses");
    expect(sanitizeInternalPath("//evil.com", "/workspace")).toBe("/workspace");
  });
});
