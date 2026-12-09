import { describe, expect, it } from "vitest";
import { isDesktopApp } from "../src/shared/env";

describe("isDesktopApp", () => {
  it("returns false in standard browser environment", () => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    expect(isDesktopApp()).toBe(false);
  });

  it("returns true when Tauri v2 internals are present on window", () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    expect(isDesktopApp()).toBe(true);
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });
});
