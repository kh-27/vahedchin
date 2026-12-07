/** Weighted preferences and the score of a combination (FR-25, FR-31). Scores are absolute quality ratings from 1 to 10; higher is better. */

import { jalaliToJdn, toMinutes } from "./time";
import type { Group } from "./types";

export interface Preferences {
  /** Importance of fewer campus days. */
  fewerDays: number;
  /** Importance of avoiding classes before `noClassBefore`. */
  early: number;
  noClassBefore: string | null; // "HH:MM"
  /** Importance of a compact timetable with fewer idle hours. */
  lessIdle: number;
  /** Importance of matching `preferredTeachers`. */
  teacher: number;
  preferredTeachers: string[];
  /** Importance of spacing exams apart; proximity is normalized per exam pair. */
  examSpacing: number;
  balance: number;
  credits: number;
  dayPreference: number;
  preferredDays: number[];
}

export const DEFAULT_PREFERENCES: Preferences = {
  fewerDays: 3,
  early: 0,
  noClassBefore: null,
  lessIdle: 2,
  teacher: 0,
  preferredTeachers: [],
  examSpacing: 2,
  balance: 1,
  credits: 2,
  dayPreference: 0,
  preferredDays: [],
};

export const EXAM_WINDOW_DAYS = 3;

/** Raw measures of one combination. */
export interface Features {
  days: number;
  earlyDays: number;
  idleHours: number;
  otherTeachers: number;
  examCloseness: number;
  groupCount: number;
  examPairs: number;
  classHours: number;
  imbalance: number;
  outsidePreferredDays: number;
  units: number;
}

/** Each preference's weighted share of the score (FR-31). */
export type Criterion = "days" | "earlyDays" | "idleHours" | "otherTeachers" | "examCloseness" | "imbalance" | "outsidePreferredDays" | "units";
export type ScoreParts = Record<Criterion, number>;
export interface CriterionScore { key: Criterion; weight: number; quality: number; contribution: number; }

// A day is 5-minute slots from 06:00 to 24:00, packed into 32-bit words.
// Idle time = empty slots between the first and last busy slot of the day.
export const SLOT_MINUTES = 5;
const DAY_START = 6 * 60;
const SLOTS = (24 * 60 - DAY_START) / SLOT_MINUTES; // 216
export const SLOT_WORDS = Math.ceil(SLOTS / 32); // 7

/** Per-group data reused at every node of the search. */
export interface GroupProfile {
  dayMask: number;
  earlyMask: number;
  /** Days with weekly sessions, and each day's busy slots (same order). */
  days: number[];
  slots: Uint32Array[];
  /** Idle slots of each of those days with only this group. */
  idleAlone: number[];
  /** First and last non-empty word of each of those days. */
  wordLo: number[];
  wordHi: number[];
  examDays: number[];
  otherTeacher: 0 | 1;
  loads: number[];
  minutes: number;
  outsideMask: number;
  units: number;
}

export function profile(g: Group, prefs: Preferences): GroupProfile {
  const before = prefs.noClassBefore === null ? null : toMinutes(prefs.noClassBefore);
  const byDay = new Map<number, Uint32Array>();
  let dayMask = 0;
  let earlyMask = 0;
  for (const s of g.sessions) {
    if (s.day === null) continue; // single-date sessions (FR-65)
    const start = toMinutes(s.start);
    let words = byDay.get(s.day);
    if (!words) byDay.set(s.day, (words = new Uint32Array(SLOT_WORDS)));
    markSlots(words, start, toMinutes(s.end));
    dayMask |= 1 << s.day;
    if (before !== null && start < before) earlyMask |= 1 << s.day;
  }
  const days = [...byDay.keys()].sort((a, b) => a - b);
  return {
    dayMask,
    earlyMask,
    loads: days.map(d => [...byDay.get(d)!].reduce((sum, word) => sum + popcount(word), 0) * SLOT_MINUTES),
    minutes: [...byDay.values()].reduce((sum, words) => sum + [...words].reduce((n, word) => n + popcount(word), 0) * SLOT_MINUTES, 0),
    outsideMask: prefs.preferredDays.length ? dayMask & ~prefs.preferredDays.reduce((mask, d) => mask | (1 << d), 0) : 0,
    units: g.units,
    days,
    slots: days.map((d) => byDay.get(d)!),
    idleAlone: days.map((d) => idleSlots(byDay.get(d)!)),
    wordLo: days.map((d) => byDay.get(d)!.findIndex((x) => x !== 0)),
    wordHi: days.map((d) => byDay.get(d)!.findLastIndex((x) => x !== 0)),
    examDays: g.exams.map((e) => jalaliToJdn(e.date)),
    otherTeacher: prefs.preferredTeachers.includes(g.teacher) ? 0 : 1,
  };
}

