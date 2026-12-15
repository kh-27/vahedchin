import { codesFromItems } from "./reportCodes";

/** Read explicit course/group pairs across all pages without a fixed report layout. */
export async function readGolestanReport(file: File, lines?:string[]): Promise<string[]> {
  if (file.size > 15 * 1024 * 1024) throw new Error("too_large");
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 50) throw new Error("too_many_pages");
    const codes = new Set<string>();
    let hasText = false;
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      try {
        const content = await page.getTextContent();
        const textItems = content.items.filter(item => "str" in item && item.str.trim());
        const directions = new Map<number, number>();
        for (const item of textItems) {
          if (!("str" in item)) continue;
          const angle = Math.round(Math.atan2(item.transform[1]!, item.transform[0]!) / (Math.PI / 2)) * (Math.PI / 2);
          directions.set(angle, (directions.get(angle) ?? 0) + item.str.length);
        }
        const angle = [...directions].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const items = textItems.flatMap(item => {
          if (!("str" in item)) return [];
          const x = item.transform[4]!, y = item.transform[5]!;
          return [{
            text: item.str,
            x: x * cos + y * sin,
            y: -x * sin + y * cos,
            width: item.width,
            height: Math.max(1, item.height),
          }];
        });
        hasText ||= items.length > 0;
        codesFromItems(items,lines).forEach(code => codes.add(code));
      } finally {
        page.cleanup();
      }
    }
    if (!codes.size) throw new Error(hasText ? "no_codes" : "image_only");
    return [...codes];
  } finally {
    await task.destroy();
  }
}
