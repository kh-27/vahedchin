import { canonical, identify, lookup, type Catalog } from "../core/general";
import { latinDigits } from "./text";
import { codesFromText } from "./reportCodes";

// A group pair in an eligibility list is never evidence of passing.
// Only explicit row-level outcomes become suggestions. Never persist raw PDF text.
export function reviewHistory(codes:string[], lines:string[], catalog:Catalog) {
  const passed = new Set<string>();
  const review = new Set<string>();
  const history = new Set<string>();
  for (const line of lines) {
    const text=latinDigits(line.normalize("NFKC")).replace(/[‌‎‏]/g," ").replace(/ي/g,"ی").trim();
    const status=/(?:^|[\s:،|])(قبول(?:\s*شده)?|گذرانده(?:\s*شده)?|پاس\s*شده|passed)(?=$|[\s:،|])/i;
    const ids=[...new Set(text.match(/(?<!\d)\d{7}(?!\d)/g) ?? [])];
    const id=ids[0] ?? "";
    const title=text.replace(status," ").replace(/\d{7}(?:\s*[_–—-]\s*\d{1,2})?/g,"").trim();
    const known=lookup(id,catalog);
    const named=identify("",title);
    if (!status.test(text)) {
      if (id && (known.review || (named.subject && named.subject!==known.subject))) review.add(id);
      continue;
    }
    for (const pair of codesFromText(text)) history.add(pair);
    const item=known.subject ?? named.subject;
    if(ids.length>1 || !item || known.review || /مردود|نشده|عدم|مشروط|ناقص|ناموفق|not\s+passed/i.test(text) ||
       (id && !known.subject) || (canonical(title) && named.subject!==item)) {
      review.add(ids.join(" / ") || title.slice(0,60) || "؟");
      continue;
    }
    passed.add(item.id);
  }
  const eligible=codes.filter(code=>!history.has(code));
  for (const code of eligible) {
    const id=code.split("_")[0]!;
    if (lookup(id,catalog).review) review.add(id);
  }
  return {eligible, passed:[...passed], review:[...review]};
}
