import fs from "node:fs";
import path from "node:path";
import { color, contrastRatio } from "@/lib/tokens";

const css = fs.readFileSync(path.resolve(__dirname, "../src/styles/tokens.css"), "utf8");

describe("design tokens", () => {
  it("CSS and JS token sources agree", () => {
    const pairs: [string, string][] = [
      ["--mk-ink", color.ink], ["--mk-ink-2", color.ink2], ["--mk-ink-3", color.ink3],
      ["--mk-ink-4", color.ink4], ["--mk-burgundy", color.burgundy],
      ["--mk-gold", color.gold], ["--mk-gold-soft", color.goldSoft], ["--mk-gold-muted", color.goldMuted],
      ["--mk-pink", color.pink], ["--mk-pink-soft", color.pinkSoft],
      ["--mk-ivory", color.ivory], ["--mk-stone", color.stone], ["--mk-ash", color.ash],
    ];
    for (const [token, hex] of pairs) {
      expect(css).toMatch(new RegExp(`${token}:\\s*${hex}\\b`, "i"));
    }
  });

  it("matches the DivaFans smoky luxury palette", () => {
    expect(color.ink).toBe("#08070a");
    expect(color.ink2).toBe("#100d13");
    expect(color.ink3).toBe("#1b111c");
    expect(color.burgundy).toBe("#34101f");
    expect(color.gold).toBe("#d8ad58");
    expect(color.goldSoft).toBe("#f2d184");
    expect(color.goldMuted).toBe("#a88b45");
    expect(color.pink).toBe("#f22988");
    expect(color.ivory).toBe("#f7f1ec");
    expect(color.stone).toBe("#b9adb9");
  });

  it.each([
    ["ivory on ink", color.ivory, color.ink, 7],
    ["stone on ink", color.stone, color.ink, 7],
    ["stone on ink-3", color.stone, color.ink3, 4.5],
    ["ash on ink", color.ash, color.ink, 4.5],
    ["ash on ink-2", color.ash, color.ink2, 4.5],
    ["gold on ink", color.gold, color.ink, 7],
    ["ink on gold (button label)", color.ink, color.gold, 7],
    ["ink on gold-soft (hover label)", color.ink, color.goldSoft, 7],
    ["ash on ink-3", color.ash, color.ink3, 4.5],
    ["ash on ink-4", color.ash, color.ink4, 4.5],
    ["pink on ink", color.pink, color.ink, 4.5],
    ["pink-soft on ink-3", color.pinkSoft, color.ink3, 4.5],
    ["ink on pink (button label)", color.ink, color.pink, 4.5],
  ])("%s", (_n, fg, bg, min) => {
    expect(contrastRatio(fg as string, bg as string)).toBeGreaterThanOrEqual(min as number);
  });
});
