import { catalogFor, checkGeneral, defaultGeneral, lookup, normalizeGeneral, type Catalog, type GeneralRules } from "../core/general";
import { matchesCourse, hasWeeklySchedule } from "../core/weekly";
/** Scenarios: the user's chosen courses, picks and settings (FR-20 to FR-25, FR-42, FR-44, FR-71). */

import type { TimeBlock } from "../core/conflict";
import type { CourseChoice, GenerateInput } from "../core/generate";
import { unitLimits, type Standing } from "../core/rules";
import { DEFAULT_PREFERENCES, type Preferences } from "../core/score";
import type { Day, Group } from "../core/types";

export interface ScenarioCourse {
  course: string;
  required: boolean;
  excluded: string[];
  locked: string | null;
}

export interface Settings {
  general: GeneralRules;
  standing: Standing;
  gpa: number | null;
  manualMin: number | null;
  manualMax: number | null;
  gender: "male" | "female" | null;
  blocks: TimeBlock[];
  allowClassConflicts: boolean;
  excludedTeachers: string[];
  prefs: Preferences;
  minExamGapDays: number | null;
}

export interface ManualEvent { id: string; name: string; day: Day; start: string; end: string; place: string; }

export interface Scenario {
  id: string;
  name: string;
  term: string;
  courses: ScenarioCourse[];
  manualEvents: ManualEvent[];
  /** Only confirmed metadata, never the PDF bytes or full report text. */
  reportInfo?: { name:string; number:string } | undefined;
  previousExamCodes?: string[];
  /** Allowed group codes from report 211/212. Null disables filtering. */
  reportGroups: string[] | null;
  reportSourceCodes?: string[] | null;
  /** The schedule: course -> chosen group code (manual or from a generated result). */
  picks: Record<string, string>;
  /** Fingerprint of each picked group when it was picked (FR-71). */
  snapshot: Record<string, string>;
  settings: Settings;
  updatedAt: number;
}

export interface AppState {
  scenarios: Scenario[];
  activeId: string;
}

export const DEFAULT_SETTINGS: Settings = {
  general: defaultGeneral,
  standing: "normal",
  gpa: null,
  manualMin: null,
  manualMax: null,
  gender: null,
  blocks: [],
  allowClassConflicts: false,
  excludedTeachers: [],
  prefs: DEFAULT_PREFERENCES,
  minExamGapDays: null,
};

let counter = 0;
export function newId(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createScenario(term: string, name: string, settings: Settings = DEFAULT_SETTINGS): Scenario {
  return { id: newId(), name, term, courses: [], manualEvents: [], previousExamCodes: [], reportGroups: null, reportSourceCodes: null, picks: {}, snapshot: {}, settings, updatedAt: Date.now() };
}

export function initialState(term: string): AppState {
  const s = createScenario(term, "برنامه ۱");
  return { scenarios: [s], activeId: s.id };
}

/** What a group looks like to the schedule; a change means the user should re-check it (FR-71). */
export function fingerprint(g: Group): string {
  return JSON.stringify([g.units, g.teacher, g.sessions, g.exams]);
}

export type Action =
  | { type: "resetSelection" }
  | { type: "setReportGroups"; codes: string[] | null; sourceCodes?: string[]; info?: Scenario["reportInfo"] }
  | { type: "addManualEvent"; event: ManualEvent }
  | { type: "removeManualEvent"; id: string }
  | { type: "addCourse"; course: string }
  | { type: "removeCourse"; course: string }
  | { type: "setRequired"; course: string; required: boolean }
  | { type: "toggleExcluded"; course: string; code: string }
  | { type: "setLocked"; course: string; code: string | null }
  | { type: "pick"; course: string; group: Group | null }
  | { type: "applyCombination"; groups: Group[]; replaceCourses?: boolean }
  | { type: "clearPicks" }
  | { type: "acceptChanges"; groups: Group[] }
  | { type: "settings"; patch: Partial<Settings> }
  | { type: "prefs"; patch: Partial<Preferences> }
  | { type: "addBlock"; block: TimeBlock }
  | { type: "removeBlock"; index: number }
  | { type: "newScenario"; term: string; name: string }
  | { type: "duplicateScenario"; name: string }
  | { type: "renameScenario"; name: string }
  | { type: "deleteScenario" }
  | { type: "switchScenario"; id: string }
  | { type: "importScenarios"; scenarios: Scenario[] }
  | { type: "replace"; state: AppState };

export function active(state: AppState): Scenario {
  return state.scenarios.find((s) => s.id === state.activeId) ?? state.scenarios[0]!;
}

function update(state: AppState, f: (s: Scenario) => Scenario): AppState {
  return {
    ...state,
    scenarios: state.scenarios.map((s) => (s.id === state.activeId ? { ...f(s), updatedAt: Date.now() } : s)),
  };
}

function updateCourse(s: Scenario, course: string, f: (c: ScenarioCourse) => ScenarioCourse): Scenario {
  return { ...s, courses: s.courses.map((c) => (c.course === course ? f(c) : c)) };
}

function withoutKey<T>(rec: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _drop, ...rest } = rec;
  return rest;
}

