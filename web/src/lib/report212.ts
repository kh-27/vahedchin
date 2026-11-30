import { latinDigits } from "./text";

/** Extract course/group codes only from the rightmost table column, leaving personal data in memory. */
export async function readGolestanReport(file: File): Promise<string[]> {
  if (file.size > 15 * 1024 * 1024) throw new Error("too_large");
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await task.promise;
  try {
    if (pdf.numPages > 50) throw new Error("too_many_pages");
    const codes = new Set<string>();
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      const rows = new Map<number, { x: number; width: number; text: string }[]>();
      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const y = Math.round(item.transform[5]!);
        const row = rows.get(y) ?? [];
        row.push({ x: item.transform[4]!, width: item.width, text: latinDigits(item.str.normalize("NFKC")).trim() });
        rows.set(y, row);
      }
      if (n === 1) {
        if (!rows.size) throw new Error("image_only");
        const hasHeading = [...rows.values()].some(row => {
          const line = row.map(item => item.text).join(" ");
          return line.includes("گزارش") && /(?:^|\D)21[12](?!\d)/.test(line);
        });
        // Older Golestan exports place the number alone in the top margin.
        const oldHeading = [...rows].some(([y, row]) => y > page.view[1]! + (page.view[3]! - page.view[1]!) * .92
          && /(?:^|\D)21[12](?!\d)/.test(row.sort((a, b) => a.x - b.x).map(item => item.text).join("")));
        if (!hasHeading && !oldHeading) throw new Error("wrong_report");
      }
      for (const row of rows.values()) {
        let run = "";
        let right = 0;
        const collect = () => {
          if (/^\d{7}_\d{2}$/.test(run)) codes.add(run);
        };
        for (const item of row.sort((a, b) => a.x - b.x)) {
          if (item.x < (page.view[0]! + page.view[2]!) / 2) continue;
          const token = item.text.replace(/\s/g, "");
          if (item.x - right > 3 || !/^[0-9_]+$/.test(token)) {
            collect();
            run = "";
          }
          if (/^[0-9_]+$/.test(token)) run += token;
          right = item.x + item.width;
        }
        collect();
      }
      page.cleanup();
    }
    if (!codes.size) throw new Error("no_codes");
    return [...codes];
  } finally { await task.destroy(); }
}
