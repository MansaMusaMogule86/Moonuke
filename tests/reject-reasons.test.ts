import { describe, expect, it } from "vitest";
import { REJECT_REASONS, rejectionNote } from "@/lib/rejectReasons";

describe("rejectionNote", () => {
  it("uses the fixed adult-content wording, with any detail after it", () => {
    expect(rejectionNote("adult_content")).toBe(REJECT_REASONS.adult_content);
    expect(rejectionNote("adult_content", "  Third photo.  ")).toBe(`${REJECT_REASONS.adult_content}. Third photo.`);
  });
  it("falls back to the reviewer's own words for no reason or one it doesn't know", () => {
    expect(rejectionNote("", "Crop the logo.")).toBe("Crop the logo.");
    expect(rejectionNote("__proto__", "x")).toBe("x");
    expect(rejectionNote("", "")).toBe("");
  });
});
