import { describe, expect, it } from "vitest";
import { diffResponseCounts } from "../src/shared/notifications";

describe("diffResponseCounts", () => {
  it("seeds initial baseline silently without spamming alerts for historical responses", () => {
    const result = diffResponseCounts(
      {},
      [
        { id: "f1", title: "Customer Feedback", responseCount: 42 },
        { id: "f2", title: "Hiring Quiz", responseCount: 7 },
      ],
    );

    expect(result.seededInitial).toBe(true);
    expect(result.alerts).toHaveLength(0);
    expect(result.nextSnapshot).toEqual({ f1: 42, f2: 7 });
  });

  it("emits alerts only for forms whose response count increased", () => {
    const result = diffResponseCounts(
      { f1: 42, f2: 7 },
      [
        { id: "f1", title: "Customer Feedback", responseCount: 45 },
        { id: "f2", title: "Hiring Quiz", responseCount: 7 },
      ],
    );

    expect(result.seededInitial).toBe(false);
    expect(result.alerts).toEqual([
      {
        formId: "f1",
        title: "Customer Feedback",
        delta: 3,
        newTotal: 45,
        responsesPath: "/item/f1/results/responses",
      },
    ]);
    expect(result.nextSnapshot).toEqual({ f1: 45, f2: 7 });
  });

  it("alerts when a newly created form receives responses after baseline exists", () => {
    const result = diffResponseCounts(
      { f1: 10 },
      [
        { id: "f1", title: "Old Form", responseCount: 10 },
        { id: "f3", title: "Launch Waitlist", responseCount: 2 },
      ],
    );

    expect(result.alerts).toEqual([
      {
        formId: "f3",
        title: "Launch Waitlist",
        delta: 2,
        newTotal: 2,
        responsesPath: "/item/f3/results/responses",
      },
    ]);
  });
});
