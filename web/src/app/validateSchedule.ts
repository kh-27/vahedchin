import { checkGeneral } from "../core/general";
import { examsConflict, findConflicts, groupsConflict, sessionInBlock } from "../core/conflict";
import { genderAllowed, unitsAllowed, unitLimits } from "../core/rules";
import type { Group } from "../core/types";
import { hasWeeklySchedule, isWeekly, matchesCourse } from "../core/weekly";
import { manualEventGroup, type Scenario } from "./scenario";
import type { TermIndex } from "./termIndex";

export type CourseStatus = "scheduled" | "choose" | "untimed" | "dated" | "invalid" | "conflict" | "blocked";

/** Resolve the complete worker payload or reject it without partially replacing the plan. */
export function resolveCombination(codes: string[], index: TermIndex) {
  const groups: Group[] = [];
  const seen = new Set<string>();
  for (const code of codes) {
    const group = index.byCode.get(code);
    if (!group || group.code !== code || !matchesCourse(group.course, group) || seen.has(group.course)) return null;
    seen.add(group.course);
    groups.push(group);
  }
  return groups;
}

/** Recheck the resolved proposal against current settings before committing a worker result. */
export function validProposal(s:Scenario, groups:Group[], smart:boolean) {
  const settings=s.settings;
  if (!unitsAllowed(groups.reduce((sum,g)=>sum+g.units,0),unitLimits(settings))) return false;
  const selected=new Map(groups.map(g=>[g.course,g]));
  if (s.courses.some(c=> (!smart && c.required && !selected.has(c.course)) ||
      (c.locked && (selected.has(c.course) || (smart && s.reportGroups?.some(code=>code.startsWith(c.course+"_")))) && selected.get(c.course)?.code!==c.locked))) return false;
  for (const g of groups) {
    const choice=s.courses.find(c=>c.course===g.course);
    if ((!smart && !choice) || (smart && (!s.reportGroups || !hasWeeklySchedule(g))) ||
        (s.reportGroups && !s.reportGroups.includes(g.code)) || choice?.excluded.includes(g.code) ||
        settings.excludedTeachers.includes(g.teacher) || !genderAllowed(g,settings.gender)) return false;
  }
  const blocks=[...settings.blocks,...s.manualEvents];
  const report=findConflicts(groups,{blocks});
  return !report.blocked.length && !report.conflicts.some(c=>c.kind==="exam" || !settings.allowClassConflicts);
}

/** FR-81. Derived on every scenario change. No persisted copy of times, status or totals. */
export function validateSchedule(s: Scenario, index: TermIndex) {
  const selected = s.courses.map(choice => {
    const course = choice.course;
    const info = index.courses.get(course);
    const code = s.picks[course];
    const raw = code && s.term === index.data.term ? index.byCode.get(code) : undefined;
    const group = raw && matchesCourse(course, raw) ? raw : undefined;
    const sessions = group?.sessions.filter(isWeekly) ?? [];
    const scheduled = !!group && hasWeeklySchedule(group);
    const invalid = !info || s.term !== index.data.term || (code !== undefined && !group) ||
      !!group?.sessions.some(session => session.day !== null && !isWeekly(session));
    const units = group?.units ?? info?.units ?? 0;
    return { course, name: group?.name ?? info?.name ?? course, units, code, group, sessions, scheduled, invalid, choice };
  });
  const picked = selected.flatMap(row => {
    if (!row.group) return [];
    return row.invalid ? [{ ...row.group, sessions: row.sessions }] : [row.group];
  });
  const allGroups = [...picked, ...s.manualEvents.map(manualEventGroup)];
  const report = findConflicts(allGroups, s.settings);
  const hits = new Set(report.conflicts.flatMap(c => [c.a.course, c.b.course]));
  for (const hit of report.blocked) hits.add(hit.group.course);
  const rows = selected.map(row => {
    const conflict = hits.has(row.course);
    let status: CourseStatus;
    if (row.invalid) status = "invalid";
    else if (conflict) status = "conflict";
    else if (row.scheduled) status = "scheduled";
    else if (row.group) status = row.group.sessions.length ? "dated" : "untimed";
    else {
      const options = index.courses.get(row.course)!.groups.filter(g =>
        (!row.choice.locked || row.choice.locked === g.code) && !row.choice.excluded.includes(g.code) &&
        !s.settings.excludedTeachers.includes(g.teacher) && genderAllowed(g, s.settings.gender) &&
        (!s.reportGroups || s.reportGroups.includes(g.code)));
      const overlaps = (g: Group) => g.sessions.some(a => s.settings.blocks.some(b => sessionInBlock(a,b))) ||
        allGroups.some(other => s.settings.allowClassConflicts
          ? g.exams.some(a => other.exams.some(b => examsConflict(a,b))) : groupsConflict(g,other));
      if (options.length && options.every(overlaps)) status = "blocked";
      else if (options.length && !options.some(hasWeeklySchedule)) status = "untimed";
      else status = "choose";
    }
    return { ...row, status, conflict };
  });
  const pending = rows.filter(row => !row.scheduled);
  const selectedUnits = rows.reduce((total,row) => total + row.units,0);
  const scheduledUnits = rows.reduce((total,row) => total + (row.scheduled ? row.units : 0),0);
  return {
    general: checkGeneral(rows.map(r=>r.course),s.settings.general,index.general),
    rows, byCourse: new Map(rows.map(row => [row.course,row])), picked, allGroups, report, pending,
    selectedCount: rows.length, validGroupCount: picked.length, scheduledCount: rows.length - pending.length,
    sessionCount: rows.reduce((n,row) => n + row.sessions.length,0),
    conflicts: rows.filter(row => row.conflict || row.status === "blocked"),
    selectedUnits, scheduledUnits, pendingUnits: selectedUnits - scheduledUnits,
    pickedUnits: picked.reduce((sum,g) => sum + g.units,0),
  };
}
export type Schedule = ReturnType<typeof validateSchedule>;
