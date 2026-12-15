import type { Group, Session } from "./types";

const time = /^([01]\d|2[0-3]):[0-5]\d$/;
export function isWeekly(s: Session): boolean {
  return s.day !== null && Number.isInteger(s.day) && s.day >= 0 && s.day <= 6 &&
    time.test(s.start) && time.test(s.end) && s.start < s.end;
}

export function hasWeeklySchedule(g: Group): boolean {
  return g.sessions.some(isWeekly) && g.sessions.every(s => s.day === null || isWeekly(s));
}

export function matchesCourse(course: string, group: Group): boolean {
  return group.course === course && group.code === course + "_" + group.group;
}
