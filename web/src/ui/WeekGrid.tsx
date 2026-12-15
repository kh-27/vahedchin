import {sessionLocation} from "../lib/sessionLocation";
import { virtual } from "../lib/virtual";
import { Virtual } from "./Virtual";
import { useScheduleFlip } from "./motion";
import { useState, useRef } from "react";
import { t, tr } from "../lib/i18n";
/** FR-40: weekly table with continuous hours, a color per course and odd/even marks. */

import { DAY_NAMES } from "../core/time";
import type { Day, Group } from "../core/types";
import { weekLabel } from "../lib/labels";
import { fa } from "../lib/text";
import { weekLayout } from "./weekLayout";

const PX_PER_MIN = 1.4;

export function courseColor(index: number): string {
  return `var(--c${index % 10})`;
}

export function WeekGrid({ groups, colorOf }: { groups: Group[]; colorOf: (course: string) => number }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [dayView, setDayView] = useState(false);
  const [day, setDay] = useState<Day>(0);
  const gridRef = useRef<HTMLDivElement>(null);
  useScheduleFlip(gridRef, groups.map(g => g.code + JSON.stringify(g.sessions)).join("|"));
  const layout = weekLayout(groups);
  if (!layout) return <p className="muted">{t("هنوز کلاسی در این برنامه نیست.")}</p>;
  const { days, t0, t1, blocks } = layout;
  const hours = Array.from({ length: (t1 - t0) / 60 + 1 }, (_, i) => t0 / 60 + i);
  // Give simultaneous sessions more space while retaining all weekday headers.
  const shortDays = tr("ش ی د س چ پ ج", "Sat Sun Mon Tue Wed Thu Fri", "سبت أحد إثن ثلا أرب خمي جمع").split(" ");
  const tracks = days.map(day => {
    const lanes = Math.max(0, ...blocks.filter(b => b.day === day).map(b => b.lanes));
    return `minmax(34px, ${lanes || 0.7}fr)`;
  });
  const columns = `var(--hours-width, 2.2rem) ${tracks.join(" ")}`;
  const duration = Math.max(60, t1 - t0);
  const keyOf = (b: typeof blocks[number]) => [b.group.code, b.day, b.start, b.end, b.session.weekNumber, b.session.week, b.session.half, b.session.place].join(":");
  const detail = blocks.find(b => keyOf(b) === selected);
  const describe = (b: typeof blocks[number]) => [
    fa(b.group.name), virtual(b.group,b.session) && tr("کلاس مجازی","Online class","محاضرة افتراضية"), t(DAY_NAMES[b.day]!), fa(b.session.start) + "–" + fa(b.session.end),
    b.group.teacher && fa(b.group.teacher), sessionLocation(b.group,b.session).place, sessionLocation(b.group,b.session).room, weekLabel(b.session),
    b.conflict && tr("تداخل کلاس", "Class conflict", "تعارض محاضرة"),
  ].filter(Boolean).join(" — ");


  return (
    <div className={`week-view ${dayView ? "show-day-view" : ""}`} ref={gridRef}>
    <div className="mobile-week-tools" aria-label={tr("نمای جدول", "Timetable view", "عرض الجدول")}>
      <button aria-pressed={!dayView} onClick={() => setDayView(false)}>{tr("کل هفته", "Week", "الأسبوع")}</button>
      <button aria-pressed={dayView} onClick={() => setDayView(true)}>{tr("روزانه", "Day", "يومي")}</button>
    </div>
    {dayView && <div className="mobile-day-agenda">
      <div className="agenda-days">{days.map(d => <button key={d} aria-pressed={day === d} onClick={() => setDay(d)}>{t(DAY_NAMES[d]!)}</button>)}</div>
      {blocks.filter(b => b.day === day).map(b => <button className={`agenda-class ${b.conflict ? "agenda-conflict" : ""}`} key={keyOf(b)} onClick={() => setSelected(keyOf(b))}>
        <bdi>{fa(b.session.start)}–{fa(b.session.end)}</bdi>
        <strong><Virtual group={b.group} session={b.session}/>{fa(b.group.name)}</strong>
        <span>{b.group.teacher} {b.session.place && "· " + b.session.place}</span>
        {b.conflict && <small>{tr("تداخل کلاس", "Class overlap", "تعارض محاضرة")}</small>}
      </button>)}
      {!blocks.some(b => b.day === day) && <p className="muted small">{tr("در این روز کلاسی نیست.", "No classes on this day.", "لا توجد محاضرات في هذا اليوم.")}</p>}
    </div>}
    <div className="week-scroll" tabIndex={0} role="region" aria-label={t("جدول هفتگی")}>
    <div className="week" role="table" aria-label={t("جدول هفتگی")}>
      <div className="week-head" role="row" style={{ gridTemplateColumns: columns }}>
        <span />
        {days.map((d) => (
          <span key={d} role="columnheader" aria-label={t(DAY_NAMES[d]!)} title={t(DAY_NAMES[d]!)}>
            <b className="full-day">{t(DAY_NAMES[d]!)}</b>
            <b className="short-day">{shortDays[d]}</b>
          </span>
        ))}
      </div>
      <div className="week-body" style={{ gridTemplateColumns: columns, minHeight:`calc(var(--session-hour-height, 0px) * ${duration/60})`, height: `min(var(--week-height, ${duration * PX_PER_MIN}px), ${Math.max(108, duration * PX_PER_MIN)}px)` }}>
        <div className="week-hours">
          {hours.map((h) => (
            <span key={h} style={{ top: `${(h * 60 - t0) / duration * 100}%` }}>
              {fa(h)}
            </span>
          ))}
        </div>
        {days.map((d) => (
          <div key={d} className="week-day" role="cell" style={{ backgroundSize: `100% ${60 / duration * 100}%` }}>
            {blocks
              .filter((b) => b.day === d)
              .map((b, i) => {
                return (
                  <button
                    data-group={b.group.code}
                    data-flip-id={keyOf(b)}
                    type="button"
                    aria-label={describe(b)}
                    aria-pressed={selected === keyOf(b)}
                    onClick={() => setSelected(selected === keyOf(b) ? null : keyOf(b))}
                    key={i}
                    className={`block${b.conflict ? " conflict" : ""}${b.mark ? " partial" : ""}`}
                    style={{
                      top: `${(b.start - t0) / duration * 100}%`,
                      height: `calc(${(b.end - b.start) / duration * 100}% - 2px)`,
                      insetInlineStart: `${(b.lane / b.lanes) * 100}%`,
                      width: `${100 / b.lanes}%`,
                      background: courseColor(colorOf(b.group.course)),
                    }}
                    title={describe(b)}
                  >
                    {b.mark && <span className="mark">{b.mark}</span>}
                    <span className="block-name"><Virtual group={b.group} session={b.session}/>{fa(b.group.name)}</span>
                    {b.group.teacher && <span className="block-detail">{fa(b.group.teacher)}</span>}
                    <span className="block-time">
                      {fa(b.session.start)}–{fa(b.session.end)}
                    </span>
                    <span className="block-location">{sessionLocation(b.group,b.session).place}<br/>{sessionLocation(b.group,b.session).room}</span>
                  </button>
                );
              })}
          </div>
        ))}
      </div>
    </div>
    </div>
    {detail && <div className="week-selection card" role="status">
      <p><Virtual group={detail.group} session={detail.session}/>{describe(detail)}</p>
      <button className="link small-btn" onClick={() => setSelected(null)}>{tr("بستن", "Close", "إغلاق")}</button>
    </div>}
    </div>
  );
}