/** Shared guard for Enter, buttons, drag/drop, direct reducer actions and generated proposals. */
export function actionIssue(s:Scenario, action:Action, catalog?:Catalog) {
  const rules = s.settings.general;
  if (action.type==="applyCombination") {
    const data=catalog ?? catalogFor(action.groups);
    const ids=action.groups.map(g=>g.course);
    if(!action.replaceCourses) ids.push(...s.courses.map(c=>c.course));
    const check=checkGeneral(ids,rules,data,!!action.replaceCourses);
    if(check.blocked) return check;
  }
  if(action.type==="addCourse" || (action.type==="pick" && action.group)) {
    const data=catalog ?? (action.type==="pick" && action.group ? catalogFor([action.group]) : undefined);
    const bucket=lookup(action.course,data).subject?.bucket;
    if(bucket) {
      const check=checkGeneral([...s.courses.map(c=>c.course),action.course],rules,data);
      if(check.blocked && check.duplicates.has(bucket)) return check;
    }
  }
  return null;
}

export function reducer(state:AppState,action:Action):AppState {
  return reduceWithCatalog(state,action);
}

export function reduceWithCatalog(state: AppState, action: Action, catalog?:Catalog): AppState {
  if (actionIssue(active(state),action,catalog)) return state;
  switch (action.type) {
    case "resetSelection": return update(state, s => ({ ...s, courses: [], picks: {}, snapshot: {}, previousExamCodes: Object.keys(s.picks).length ? Object.values(s.picks) : s.previousExamCodes ?? [] }));
    case "setReportGroups": return update(state, (s) => ({ ...s, reportInfo: action.codes ? action.info : undefined, reportGroups: action.codes, reportSourceCodes: action.codes === null ? null : (action.sourceCodes ?? action.codes) }));
    case "addManualEvent": return update(state, (s) => ({ ...s, manualEvents: [...s.manualEvents, action.event] }));
    case "removeManualEvent": return update(state, (s) => ({ ...s, manualEvents: s.manualEvents.filter((event) => event.id !== action.id) }));
    case "addCourse":
      return update(state, (s) =>
        s.courses.some((c) => c.course === action.course)
          ? s
          : { ...s, courses: [...s.courses, { course: action.course, required: true, excluded: [], locked: null }] },
      );
    case "removeCourse":
      return update(state, (s) => {
        const code = s.picks[action.course];
        return {
          ...s,
          courses: s.courses.filter((c) => c.course !== action.course),
          picks: withoutKey(s.picks, action.course),
          snapshot: code ? withoutKey(s.snapshot, code) : s.snapshot,
        };
      });
    case "setRequired":
      return update(state, (s) => updateCourse(s, action.course, (c) => ({ ...c, required: action.required })));
    case "toggleExcluded":
      return update(state, (s) =>
        updateCourse(s, action.course, (c) => ({
          ...c,
          excluded: c.excluded.includes(action.code) ? c.excluded.filter((x) => x !== action.code) : [...c.excluded, action.code],
          locked: c.locked === action.code ? null : c.locked,
        })),
      );
    case "setLocked":
      return update(state, (s) =>
        updateCourse(s, action.course, (c) => ({
          ...c,
          locked: action.code,
          excluded: action.code ? c.excluded.filter((x) => x !== action.code) : c.excluded,
        })),
      );
    case "pick":
      if (action.group && !matchesCourse(action.course, action.group)) return state;
      return update(state, (s) => {
        const old = s.picks[action.course];
        const snapshot = old ? withoutKey(s.snapshot, old) : { ...s.snapshot };
        if (!action.group) return { ...s, picks: withoutKey(s.picks, action.course), snapshot };
        const withCourse = s.courses.some((c) => c.course === action.course)
          ? s.courses
          : [...s.courses, { course: action.course, required: true, excluded: [], locked: null }];
        return {
          ...s,
          courses: withCourse,
          picks: { ...s.picks, [action.course]: action.group.code },
          snapshot: { ...snapshot, [action.group.code]: fingerprint(action.group) },
        };
      });
    case "applyCombination":
      if (new Set(action.groups.map(g => g.course)).size !== action.groups.length ||
          action.groups.some(g => !matchesCourse(g.course, g))) return state;
      return update(state, (s) => ({
        ...s,
        courses: action.replaceCourses
          ? action.groups.map(g => s.courses.find(c => c.course === g.course) ?? {course:g.course,required:true,excluded:[],locked:null})
          : [...s.courses, ...action.groups.filter(g=>!s.courses.some(c=>c.course===g.course)).map(g=>({course:g.course,required:true,excluded:[],locked:null}))],
        picks: Object.fromEntries(action.groups.map((g) => [g.course, g.code])),
        snapshot: Object.fromEntries(action.groups.map((g) => [g.code, fingerprint(g)])),
      }));
    case "clearPicks":
      return update(state, (s) => ({ ...s, picks: {}, snapshot: {} }));
    case "acceptChanges":
      return update(state, (s) => ({ ...s, snapshot: { ...s.snapshot, ...Object.fromEntries(action.groups.map((g) => [g.code, fingerprint(g)])) } }));
    case "settings":
      return update(state, (s) => ({ ...s, settings: { ...s.settings, ...action.patch } }));
    case "prefs":
      return update(state, (s) => ({ ...s, settings: { ...s.settings, prefs: { ...s.settings.prefs, ...action.patch } } }));
    case "addBlock":
      return update(state, (s) => ({ ...s, settings: { ...s.settings, blocks: [...s.settings.blocks, action.block] } }));
    case "removeBlock":
      return update(state, (s) => ({ ...s, settings: { ...s.settings, blocks: s.settings.blocks.filter((_, i) => i !== action.index) } }));
    case "newScenario": {
      const s = createScenario(action.term, action.name, active(state).settings);
      return { scenarios: [...state.scenarios, s], activeId: s.id };
    }
    case "duplicateScenario": {
      const src = active(state);
      const s: Scenario = { ...structuredClone(src), id: newId(), name: action.name, updatedAt: Date.now() };
      return { scenarios: [...state.scenarios, s], activeId: s.id };
    }
    case "renameScenario":
      return update(state, (s) => ({ ...s, name: action.name }));
    case "deleteScenario": {
      if (state.scenarios.length === 1) return state;
      const scenarios = state.scenarios.filter((s) => s.id !== state.activeId);
      return { scenarios, activeId: scenarios[0]!.id };
    }
    case "switchScenario":
      return state.scenarios.some((s) => s.id === action.id) ? { ...state, activeId: action.id } : state;
    case "importScenarios": {
      if (action.scenarios.length === 0) return state;
      const taken = new Set(state.scenarios.map((s) => s.name));
      const added = action.scenarios.map((s) => {
        let name = s.name;
        for (let i = 2; taken.has(name); i++) name = `${s.name} (${i})`;
        taken.add(name);
        return { ...s, id: newId(), name, updatedAt: Date.now() };
      });
      return { scenarios: [...state.scenarios, ...added], activeId: added[0]!.id };
    }
    case "replace":
      return action.state;
  }
}

