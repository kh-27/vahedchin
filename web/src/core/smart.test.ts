import {describe,expect,it} from "vitest";
import {generate} from "./generate";
import {generateSmart} from "./smart";
import {findConflicts} from "./conflict";
import {group,session,exam} from "./test-utils";

describe("FR-78: maximize eligible credits before quality",()=>{
 it.each([[8,6,5],[8,6,4],[7,6,5]])("falls below 20 when only %j credits are feasible",(a,b,c)=>{
  const groups=[a,b,c].map((units,i)=>group(`100000${i}_01`,[],[],{units}));
  const result=generateSmart({groups,courses:groups.map(g=>({course:g.course,required:true})),limits:{min:12,max:20}});
  expect(result.bestUnits).toBe(a+b+c);
  expect(result.results.every(r=>r.units===a+b+c)).toBe(true);
  expect(result.complete).toBe(true);
 });
 it("discards earlier lower-credit results after discovering a better feasible load",()=>{
  const a=group("1000001_01",[session(0,"08:00","10:00")],[],{units:3});
  const b=group("1000002_01",[session(1,"08:00","10:00")],[],{units:3});
  const c=group("1000003_01",[session(0,"08:00","10:00")],[],{units:2});
  const result=generateSmart({groups:[a,b,c],courses:[a,b,c].map(g=>({course:g.course,required:false})),limits:{min:0,max:5}});
  expect(result.results).toHaveLength(1);
  expect(result.results[0]!.groups.map(g=>g.code).sort()).toEqual([b.code,c.code].sort());
  expect(result.total).toBe(1);
 });
 it("agrees with exhaustive valid combinations and preserves descending quality",()=>{
  const groups=[group("1000001_01",[session(0,"08:00","10:00")]),group("1000001_02",[session(2,"08:00","10:00")]),group("1000002_01",[session(0,"10:00","12:00")]),group("1000003_01",[session(0,"08:00","10:00")],[],{units:2})];
  const input={groups,courses:[...new Set(groups.map(g=>g.course))].map(course=>({course,required:false})),limits:{min:3,max:8},maxResults:100};
  const all=generate(input);const max=Math.max(...all.results.map(r=>r.units));
  const result=generateSmart(input);
  expect(result.results.map(r=>r.groups.map(g=>g.code).sort().join("|")).sort()).toEqual(all.results.filter(r=>r.units===max).map(r=>r.groups.map(g=>g.code).sort().join("|")).sort());
  expect(result.results.map(r=>r.score)).toEqual(result.results.map(r=>r.score).sort((a,b)=>b-a));
  expect(result.results.every(r=>findConflicts(r.groups).conflicts.length===0)).toBe(true);
 });
 it("retains locks, exclusions, gender, blocked times, exam restrictions and credit floor",()=>{
  const a=group("1000001_01",[session(0,"08:00","10:00")],[exam("1405/10/10","08:00","10:00")]);
  const b=group("1000002_01",[session(1,"08:00","10:00")],a.exams,{gender:"male"});
  const input={groups:[a,b],courses:[{course:a.course,required:false,locked:a.code},{course:b.course,required:false}],limits:{min:3,max:6}};
  expect(generateSmart({...input,allowClassConflicts:true}).bestUnits).toBe(3);
  expect(generateSmart({...input,gender:"female"}).results[0]!.groups).toEqual([a]);
  expect(generateSmart({...input,excludedTeachers:["" ]}).results).toEqual([]);
  expect(generateSmart({...input,blocks:[{day:0 as const,start:"08:00",end:"10:00"}]}).results).toEqual([]);
  expect(generateSmart({...input,limits:{min:12,max:20}}).results).toEqual([]);
  expect(generateSmart({...input,maxNodes:2}).complete).toBe(false);
  expect(generateSmart({...input,maxResults:0}).results).toEqual([]);
 });
});
