import { latinDigits } from "./text";

export interface ReportTextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Explicit course/group pairs only. Never infer a group from a nearby number. */
export function codesFromText(text: string): string[] {
  const normalized = latinDigits(text.normalize("NFKC"))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "");
  const codes = new Set<string>();
  const pair = /(?<![0-9])([0-9](?:[ \t]*[0-9]){6})[ \t]*[_＿–—-][ \t]*([0-9](?:[ \t]*[0-9])?)(?![ \t]*[0-9])/g;
  for (const match of normalized.matchAll(pair)) {
    codes.add(match[1]!.replace(/[ \t]/g, "") + "_" + match[2]!.replace(/[ \t]/g, "").padStart(2, "0"));
  }
  return [...codes];
}

/** Cluster baselines with a font-relative tolerance, then join adjacent PDF fragments. */
export function codesFromItems(items: ReportTextItem[], lines?:string[]): string[] {
  const codes = new Set<string>();
  const rows: { y: number; height: number; items: ReportTextItem[] }[] = [];
  for (const item of [...items].sort((a, b) => b.y - a.y)) {
    codesFromText(item.text).forEach(code => codes.add(code));
    const last = rows.at(-1);
    if (last && Math.abs(last.y - item.y) <= Math.max(1, Math.min(last.height, item.height) * .25)) {
      last.items.push(item);
    } else {
      rows.push({ y: item.y, height: item.height, items: [item] });
    }
  }
  for (const row of rows) {
    const sorted = row.items.sort((a, b) => a.x - b.x);
    lines?.push(sorted.map(item=>item.text).join(" "));
    let segment: ReportTextItem[] = [];
    const collect = () => {
      // Some PDF producers store the group token before the course token.
      for (const parts of [segment, [...segment].reverse()]) {
        codesFromText(parts.map(item => item.text).join("")).forEach(code => codes.add(code));
      }
    };
    for (const item of sorted) {
      const previous = segment.at(-1);
      if (previous && item.x - previous.x - previous.width > Math.max(3, Math.min(item.height, previous.height) * .65)) {
        collect();
        segment = [];
      }
      segment.push(item);
    }
    collect();
  }
  return [...codes];
}