/** Input for the generator (FR-30): all courses of the scenario with its settings. */
export function generateInput(s: Scenario, groups: readonly Group[]): GenerateInput {
  const set = s.settings;
  const courses: CourseChoice[] = s.courses.map((c) => ({
    course: c.course,
    required: c.required,
    excluded: c.excluded,
    locked: c.locked,
  }));
  const wanted = new Set(courses.map((c) => c.course));
  return {
    groups: groups.filter((g) => matchesCourse(g.course,g) && wanted.has(g.course) && (!s.reportGroups || s.reportGroups.includes(g.code))),
    courses,
    general: set.general,
    limits: unitLimits({ gpa: set.gpa, standing: set.standing, manualMin: set.manualMin, manualMax: set.manualMax }),
    gender: set.gender,
    blocks: [...set.blocks, ...s.manualEvents.map(({ day, start, end }) => ({ day, start, end }))],
    allowClassConflicts: set.allowClassConflicts,
    excludedTeachers: set.excludedTeachers,
    preferences: set.prefs,
  };
}

/** Report 211/212 is the eligible-course authority, as confirmed for this university. */
export function smartInput(s: Scenario, groups: readonly Group[]): GenerateInput {
  const allowed = new Set(s.reportGroups ?? []);
  const eligible = groups.filter(group=>allowed.has(group.code));
  if (!eligible.length) throw new Error("report_required");
  const courses: ScenarioCourse[] = [...new Set(eligible.map(group=>group.course))].map(course=>{
    const current=s.courses.find(c=>c.course===course);
    return {course,required:!!current?.locked,excluded:current?.excluded ?? [],locked:current?.locked ?? null};
  });
  // Smart selection only maximizes credits that can actually be placed on the week.
  // Retain choices so a locked but untimed group fails instead of bypassing its lock.
  return generateInput({...s,courses},eligible.filter(hasWeeklySchedule));
}

