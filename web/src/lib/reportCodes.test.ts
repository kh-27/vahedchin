import { describe, expect, it } from "vitest";
import { codesFromItems, codesFromText, type ReportTextItem } from "./reportCodes";

describe("report course/group extraction", () => {
  it("normalizes mixed digits, spaces, direction marks and separators", () => {
    expect(codesFromText("درس ١۹۱۶٠۲۱ _ ۰۱\n1916021–2\n1916021_01")).toEqual(["1916021_01", "1916021_02"]);
  });
  it("does not treat IDs, dates or adjacent columns as course/group pairs", () => {
    expect(codesFromText("40211143037 1405/09/09 1916021 01 12345678_01 1916021_123")).toEqual([]);
  });
  it("reads fragmented glyphs at different scales, with baseline drift and on either side", () => {
    for (const scale of [.5, 1, 3]) {
      const items: ReportTextItem[] = [..."1916021_01"].map((text, i) => ({
        text, x: i * 5 * scale, y: (20 + i % 2 * .3) * scale, width: 5 * scale, height: 10 * scale,
      }));
      expect(codesFromItems(items.reverse())).toEqual(["1916021_01"]);
    }
  });
  it("handles reversed token order without reversing digits", () => {
    expect(codesFromItems([
      { text: "01", x: 0, y: 20, width: 10, height: 10 },
      { text: "_", x: 10, y: 20, width: 5, height: 10 },
      { text: "1916021", x: 15, y: 20, width: 35, height: 10 },
    ])).toEqual(["1916021_01"]);
  });
  it("keeps rows and separated cells apart", () => {
    expect(codesFromItems([
      { text: "1916021_", x: 0, y: 20, width: 40, height: 10 },
      { text: "01", x: 100, y: 20, width: 10, height: 10 },
      { text: "02", x: 40, y: 0, width: 10, height: 10 },
    ])).toEqual([]);
  });
});
