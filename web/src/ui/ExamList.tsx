import { t, tr } from "../lib/i18n";
/** FR-41: exams in Jalali date order with the weekday; FR-11/FR-12 marks. */

import { examsConflict, findConflicts } from "../core/conflict";
import { daysBetween } from "../core/time";
import type { Exam, Group } from "../core/types";
import { timeRange } from "../lib/labels";
import { fa, faDate, faDayDate } from "../lib/text";
import { courseColor } from "./WeekGrid";

type ExamProps = { groups: Group[]; colorOf: (course: string) => number; minGapDays: number | null };

const sortedExams = (groups: Group[]) => groups
    .flatMap((g) => g.exams.map((exam) => ({ g, exam })))
    .sort((a, b) => a.exam.date.localeCompare(b.exam.date) || a.exam.start.localeCompare(b.exam.start));

export function ExamSchedule(props: ExamProps) {
  const exams = sortedExams(props.groups);
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? "";
  const today = `${part("year")}/${part("month")}/${part("day")}`;
  const next = exams.find(({ exam }) => exam.date >= today);
  const conflicts = findConflicts(props.groups).conflicts.filter(c => c.kind === "exam").length;
  return <section className="card exam-card" id="exam-schedule" aria-labelledby="exams-heading">
    <div className="row between gap"><h2 id="exams-heading">{t("برنامه امتحانات")}</h2><span className="small muted">{tr("به ترتیب تاریخ", "By date", "حسب التاريخ")}</span></div>
    <div className="exam-summary">
      <div className="next-exam"><span>{tr("نزدیک‌ترین امتحان", "Next exam", "الامتحان القادم")}</span>
        <strong>{next ? faDate(next.exam.date) : tr("امتحان پیش‌رو ندارد", "No upcoming exams", "لا توجد امتحانات قادمة")}</strong>
        {next && <small>{fa(next.g.name)} · <bdi>{timeRange(next.exam.start, next.exam.end)}</bdi></small>}
      </div>
      <div data-stat="total"><span>{tr("تعداد امتحان‌ها", "Total exams", "عدد الامتحانات")}</span><strong>{fa(exams.length)}</strong></div>
      <div data-stat="conflicts" className={conflicts ? "bad-text" : ""}><span>{t("تداخل")}</span><strong>{fa(conflicts)}</strong></div>
    </div>
    <ExamList {...props} />
  </section>;
}

export function ExamList({ groups, colorOf, minGapDays }: ExamProps) {
  const exams = sortedExams(groups);
  if (exams.length === 0) return <p className="muted">{t("امتحانی در این برنامه نیست.")}</p>;

  const status = (g: Group, e: Exam) => {
    const others = exams.filter((o) => o.g.code !== g.code);
    if (others.some((o) => examsConflict(o.exam, e))) return "conflict";
    if (others.some((o) => o.exam.date === e.date)) return "same-day";
    if (minGapDays !== null && others.some((o) => Math.abs(daysBetween(o.exam.date, e.date)) < minGapDays)) return "close";
    return "";
  };

  return (
    <ol className="exams">
      {exams.map(({ g, exam }, i) => {
        const st = status(g, exam);
        return (
          <li key={`${g.code}-${exam.kind}-${i}`} className={st}>
            <span className="dot" style={{ background: courseColor(colorOf(g.course)) }} />
            <span className="exam-date">{faDayDate(exam.date)}</span>
            <bdi className="exam-time">{timeRange(exam.start, exam.end)}</bdi>
            <span className="exam-name">
              {fa(g.name)}
              {exam.kind === "practical" && ` (${t("عملی")})`}
            </span>
            {st === "conflict" && <span className="tag bad">{t("تداخل")}</span>}
            {st === "same-day" && <span className="tag warn">{t("هم‌روز")}</span>}
            {st === "close" && <span className="tag warn">{t("نزدیک")}</span>}
          </li>
        );
      })}
    </ol>
  );
}