export interface PickProblem {
  course: string;
  code: string;
  kind: "missing" | "changed";
}

/** FR-71: picked groups that disappeared from, or changed in, newly loaded data. */
export function pickProblems(s: Scenario, byCode: ReadonlyMap<string, Group>): PickProblem[] {
  const out: PickProblem[] = [];
  for (const [course, code] of Object.entries(s.picks)) {
    const g = byCode.get(code);
    if (!g || !matchesCourse(course,g)) out.push({ course, code, kind: "missing" });
    else if (s.snapshot[code] !== undefined && s.snapshot[code] !== fingerprint(g)) out.push({ course, code, kind: "changed" });
  }
  return out;
}

// FR-07: moving scenarios between devices as a JSON file.

export const EXPORT_APP = "vahedchin";
export const EXPORT_VERSION = 1;

export interface ExportFile {
  app: typeof EXPORT_APP;
  version: typeof EXPORT_VERSION;
  exportedAt: string;
  scenarios: Scenario[];
}

export function exportFile(state: AppState, now = new Date()): ExportFile {
  return { app: EXPORT_APP, version: EXPORT_VERSION, exportedAt: now.toISOString(), scenarios: state.scenarios };
}

export class ImportError extends Error {}

/** Reads an exported file; throws ImportError (Persian message) when it is not one. */
export function parseImport(text: string): Scenario[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ImportError("فایل JSON معتبر نیست.");
  }
  const f = raw as Partial<ExportFile> | null;
  if (!f || typeof f !== "object" || f.app !== EXPORT_APP) throw new ImportError("این فایل خروجی واحدچین نیست.");
  if (f.version !== EXPORT_VERSION) throw new ImportError(`نسخه فایل (${String(f.version)}) پشتیبانی نمی‌شود.`);
  if (!Array.isArray(f.scenarios)) throw new ImportError("فایل هیچ برنامه‌ای ندارد.");
  const scenarios = f.scenarios.map(normalizeScenario);
  if (scenarios.some((s) => s === null)) throw new ImportError("بعضی برنامه‌های فایل خراب‌اند.");
  return scenarios as Scenario[];
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isStrRecord = (x: unknown): x is Record<string, string> => isObj(x) && Object.values(x).every((v) => typeof v === "string");
const numOrNull = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);