/** Mark [start, end) minutes; times are rounded outward to whole slots. */
export function markSlots(words: Uint32Array, start: number, end: number): void {
  const a = Math.max(0, Math.floor((start - DAY_START) / SLOT_MINUTES));
  const b = Math.min(SLOTS, Math.ceil((end - DAY_START) / SLOT_MINUTES));
  for (let i = a; i < b; i++) words[i >>> 5]! |= 1 << (i & 31);
}

export function popcount(x: number): number {
  let v = x - ((x >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

/**
 * Empty slots between the first and last busy slot of words[offset + lo ..= offset + hi]
 * (the caller guarantees the other words of the day are empty).
 */
export function idleSlots(words: Uint32Array, offset = 0, lo = 0, hi = SLOT_WORDS - 1): number {
  let first = -1;
  let last = -1;
  let busy = 0;
  for (let w = lo; w <= hi; w++) {
    const x = words[offset + w]!;
    if (x === 0) continue;
    if (first < 0) first = w * 32 + (31 - Math.clz32(x & -x));
    last = w * 32 + (31 - Math.clz32(x));
    busy += popcount(x);
  }
  return first < 0 ? 0 : last - first + 1 - busy;
}

/** idleSlots of (words[offset ..] | extra) over words lo..hi, without writing anything. */
export function idleSlotsWith(words: Uint32Array, offset: number, extra: Uint32Array, lo = 0, hi = SLOT_WORDS - 1): number {
  let first = -1;
  let last = -1;
  let busy = 0;
  for (let w = lo; w <= hi; w++) {
    const x = (words[offset + w]! | extra[w]!) >>> 0;
    if (x === 0) continue;
    if (first < 0) first = w * 32 + (31 - Math.clz32(x & -x));
    last = w * 32 + (31 - Math.clz32(x));
    busy += popcount(x);
  }
  return first < 0 ? 0 : last - first + 1 - busy;
}

/** Closeness penalty of exam days a against b. */
export function examCloseness(a: readonly number[], b: readonly number[]): number {
  let sum = 0;
  for (const x of a) for (const y of b) sum += Math.max(0, EXAM_WINDOW_DAYS - Math.abs(x - y));
  return sum;
}

/** Features of a combination, computed from scratch (the generator keeps them incrementally). */
export function features(profiles: readonly GroupProfile[]): Features {
  let dayMask = 0;
  let earlyMask = 0;
  let otherTeachers = 0;
  let closeness = 0;
  const day = new Uint32Array(7 * SLOT_WORDS);
  const loads = new Array<number>(7).fill(0);
  let minutes = 0, examCount = 0, pairs = 0, outsideMask = 0, units = 0;
  for (let i = 0; i < profiles.length; i++) {
    const p = profiles[i]!;
    dayMask |= p.dayMask;
    earlyMask |= p.earlyMask;
    otherTeachers += p.otherTeacher;
    minutes += p.minutes; units += p.units; outsideMask |= p.outsideMask;
    pairs += examCount * p.examDays.length; examCount += p.examDays.length;
    p.days.forEach((d,k) => loads[d]! += p.loads[k]!);
    // Only pairs across groups: a group's own final and practical exam are fixed.
    for (let j = 0; j < i; j++) closeness += examCloseness(p.examDays, profiles[j]!.examDays);
    p.days.forEach((d, k) => {
      for (let w = 0; w < SLOT_WORDS; w++) day[d * SLOT_WORDS + w]! |= p.slots[k]![w]!;
    });
  }
  let idle = 0;
  for (let d = 0; d < 7; d++) idle += idleSlots(day, d * SLOT_WORDS);
  return {
    days: popcount(dayMask),
    earlyDays: popcount(earlyMask),
    idleHours: (idle * SLOT_MINUTES) / 60,
    otherTeachers,
    examCloseness: closeness,
    groupCount: profiles.length, examPairs: pairs, classHours: minutes / 60,
    imbalance: loadImbalance(minutes, loads.reduce((sum,n) => sum + n*n,0), popcount(dayMask)),
    outsidePreferredDays: popcount(outsideMask), units,
  };
}


/** Normalized variation in daily contact time: 0 is balanced, 1 is maximally uneven. */
export function loadImbalance(minutes: number, squares: number, days: number): number {
  return days <= 1 || minutes <= 0 ? 0 : Math.max(0, Math.min(1, (days * squares - minutes * minutes) / ((days - 1) * minutes * minutes)));
}
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const weight = (n: number) => Number.isFinite(n) ? Math.max(0, Math.min(10,n)) : 0;
export const CRITERIA: Criterion[] = ["days", "earlyDays", "idleHours", "otherTeachers", "examCloseness", "imbalance", "outsidePreferredDays", "units"];
export function scoringWeights(prefs: Preferences): ScoreParts {
  const weights = {
    days: weight(prefs.fewerDays), earlyDays: prefs.noClassBefore ? weight(prefs.early) : 0,
    idleHours: weight(prefs.lessIdle), otherTeachers: prefs.preferredTeachers.length ? weight(prefs.teacher) : 0,
    examCloseness: weight(prefs.examSpacing), imbalance: weight(prefs.balance),
    outsidePreferredDays: prefs.preferredDays.length ? weight(prefs.dayPreference) : 0, units: weight(prefs.credits),
  };
  return Object.values(weights).some(n => n > 0) ? weights : {days:3,earlyDays:0,idleHours:2,otherTeachers:0,examCloseness:2,imbalance:1,outsidePreferredDays:0,units:2};
}

/** Compile once per search, avoiding arrays/objects at millions of leaf nodes. */
export function compileScorer(prefs: Preferences, maxUnits = 20) {
  const w = scoringWeights(prefs);
  const total = Object.values(w).reduce((sum,n) => sum+n,0);
  return (days: number, earlyDays: number, idleHours: number, otherTeachers: number, closeness: number,
    count: number, pairs: number, hours: number, imbalance: number, outsideDays: number, units: number): number => {
    if (!count) return 1;
    const quality =
      w.days * clamp(days <= 1 ? 1 : (7-days)/6) +
      w.earlyDays * clamp(1-earlyDays/Math.max(1,days)) +
      w.idleHours * (hours <= 0 ? 1 : clamp(hours/(hours+idleHours))) +
      w.otherTeachers * clamp(1-otherTeachers/Math.max(1,count)) +
      w.examCloseness * clamp(1-closeness/Math.max(1,3*pairs)) +
      w.imbalance * clamp(1-imbalance) +
      w.outsidePreferredDays * clamp(1-outsideDays/Math.max(1,days)) +
      w.units * (maxUnits <= 0 ? 1 : clamp(units/maxUnits));
    return Math.max(1,Math.min(10,1+9*quality/total));
  };
}

/** Weighted normalized quality; contributions add to score minus its 1-point baseline. */
export function weigh(f: Features, prefs: Preferences, maxUnits = 20): {score:number;parts:ScoreParts;criteria:CriterionScore[];metrics:Features} {
  const w = scoringWeights(prefs), total = Object.values(w).reduce((sum,n)=>sum+n,0);
  const quality: ScoreParts = {
    days: clamp(f.days <= 1 ? 1 : (7-f.days)/6), earlyDays: clamp(1-f.earlyDays/Math.max(1,f.days)),
    idleHours: f.classHours <= 0 ? 1 : clamp(f.classHours/(f.classHours+f.idleHours)),
    otherTeachers: clamp(1-f.otherTeachers/Math.max(1,f.groupCount)),
    examCloseness: clamp(1-f.examCloseness/Math.max(1,3*f.examPairs)), imbalance: clamp(1-f.imbalance),
    outsidePreferredDays: clamp(1-f.outsidePreferredDays/Math.max(1,f.days)), units: maxUnits <= 0 ? 1 : clamp(f.units/maxUnits),
  };
  const parts = Object.fromEntries(CRITERIA.map(key=>[key,f.groupCount ? 9*w[key]*quality[key]/total : 0])) as ScoreParts;
  const score = compileScorer(prefs,maxUnits)(f.days,f.earlyDays,f.idleHours,f.otherTeachers,f.examCloseness,f.groupCount,f.examPairs,f.classHours,f.imbalance,f.outsidePreferredDays,f.units);
  return {score,parts,criteria:CRITERIA.map(key=>({key,weight:w[key],quality:1+9*quality[key],contribution:parts[key]})),metrics:f};
}
