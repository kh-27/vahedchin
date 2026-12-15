import { expect, test } from "vitest";
import { group, session, exam } from "../core/test-utils";
import type { TermData } from "../core/types";
import { buildIndex } from "./termIndex";
import { active, initialState, normalizeState, reducer, smartInput, generateInput } from "./scenario";
import { resolveCombination, validateSchedule, validProposal } from "./validateSchedule";
import { weekLayout } from "../ui/weekLayout";
import { generate } from "../core/generate";
import { generateSmart } from "../core/smart";

const a = group("1000001_01",[session(0,"08:00","09:00"),session(2,"10:00","12:00")]);
const b = group("1000001_02",[session(3,"09:00","11:00")]);
const c = group("1000002_01",[],[exam("1405/10/10","08:00","10:00")],{name:a.name});
const d = group("1000003_01",[session(0,"08:30","10:00")]);
const e = group("1000004_01",[session(null,"10:00","11:00",{date:"1405/10/11"})]);
const groups = [a,b,c,d,e];
const index = buildIndex({term:"4051",groups,departments:[{faculty:"",department:"",level:""}]} as TermData);
const base = initialState("4051");
const chosen = reducer(base,{type:"applyCombination",groups:[a,c,e]});

test("FR-81: exact IDs, same titles, separate weekly, exam-only and single-date credits",()=>{
  const plan=validateSchedule(active(chosen),index);
  expect(plan).toMatchObject({selectedCount:3,validGroupCount:3,scheduledCount:1,sessionCount:2,
    selectedUnits:9,pickedUnits:9,scheduledUnits:3,pendingUnits:6});
  expect(plan.rows.map(r=>r.status)).toEqual(["scheduled","untimed","dated"]);
  expect(weekLayout(plan.allGroups)?.blocks).toHaveLength(plan.sessionCount);
  expect(plan.picked.flatMap(g=>g.exams)).toHaveLength(1);
  const changed=reducer(chosen,{type:"pick",course:a.course,group:b});
  expect(weekLayout(validateSchedule(active(changed),index).allGroups)?.blocks.map(x=>x.day)).toEqual([3]);
  const removed=reducer(changed,{type:"removeCourse",course:b.course});
  expect(weekLayout(validateSchedule(active(removed),index).allGroups)).toBeNull();
});

test("FR-81: stale, mismatched and orphaned backup picks remain reviewable without crediting unrelated groups",()=>{
  const s=active(chosen);
  const picks={[a.course]:c.code,[c.course]:"1000002_99",[b.course+"9"]:b.code,[d.course]:d.code};
  const restored=normalizeState({...base,scenarios:[{...s,picks,courses:[...s.courses,s.courses[0]]}]})!;
  const result=validateSchedule(active(restored),index);
  expect(result.selectedCount).toBe(5);
  expect(result.picked).toEqual([d]);
  expect(result.byCourse.get(a.course)?.status).toBe("invalid");
  expect(result.byCourse.get(c.course)?.status).toBe("invalid");
  expect(active(restored).picks).toEqual(picks);
  expect(validateSchedule({...s,term:"4041"},index).scheduledCount).toBe(0);
  expect(reducer(chosen,{type:"pick",course:a.course,group:c})).toBe(chosen);
  expect(resolveCombination([a.code,b.code],index)).toBeNull();
  expect(resolveCombination([a.code,"missing"],index)).toBeNull();
  expect(resolveCombination([a.code,c.code],index)).toEqual([a,c]);
});

test("FR-81: blocked alternatives, overlap and manual events are distinct from weekly credits",()=>{
  const pending=reducer(chosen,{type:"addCourse",course:d.course});
  expect(validateSchedule(active(pending),index).byCourse.get(d.course)?.status).toBe("blocked");
  const overlap=reducer(pending,{type:"pick",course:d.course,group:d});
  expect(validateSchedule(active(overlap),index).conflicts).toHaveLength(2);
  const manual=reducer(chosen,{type:"addManualEvent",event:{id:"1",name:"lab",day:0,start:"08:00",end:"09:00",place:""}});
  const result=validateSchedule(active(manual),index);
  expect(result.byCourse.get(a.course)?.status).toBe("conflict");
  expect(result.sessionCount).toBe(2);
  expect(weekLayout(result.allGroups)?.blocks).toHaveLength(3);
  expect(validateSchedule(active(reducer(manual,{type:"resetSelection"})),index).allGroups).toHaveLength(1);
});

test("FR-81: smart selection maximizes weekly credits, regular planning retains requested untimed courses and exam limits",()=>{
  const s=active(chosen);
  const input={...s,reportGroups:[a.code,c.code],settings:{...s.settings,manualMin:0,manualMax:6}};
  const smart=generateSmart(smartInput(input,groups));
  expect(smart.bestUnits).toBe(3);
  const regular=generateInput({...input,courses:input.courses.slice(0,2)},groups);
  expect(generate(regular).bestUnits).toBe(6);
  expect(generate({...regular,limits:{min:0,max:3}}).total).toBe(0);
});

test("FR-81: invalid time cannot turn an incomplete group into a scheduled course",()=>{
  const broken={...a,sessions:[a.sessions[0]!,session(3,"11:00","10:00")]};
  const data=buildIndex({...index.data,groups:[broken]});
  const result=validateSchedule(active(reducer(base,{type:"pick",course:a.course,group:broken})),data);
  expect(result.rows[0]?.status).toBe("invalid");
  expect(result.scheduledUnits).toBe(0);
  expect(weekLayout(result.allGroups)?.blocks).toHaveLength(1);
});

test("FR-83: check the whole proposal before replacing picks",()=>{
  const s=active(base);
  const current={...s,reportGroups:[a.code,d.code],settings:{...s.settings,manualMin:0}};
  expect(validProposal(current,[a],true)).toBe(true);
  expect(validProposal(current,[b],true)).toBe(false);
  expect(validProposal(current,[a,d],true)).toBe(false);
  expect(validProposal({...current,settings:{...current.settings,allowClassConflicts:true}},[a,d],true)).toBe(true);
  expect(validProposal({...current,settings:{...current.settings,manualMax:2}},[a],true)).toBe(false);
});