/** Checks a stored or imported scenario and fills settings added in later versions. */
export function normalizeScenario(x: unknown): Scenario | null {
  if (!isObj(x) || typeof x.id !== "string" || typeof x.name !== "string" || typeof x.term !== "string") return null;
  if (!Array.isArray(x.courses) || !isStrRecord(x.picks) || !isStrRecord(x.snapshot ?? {})) return null;
  const courses: ScenarioCourse[] = [];
  for (const c of x.courses) {
    if (!isObj(c) || typeof c.course !== "string") return null;
    courses.push({
      course: c.course,
      required: c.required !== false,
      excluded: Array.isArray(c.excluded) ? c.excluded.filter((e): e is string => typeof e === "string") : [],
      locked: typeof c.locked === "string" ? c.locked : null,
    });
  }
  // Legacy backups may have a pick without a choice. Keep its original key for review.
  for (const course of Object.keys(x.picks)) {
    if (!courses.some(c => c.course === course)) courses.push({course, required:true, locked:null, excluded:[]});
  }
  const st = isObj(x.settings) ? x.settings : {};
  const prefs = isObj(st.prefs) ? st.prefs : {};
  const standing = st.standing === "excellent" || st.standing === "probation" ? st.standing : "normal";
  const gender = st.gender === "male" || st.gender === "female" ? st.gender : null;
  const blocks = Array.isArray(st.blocks)
    ? st.blocks.filter(
        (b): b is TimeBlock =>
          isObj(b) && Number.isInteger(b.day) && (b.day as number) >= 0 && (b.day as number) <= 6 && typeof b.start === "string" && typeof b.end === "string",
      )
    : [];
  const weight = (k: keyof Preferences) => (typeof prefs[k] === "number" ? (prefs[k] as number) : (DEFAULT_PREFERENCES[k] as number));
  return {
    id: x.id,
    name: x.name,
    term: x.term,
    courses: [...new Map(courses.map(c => [c.course,c])).values()],
    manualEvents: Array.isArray(x.manualEvents) ? x.manualEvents.filter((v): v is ManualEvent => isObj(v) && typeof v.id === "string" && typeof v.name === "string" && v.name.length > 0 && Number.isInteger(v.day) && (v.day as number) >= 0 && (v.day as number) <= 6 && typeof v.start === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.start) && typeof v.end === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.end) && v.start < v.end && typeof v.place === "string") : [],
    previousExamCodes: Array.isArray(x.previousExamCodes) ? x.previousExamCodes.filter((v): v is string => typeof v==="string" && /^\d{7}_\d{2}$/.test(v)) : [],
    reportInfo: isObj(x.reportInfo) && typeof x.reportInfo.name==="string" ? { name:x.reportInfo.name.slice(0,255), number:(x.reportInfo.number==="211" || x.reportInfo.number==="212") ? x.reportInfo.number : "" } : undefined,
    reportGroups: Array.isArray(x.reportGroups) ? x.reportGroups.filter((code): code is string => typeof code === "string" && /^\d{7}_\d{2}$/.test(code)) : null,
    reportSourceCodes: Array.isArray(x.reportSourceCodes) ? [...new Set(x.reportSourceCodes.filter((code): code is string => typeof code === "string" && /^\d{7}_\d{2}$/.test(code)))] : null,
    picks: x.picks,
    snapshot: (x.snapshot as Record<string, string> | undefined) ?? {},
    settings: {
      general: normalizeGeneral(st.general),
      standing,
      gpa: numOrNull(st.gpa),
      manualMin: numOrNull(st.manualMin),
      manualMax: numOrNull(st.manualMax),
      gender,
      blocks,
      allowClassConflicts: st.allowClassConflicts === true,
      excludedTeachers: Array.isArray(st.excludedTeachers) ? st.excludedTeachers.filter((v): v is string => typeof v === "string") : [],
      minExamGapDays: numOrNull(st.minExamGapDays),
      prefs: {
        fewerDays: weight("fewerDays"),
        early: weight("early"),
        noClassBefore: typeof prefs.noClassBefore === "string" && prefs.noClassBefore ? prefs.noClassBefore : null,
        lessIdle: weight("lessIdle"),
        teacher: weight("teacher"),
        preferredTeachers: Array.isArray(prefs.preferredTeachers) ? prefs.preferredTeachers.filter((t): t is string => typeof t === "string") : [],
        examSpacing: weight("examSpacing"),
        balance: weight("balance"),
        credits: weight("credits"),
        dayPreference: weight("dayPreference"),
        preferredDays: Array.isArray(prefs.preferredDays) ? prefs.preferredDays.filter((d): d is number => Number.isInteger(d) && Number(d)>=0 && Number(d)<=6) : [],
      },
    },
    updatedAt: typeof x.updatedAt === "number" ? x.updatedAt : Date.now(),
  };
}

/** A stored AppState, checked; null if unusable. */
export function normalizeState(x: unknown): AppState | null {
  if (!isObj(x) || !Array.isArray(x.scenarios)) return null;
  const scenarios = x.scenarios.map(normalizeScenario).filter((s): s is Scenario => s !== null);
  if (scenarios.length === 0) return null;
  const activeId = typeof x.activeId === "string" && scenarios.some((s) => s.id === x.activeId) ? x.activeId : scenarios[0]!.id;
  return { scenarios, activeId };
}

/** Convert a user's weekly activity to a zero-credit block for rendering and conflict detection. */
export function manualEventGroup(event: ManualEvent): Group {
  return { code: `manual_${event.id}`, course: `manual_${event.id}`, group: "", name: event.name, units: 0, practicalUnits: 0, capacity: 0, registered: 0, waitlist: 0, gender: "mixed", teacher: "", sessions: [{kind: "problem_solving", type: "theory", day: event.day, date: null, start: event.start, end: event.end, week: "all", half: null, place: event.place, weekNumber: null}], exams: [], notes: "", otherCenters: false, emergencyDrop: false, department: 0 };
}
