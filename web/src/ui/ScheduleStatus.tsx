import type { CourseStatus, Schedule } from "../app/validateSchedule";
import { tr } from "../lib/i18n";
import { fa, faNumber } from "../lib/text";

function reason(status: CourseStatus) {
  switch (status) {
    case "scheduled": return tr("در جدول", "Scheduled", "مجدول");
    case "choose": return tr("گروه انتخاب کنید", "Choose a group", "اختر مجموعة");
    case "untimed": return tr("بدون ساعت هفتگی", "No weekly time", "بلا موعد أسبوعي");
    case "dated": return tr("فقط جلسهٔ تک‌تاریخی", "Single date only", "موعد واحد فقط");
    case "invalid": return tr("گروه یا زمان نامعتبر", "Invalid group or time", "مجموعة أو وقت غير صالح");
    case "conflict": return tr("دارای تداخل", "Conflict", "تعارض");
    case "blocked": return tr("تداخل همهٔ گروه‌ها", "All groups clash", "كل المجموعات متعارضة");
  }
}

export function StatusBadge({status}: {status: CourseStatus}) {
  return <span className="schedule-badge" data-status={status}>{reason(status)}</span>;
}

export function ScheduleWarning({schedule}: {schedule: Schedule}) {
  const {pending, scheduledUnits, selectedUnits, pendingUnits, validGroupCount, scheduledCount, sessionCount} = schedule;
  if (!pending.length) return null;
  const count = fa(pending.length);
  return <details className="schedule-warning">
    <summary>
      <strong>{tr(count+" درس در جدول هفتگی نیست", count+" courses missing from the week", count+" مقررات خارج الجدول الأسبوعي")}</strong>
      <span>{faNumber(scheduledUnits)} {tr("از","of","من")} {faNumber(selectedUnits)} {tr("واحد در جدول","credits scheduled","وحدات مجدولة")}</span>
    </summary>
    <p>{fa(validGroupCount)} {tr("گروه معتبر","valid groups","مجموعات صالحة")} · {fa(scheduledCount)} {tr("درس در جدول","scheduled courses","مقررات مجدولة")} · {fa(sessionCount)} {tr("جلسهٔ درسی","class sessions","محاضرات")} · {faNumber(pendingUnits)} {tr("واحد خارج از جدول","credits outside the week","وحدات خارج الجدول")}</p>
    <ul className="plain">{pending.map(({course,code,name,status,group,units}) =>
      <li key={course}><b>{fa(name)}</b> · <bdi dir="ltr">{fa(code ?? course)}</bdi> · {faNumber(units)} {tr("واحد","credits","وحدات")}
        <div>{reason(status)}{group?.notes && <> · {fa(group.notes)}</>}</div>
      </li>)}</ul>
  </details>;
}
