import type { Group, Session } from "../core/types";

// Only explicit delivery markers. A course title or an empty room is not evidence.
const clean = (s:string) => s.replace(/ي/g,"ی").replace(/[\s\u200c]+/g," ").trim();
export function virtual(group:Group, session?:Session):boolean {
  if (group.code.startsWith("manual_")) return false;
  const place = (s:Session) => /(?:^|[ (])(?:مجازی|آنلاین|غیر ?حضوری)(?:$|[ ()،-])/.test(clean(s.place));
  if (session ? place(session) : group.sessions.some(place)) return true;
  if (session && /(?:^| )حضوری(?:$| )/.test(clean(session.place))) return false;
  if (!session && group.sessions.length && group.sessions.every(s=>/(?:^| )حضوری(?:$| )/.test(clean(s.place)))) return false;
  return /^(?:(?:کلاس|دوره|درس) )?(?:به صورت )?(?:مجازی|آنلاین|غیر ?حضوری)(?:$|[.]| (?:و مدت|برگزار می شود|است))/u.test(clean(group.notes));
}

export const monitorPath="M2 4H22V18H2Z M12 18V21M7 21H17 M6 10Q12 4 18 10 M9 13Q12 10 15 13 M12 15h.1";
