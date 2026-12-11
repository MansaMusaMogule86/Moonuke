import { describe, expect, it } from "vitest";
import { applicationFee } from "@/server/stripeSample/stripe";

describe("stripe sample: platform fee", () => {
  it("is 10% of the price, in whole cents", () => {
    expect(applicationFee(1000)).toBe(100);
    expect(applicationFee(999)).toBe(100); // 99.9 rounds to the nearest cent
    expect(applicationFee(50)).toBe(5);
  });
});
