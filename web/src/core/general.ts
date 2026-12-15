/** FR-82. The supplied table defines equivalences. Codes are from Semnan 4051.
 * Missing codes are intentional: never invent a course ID from a neighbouring ID. */
export interface Subject {
  id: string;
  title: string;
  bucket: number; // 0 = mandatory, 1..5 = elective families
  units: number;
  codes: string[];
  aliases: string[];
}
function item(id:string, title:string, bucket:number, code="", units=2, aliases:string[]=[]): Subject {
  return {id,title,bucket,units,codes:code ? code.split(",") : [],aliases};
}
export const subjects = [
  item("pe1","تربیت بدنی ۱",0,"1229350",1,["تربیت بدنی"]),
  item("pe2","تربیت بدنی ۲ (ورزش ۱)",0,"1229351",1,["ورزش ۱","تربیت بدنی ۲"]),
  item("fa","فارسی",0,"1222206,2351184",3,["فارسی کارشناسی","فارسی (کاردانی)"]),
  item("language","زبان خارجی",0,"1225137,2351185",3,["زبان خارجی کارشناسی","زبان خارجی (کاردانی)"]),
  item("family","دانش خانواده و جمعیت",0,"9098039"),
  item("thought1","اندیشه اسلامی ۱ (مبدأ و معاد)",0,"9099047",2,["اندیشه اسلامی ۱"]),
  item("thought2","اندیشه اسلامی ۲ (نبوت و امامت)",1,"9099048",2,["اندیشه اسلامی ۲"]),
  item("human","انسان در اسلام",1,"9099049"),
  item("rights","حقوق اجتماعی و سیاسی در اسلام",1,"9099009"),
  item("philosophy","فلسفه اخلاق (با تکیه بر مباحث تربیتی)",2),
  item("ethics","اخلاق اسلامی (مبانی و مفاهیم)",2,"",2,["اخلاق اسلامی"]),
  item("life","آیین زندگی (اخلاق کاربردی)",2,"9099040",2,["آیین زندگی"]),
  item("mysticism","عرفان عملی در اسلام",2),
  item("revolution","انقلاب اسلامی ایران",3,"9099041"),
  item("constitution","آشنایی با قانون اساسی",3),
  item("politics","اندیشه سیاسی امام خمینی (ره)",3,"",2,["اندیشه سیاسی امام خمینی"]),
  item("culture","تاریخ فرهنگ و تمدن اسلامی",4,"9099058"),
  item("history","تاریخ تحلیلی صدر اسلام",4,"9099053"),
  item("imamate","تاریخ امامت",4,"9099054"),
  item("quran","تفسیر موضوعی قرآن",5,"9099055"),
  item("nahj","تفسیر موضوعی نهج‌البلاغه",5,"9099056"),
];
export const degrees = { bachelor:22, completion:9, associate:13 };
export interface GeneralRules {
  enforce: boolean;
  smartLimit: boolean;
  passed: string[];
  degree: keyof typeof degrees | null;
}
export const defaultGeneral: GeneralRules = {enforce:true,smartLimit:true,passed:[],degree:null};
export function normalizeGeneral(value:unknown):GeneralRules {
  const v = (value && typeof value==="object" ? value : {}) as Partial<GeneralRules>;
  return {
    enforce:v.enforce!==false, smartLimit:v.smartLimit!==false,
    passed:subjects.filter(s=>Array.isArray(v.passed)&&v.passed.includes(s.id)).map(s=>s.id),
    degree:v.degree && Object.hasOwn(degrees,v.degree) ? v.degree : null,
  };
}

export function canonical(text:string) {
  return text.normalize("NFKC").replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776))
    .replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[يى]/g,"ی").replace(/ك/g,"ک")
    .replace(/[آأإٱ]/g,"ا").replace(/[^\p{L}\p{N}]/gu,"");
}
const names = new Map(subjects.flatMap(s=>[s.title,...s.aliases].map(n=>[canonical(n),s] as const)));
const codes = new Map(subjects.flatMap(s=>s.codes.map(c=>[c,s] as const)));
export interface Match { subject?:Subject; review?:boolean }
export function identify(course:string, title="", units?:number): Match {
  const known=codes.get(course);
  const name=canonical(title);
  const named=names.get(name);
  if (known && name && known!==named) return {review:true};
  const subject=known ?? named;
  if (subject && units!==undefined && units!==subject.units) return {review:true};
  if (!subject && name===canonical("فلسفه اخلاق")) return {review:true};
  return subject ? {subject} : {};
}
export type Catalog = Map<string,Match>;
export function catalogFor(groups:readonly {course:string;name:string;units:number}[]) {
  const catalog:Catalog=new Map();
  for(const g of groups) {
    const next=identify(g.course,g.name,g.units);
    const prev=catalog.get(g.course);
    catalog.set(g.course,prev && (prev.review || prev.subject!==next.subject) ? {review:true} : next);
  }
  return catalog;
}
export function lookup(course:string,catalog?:Catalog) {
  return catalog?.get(course) ?? identify(course);
}
export function completed(rules:GeneralRules) {
  return new Set(subjects.filter(s=>s.bucket && rules.passed.includes(s.id)).map(s=>s.bucket));
}
export function checkGeneral(courseIds:readonly string[],rules:GeneralRules,catalog?:Catalog,smart=false) {
  const seen=completed(rules);
  const duplicates=new Set<number>();
  let selectionConflict=false;
  const repeated:string[]=[];
  const review:string[]=[];
  const credits=new Map<string,number>();
  const credit=(s:Subject)=>credits.set(s.bucket ? "bucket-"+s.bucket : s.id,s.units);
  subjects.filter(s=>rules.passed.includes(s.id)).forEach(s=>{
    if(s.bucket && credits.has("bucket-"+s.bucket)) duplicates.add(s.bucket);
    credit(s);
  });
  let count=0;
  for(const course of new Set(courseIds)){
    const match=lookup(course,catalog);
    if(match.review) review.push(course);
    const s=match.subject;
    if(!s) continue;
    if(smart && rules.passed.includes(s.id)) repeated.push(s.title);
    credit(s);
    if(!s.bucket) continue;
    count++;
    if(seen.has(s.bucket)) { duplicates.add(s.bucket); selectionConflict=true; }
    seen.add(s.bucket);
  }
  const overLimit=smart && rules.smartLimit && count>2;
  const total=[...credits.values()].reduce((a,b)=>a+b,0);
  return {duplicates,review,count,total,overLimit,repeated,blocked:repeated.length>0 || overLimit || (rules.enforce && selectionConflict)};
}
