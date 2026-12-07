import {describe,expect,it} from "vitest";
import {DEFAULT_PREFERENCES,features,profile,weigh,scoringWeights,loadImbalance,type Preferences} from "./score";
import {exam,group,session} from "./test-utils";

const only = (patch: Partial<Preferences>): Preferences => ({...DEFAULT_PREFERENCES,fewerDays:0,lessIdle:0,early:0,teacher:0,examSpacing:0,balance:0,credits:0,dayPreference:0,...patch});
const rate = (groups:ReturnType<typeof group>[],prefs:Preferences,max=20)=>weigh(features(groups.map(g=>profile(g,prefs))),prefs,max);
describe("FR-77: absolute 1–10 preference quality",()=>{
 it("awards 10 only to an ideal match and keeps all ratings bounded",()=>{
  const prefs=only({credits:10});
  expect(rate([group("1000001_01",[],[],{units:20})],prefs).score).toBe(10);
  expect(rate([group("1000001_01",[],[],{units:0})],prefs).score).toBe(1);
  expect(rate([],prefs).score).toBe(1);
  expect(rate([group("1000001_01",[],[],{units:30})],prefs).score).toBe(10);
  expect(rate([group("1000001_01")],prefs,0).score).toBe(10);
 });
 it("fewer campus days and fewer gaps improve the relevant quality",()=>{
  const compact=[group("1000001_01",[session(0,"08:00","10:00")]),group("1000002_01",[session(0,"10:00","12:00")])];
  const spread=[compact[0]!,group("1000002_02",[session(1,"14:00","16:00")])];
  expect(rate(compact,only({fewerDays:10})).score).toBeGreaterThan(rate(spread,only({fewerDays:10})).score);
  const gap=[compact[0]!,group("1000002_03",[session(0,"14:00","16:00")])];
  expect(rate(compact,only({lessIdle:10})).score).toBe(10);
  expect(rate(gap,only({lessIdle:10})).score).toBeLessThan(10);
 });
 it("changing weights changes which tradeoff is preferred",()=>{
  const oneDay=[group("1000001_01",[session(0,"08:00","10:00"),session(0,"16:00","18:00")])];
  const twoDays=[group("1000001_02",[session(0,"08:00","10:00"),session(1,"08:00","10:00")])];
  expect(rate(oneDay,only({fewerDays:10})).score).toBeGreaterThan(rate(twoDays,only({fewerDays:10})).score);
  expect(rate(twoDays,only({lessIdle:10})).score).toBeGreaterThan(rate(oneDay,only({lessIdle:10})).score);
 });
 it("exam spacing, instructors, start time, preferred days and balance are measurable",()=>{
  const a=group("1000001_01",[session(0,"08:00","10:00")],[exam("1405/10/10","08:00","10:00")],{teacher:"الف"});
  const b=group("1000002_01",[session(1,"08:00","12:00")],[exam("1405/10/10","10:00","12:00")],{teacher:"ب"});
  const far={...b,exams:[exam("1405/10/15","10:00","12:00")]};
  expect(rate([a,far],only({examSpacing:10})).score).toBeGreaterThan(rate([a,b],only({examSpacing:10})).score);
  expect(rate([a],only({teacher:10,preferredTeachers:["الف"]})).score).toBe(10);
  expect(rate([b],only({teacher:10,preferredTeachers:["الف"]})).score).toBe(1);
  expect(rate([a],only({early:10,noClassBefore:"09:00"})).score).toBe(1);
  expect(rate([a],only({dayPreference:10,preferredDays:[0]})).score).toBe(10);
  expect(rate([a],only({dayPreference:10,preferredDays:[1]})).score).toBe(1);
  expect(rate([a,b],only({balance:10})).score).toBeLessThan(rate([a,{...b,sessions:[session(1,"08:00","10:00")]}],only({balance:10})).score);
 });
 it("explains every point, handles empty criteria and sanitizes unusable weights",()=>{
  const prefs={...DEFAULT_PREFERENCES,preferredDays:[0],dayPreference:3};
  const rating=rate([group("1000001_01",[session(0,"08:00","10:00")])],prefs);
  expect(1+Object.values(rating.parts).reduce((sum,n)=>sum+n,0)).toBeCloseTo(rating.score,10);
  expect(rating.criteria.every(c=>c.quality>=1&&c.quality<=10)).toBe(true);
  expect(scoringWeights(only({}))).toMatchObject({days:3,units:2});
  expect(scoringWeights(only({fewerDays:Infinity,credits:-4,teacher:9,early:9,dayPreference:9}))).toMatchObject({days:3,units:2});
  expect(scoringWeights(only({credits:100})).units).toBe(10);
  expect(loadImbalance(0,0,0)).toBe(0);
  expect(loadImbalance(10,100,2)).toBe(1);
 });
});
