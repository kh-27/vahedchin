import {test, expect} from "vitest";
import {catalogFor,checkGeneral,defaultGeneral,identify,normalizeGeneral,subjects} from "./general";
import {generate} from "./generate";
import {generateSmart} from "./smart";
import {group} from "./test-utils";
import {active,initialState,normalizeState,reducer} from "../app/scenario";
import {reviewHistory} from "../lib/generalReport";

const all=subjects.map((s,i)=>group((s.codes[0]??String(8000000+i))+"_01",[],[],{name:s.title,units:s.units}));
const catalog=catalogFor(all);
const ids=all.map(g=>g.course);
const input=(indices:number[],required=true)=>({
  groups:indices.map(i=>all[i]!),
  courses:indices.map(i=>({course:ids[i]!,required})),limits:{min:0,max:30}
});
const five=[6,11,13,16,19];
const off={...defaultGeneral,enforce:false};
test("FR-82 table, normalized codes and ambiguous references",()=>{
  expect([0,1,2,3,4,5].map(b=>subjects.filter(s=>s.bucket===b).length)).toEqual([6,3,4,3,3,2]);
  expect(checkGeneral(ids,defaultGeneral,catalog)).toMatchObject({total:22,count:15,blocked:true});
  expect(identify("","تفسيرموضوعي قران").subject?.id).toBe("quran");
  expect(identify("","انديشه اسلامي ٢").subject?.id).toBe("thought2");
  expect(identify("9099049","تاریخ امامت")).toEqual({review:true});
  expect(identify("1223331","فلسفه اخلاق").review).toBe(true);
  expect(identify("","انسان در اسلام",3).review).toBe(true);
  expect(identify("","اخلاق حرفه‌ای").subject).toBeUndefined();
  expect(catalogFor([all[6]!,{...all[6]!,name:"غیره"}]).get(ids[6]!)?.review).toBe(true);
  expect(normalizeGeneral({passed:["human","human","unknown"],degree:"invalid"})).toEqual({...defaultGeneral,passed:["human"]});
});
test("manual reducer guards add, pick, ordinary apply and smart apply independently",()=>{
  const base=initialState("4051");
  const one=reducer(base,{type:"addCourse",course:ids[6]!});
  expect(reducer(one,{type:"addCourse",course:ids[7]!})).toBe(one);
  expect(reducer(one,{type:"pick",course:ids[7]!,group:all[7]!})).toBe(one);
  expect(reducer(one,{type:"applyCombination",groups:input([6,7]).groups})).toBe(one);
  expect(reducer(one,{type:"applyCombination",groups:input(five).groups,replaceCourses:true})).toBe(one);
  expect(active(reducer(one,{type:"applyCombination",groups:input(five).groups})).courses).toHaveLength(5);
  const free=reducer(one,{type:"settings",patch:{general:off}});
  expect(active(reducer(free,{type:"addCourse",course:ids[7]!})).courses).toHaveLength(2);
  expect(checkGeneral([ids[6]!,ids[7]!],off).duplicates.has(1)).toBe(true);
  const completed=reducer(base,{type:"settings",patch:{general:{...defaultGeneral,passed:["rights"]}}});
  expect(reducer(completed,{type:"addCourse",course:ids[6]!})).toBe(completed);
  expect(reducer(completed,{type:"applyCombination",groups:[all[6]!],replaceCourses:true})).toBe(completed);
});
test("search filters equivalents before ranking, allows one from every family and respects locks",()=>{
  expect(generate(input(five)).total).toBe(1);
  expect(generate(input([6,7])).total).toBe(0);
  expect(generate({...input([6,7]),general:off}).total).toBe(1);
  expect(generate(input([6,7],false)).total).toBe(3);
  const passed={...defaultGeneral,passed:["thought2"]};
  const pool=input([6,7,8,11,13]);
  expect(generateSmart({...pool,general:passed}).results[0]!.groups.map(g=>g.course).sort()).toEqual([ids[11],ids[13]].sort());
  expect(generateSmart({...pool,general:passed,courses:pool.courses.map(c=>({...c,locked:c.course===ids[7]?all[7]!.code:null}))}).total).toBe(0);
  expect(generateSmart({...pool,general:{...passed,enforce:false}}).bestUnits).toBe(4);
});
test("smart limit is independent of grouping, excludes all six mandatory courses, covers the final search slot",()=>{
  const pool=input([0,1,2,3,4,5,...five]);
  const smart=generateSmart(pool);
  expect(smart.bestUnits).toBe(16);
  expect(smart.total).toBe(10);
  expect(smart.results.every(r=>checkGeneral(r.groups.map(g=>g.course),defaultGeneral,catalog,true).count===2)).toBe(true);
  expect(generateSmart({...pool,general:{...defaultGeneral,smartLimit:false}}).bestUnits).toBe(22);
  expect(generateSmart({...input([6,7,8]),general:off}).bestUnits).toBe(4);
  expect(generateSmart({...input([6,7,8]),general:{...off,smartLimit:false}}).bestUnits).toBe(6);
  expect(generateSmart({...input([6,7,8]),general:{...defaultGeneral,smartLimit:false}}).bestUnits).toBe(2);
  expect(generateSmart({...pool,courses:pool.courses.map(c=>({...c,locked:c.course+"_01"}))}).explanation).toEqual({kind:"general",limit:true});
});
test("legacy preferences survive migration and no degree is inferred",()=>{
  const state=initialState("4051");
  const legacy=JSON.parse(JSON.stringify(state));
  delete legacy.scenarios[0].settings.general;
  legacy.scenarios[0].settings.manualMin=4;
  expect(active(normalizeState(legacy)!).settings).toMatchObject({manualMin:4,general:defaultGeneral});
  expect(normalizeGeneral({enforce:false,smartLimit:false,degree:"associate"})).toEqual({...off,smartLimit:false,degree:"associate"});
});
test("only explicit, unambiguous report rows are suggested as passed",()=>{
  const pairs=["9099048_01","9099049_01"];
  expect(reviewHistory(pairs,pairs,catalog).passed).toEqual([]);
  const report=reviewHistory(pairs,["9099048_01 قبول","9099049_01","تاریخ امامت گذرانده شده","9099055 انسان در اسلام قبول","9099041 مردود"],catalog);
  expect(report.eligible).toEqual(["9099049_01"]);
  expect(report.passed).toEqual(["thought2","imamate"]);
  expect(report.review).toEqual(["9099055"]);
  expect(reviewHistory(pairs,["9099048_01 انسان در اسلام"],catalog).review).toEqual(["9099048"]);
});

test("smart selection cannot reapply an exact pass, including mandatory courses with grouping off",()=>{
  const general={...off,passed:["thought1","thought2"]};
  const candidates=input([5,6,7]);
  const result=generateSmart({...candidates,general});
  expect(result.bestUnits).toBe(2);
  expect(result.results[0]!.groups[0]!.course).toBe(ids[7]);
  const current=reducer(initialState("4051"),{type:"settings",patch:{general}});
  expect(reducer(current,{type:"applyCombination",replaceCourses:true,groups:candidates.groups})).toBe(current);
});
