import {EnrollmentCodes} from "./EnrollmentCodes";
import { virtual } from "../lib/virtual";
import { Virtual } from "./Virtual";
import { reviewHistory } from "../lib/generalReport";
import { subjects, lookup } from "../core/general";
import { ScheduleWarning, StatusBadge } from "./ScheduleStatus";
import type { Schedule } from "../app/validateSchedule";
import { hasWeeklySchedule } from "../core/weekly";
import { ActionMenu, Icon } from "./Controls";
import { ScheduleLoader } from "./ScheduleLoader";
import { createPortal } from "react-dom";
import { GroupDragHandle, type DragPosition } from "./GroupDragHandle";
import { WeekGrid } from "./WeekGrid";
import { findConflicts } from "../core/conflict";
import { t, tr } from "../lib/i18n";
/** FR-47 department browsing, FR-48 search across all courses, FR-49 group details, FR-26 gender. */

import { memo, useRef, useCallback, useEffect, useMemo, useState } from "react";
import { sessionsConflict } from "../core/conflict";
import { codesFromText } from "../lib/reportCodes";
import { readGolestanReport } from "../lib/report212";
import { genderAllowed } from "../core/rules";
import type { Action, Scenario } from "../app/scenario";
import { departmentsOf, search, type CourseInfo, type TermIndex } from "../app/termIndex";
import { timesSummary } from "../lib/labels";
import { fa, faNumber, latinDigits } from "../lib/text";
import { GroupDetails } from "./GroupDetails";
import { ManualEvents, Plan, ScheduleExport, Warnings } from "./Plan";
import { ExamList, ExamSchedule } from "./ExamList";
import type { PlanningMode } from "../worker/generate.worker";

const PAGE = 40;

export function Browse({
  children,
  schedule,
  index,
  scenario,
  dispatch,
  faculty,
  department,
  onPlace,
  onGenerate,
  onSmart,
  generationMode,
  onReset,
  generating,
  scheduleRevision,
  generationApplied,
  mobileBoard,
  onMobileBoardChange: setMobileBoard,
}: {
  children: React.ReactNode;
  schedule: Schedule;
  index: TermIndex;
  scenario: Scenario;
  dispatch: (a: Action) => void;
  faculty: string;
  department: number | null;
  onGenerate: () => void;
  onSmart: () => void;
  generationMode: PlanningMode;
  onReset: () => void;
  generating: boolean;
  scheduleRevision: number;
  generationApplied: boolean;
  mobileBoard: boolean;
  onMobileBoardChange: (show: boolean) => void;
  onPlace: (faculty: string, department: number | null) => void;
}) {
  const [drag, setDrag] = useState<DragPosition | null>(null);
  const [dragNotice, setDragNotice] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const resetDialog = useRef<HTMLDialogElement>(null);
  const lastRevision = useRef(scheduleRevision);
  useEffect(() => {
    const applied = scheduleRevision !== lastRevision.current;
    lastRevision.current = scheduleRevision;
    if (!mobileBoard || (!applied && !matchMedia("(max-width: 800px)").matches)) return;
    const board = document.getElementById("course-timetable-preview");
    if (!board) return;
    const motion = applied && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = requestAnimationFrame(() => {
      if (applied) board.querySelector(".week-scroll")?.scrollTo(0,0);
      board.scrollIntoView({block:"start",behavior: motion ? "smooth" : "instant"});
      if(applied) board.focus({preventScroll:true});
      if(motion) board.animate([{boxShadow:"0 0 0 3px var(--accent)"},{boxShadow:"0 0 0 0 transparent"}],{delay:400,duration:950});
    });
    return () => cancelAnimationFrame(frame);
  }, [mobileBoard,scheduleRevision]);
  useEffect(() => { if (Object.keys(scenario.picks).length === 0) setDragNotice(""); }, [scenario.picks, scenario.id]);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [reportMessage, setReportMessage] = useState("");
  const [reportText, setReportText] = useState("");
  const [pendingGroups, setPendingGroups] = useState<string[] | null>(null);
  const [pendingSource, setPendingSource] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const reportCodes = useMemo(() => scenario.reportGroups ? new Set(scenario.reportGroups) : null, [scenario.reportGroups]);
  const reportCourses = useMemo(() => reportCodes ? [...index.courses.values()].filter((c) => c.groups.some((g) => reportCodes.has(g.code))) : null, [index, reportCodes]);
  const depts = useMemo(() => (faculty ? departmentsOf(index, faculty) : []), [index, faculty]);

  const found = useMemo(() => (query.trim() ? search(index, query, reportCodes ? index.courses.size : 200) : null), [index, query, reportCodes]);
  const list: CourseInfo[] = found ? found.results.filter((c) => !reportCodes || c.groups.some((g) => reportCodes.has(g.code))) : reportCourses ?? (department !== null ? (index.byDepartment.get(department) ?? []) : []);

  const [history,setHistory]=useState<{passed:string[];review:string[]}>({passed:[],review:[]});
  const [confirmed,setConfirmed]=useState<string[]>([]);
  const [pendingInfo,setPendingInfo] = useState<Scenario["reportInfo"]>();
  const reviewReport = (pairs: string[], lines: string[], name="") => {
    const header=latinDigits(lines.slice(0,20).join(" "));
    const number=header.match(/(?:گزارش|report)\s*(?:شماره)?\s*[:：-]?\s*(21[12])(?!\d)/i)?.[1]
      ?? latinDigits(name).match(/(?:^|[^0-9])(21[12])(?![0-9])/)?.[1] ?? "";
    setPendingInfo({name,number});
    const result=reviewHistory(pairs,lines,index.general);
    setHistory(result);
    setConfirmed(result.passed);
    const codes=result.eligible;
    setPendingSource(codes);
    const matches = codes.filter(code => index.byCode.has(code));
    setPendingGroups(matches.length || result.passed.length ? matches : null);
    setReportMessage(!matches.length && result.passed.length ? "" : matches.length
      ? tr(`${fa(matches.length)} گروه تطبیق یافت؛ ${fa(codes.length - matches.length)} گروه در داده فعلی نبود. فهرست را بررسی و تأیید کنید.`, `${matches.length} groups matched; ${codes.length - matches.length} were absent. Review and confirm.`, `طابقت ${fa(matches.length)} مجموعة؛ غابت ${fa(codes.length - matches.length)} مجموعة. راجع النتائج وأكّدها.`)
      : tr("هیچ گروهی با داده ترم فعلی تطبیق نداشت؛ کدها و ترم گزارش را بررسی کنید.", "No groups match this semester; check the codes and semester.", "لا توجد مجموعات مطابقة؛ تحقق من الرموز والفصل."));
  };

  const {picked: pickedGroups, allGroups: activeGroups, report, selectedUnits, scheduledUnits} = schedule;
  async function importPdf(file:File) {
    setMobileBoard(false);
    setReading(true);
    setHistory({passed:[],review:[]});
    setPendingGroups(null);
    setReportMessage("");
    try {
      const lines:string[]=[];
      const codes = await readGolestanReport(file,lines);
      reviewReport(codes,lines,file.name);
    } catch (error) {
      setReportMessage(reportError(error));
    } finally {
      setReading(false);
      requestAnimationFrame(()=>reportPanel.current?.scrollIntoView({block:"start"}));
    }
  }
  const reportPanel=useRef<HTMLDivElement>(null);
  const reviewDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(!pendingGroups) return;
    const dialog=reviewDialog.current;
    dialog?.showModal();
    const viewport=window.visualViewport;
    function fit(){dialog?.style.setProperty("--visible-height",(viewport?.height ?? innerHeight)+"px");}
    fit();viewport?.addEventListener("resize",fit);
    return ()=>{viewport?.removeEventListener("resize",fit);dialog?.close();};
  },[pendingGroups]);
  function cancelReview(){
    setPendingGroups(null);
    setHistory({passed:[],review:[]});
    setReportMessage("");
  }
  const previousExams = (scenario.previousExamCodes ?? []).flatMap(code=>{
    const group=index.byCode.get(code);
    return group?.exams.length ? [group] : [];
  });
  const conflictCount = report.conflicts.length + report.blocked.length;
  const colorOf = (course: string) => Math.max(0, scenario.courses.findIndex(c => c.course === course));
  const showManual = () => {
    setMobileBoard(false);
    setManualOpen(true);
    requestAnimationFrame(() => document.getElementById("manual-activities")?.scrollIntoView({ block: "start", behavior: "instant" }));
  };
  const dragging = drag ? index.byCode.get(drag.code) : null;
  const previewGroups = dragging ? [...activeGroups.filter(g => g.course !== dragging.course), dragging] : activeGroups;
  const previewReport = dragging ? findConflicts(previewGroups) : report;
  const dropGroup = useCallback((code: string) => {
    const group = index.byCode.get(code);
    if (!group) return;
    const others = activeGroups.filter(g => g.course !== group.course);
    const conflict = others.some(other => group.sessions.some(a => other.sessions.some(b => sessionsConflict(a, b))));
    if (conflict && !scenario.settings.allowClassConflicts) {
      setDragNotice(tr("این گروه تداخل کلاس دارد؛ برای مجازکردن، گزینهٔ ترم آخر را فعال کنید.", "Class overlap. Enable final-semester mode to allow it.", "هناك تعارض. فعّل خيار الفصل الأخير للسماح به."));
      return;
    }
    dispatch({ type: "pick", course: group.course, group });
    setDragNotice(!hasWeeklySchedule(group) ? tr("گروه انتخاب شد اما زمان هفتگی ندارد.", "Group selected without a weekly time.", "تم اختيار مجموعة بلا موعد أسبوعي.") : tr("گروه به برنامه اضافه شد.", "Group added to your plan.", "أُضيفت المجموعة إلى جدولك."));
  }, [index, scenario, dispatch, activeGroups]);

  return (
    <section className="planner-dashboard">
      <div className="planner-actions" role="region" aria-label={tr("اقدامات برنامه", "Planner actions", "إجراءات الجدول")}>
        <div className="planner-overview"><span><strong>{fa(schedule.selectedCount)}</strong> {tr("درس", "courses", "مقررات")}</span><span className={schedule.pending.length ? "warn-text" : ""} title={tr("واحدهای انتخابی", "Selected credits", "الوحدات المختارة")}><strong>{faNumber(selectedUnits)}</strong> {tr("واحد", "credits", "وحدات")}</span>
          <span className={conflictCount ? "planner-conflicts bad-text" : "planner-conflicts"} role="status">{conflictCount ? tr(`${fa(conflictCount)} تداخل`, `${conflictCount} conflicts`, `${fa(conflictCount)} تعارض`) : tr("بدون تداخل", "No conflicts", "لا تعارض")}</span>
          <button className="link exam-jump" onClick={() => document.getElementById("exam-schedule")?.scrollIntoView({ block: "start", behavior: "instant" })}>{tr("امتحان‌ها", "Exams", "الامتحانات")} {fa(pickedGroups.reduce((count, group) => count + group.exams.length, 0))} ↓</button>
          <ActionMenu label={tr("اقدامات بیشتر", "More actions", "إجراءات إضافية")}>
          <button className="quick-manual" onClick={showManual}>{tr("افزودن فعالیت دستی", "Add an activity", "إضافة نشاط يدوي")}</button>
          <button className="restart-selection" onClick={()=>resetDialog.current?.showModal()}><span aria-hidden="true">↻ </span>{tr("از نو بچین","Start over","ابدأ من جديد")}</button>
          </ActionMenu>
        </div>
        <div className="planner-action-buttons">
          <button className="primary auto-arrange" title={tr("چیدن درس‌هایی که خودتان انتخاب کرده‌اید", "Arrange the courses you selected", "ترتيب المقررات التي اخترتها")} disabled={scenario.courses.length === 0 || reading || generating} onClick={onGenerate}>{generating && generationMode === "arrange" ? tr("در حال چیدن…", "Generating…", "جارٍ الترتيب…") : t("چیدن خودکار")}</button>
          <button className="smart-enroll secondary" disabled={!reportCodes?.size || reading || generating} title={reportCodes?.size ? tr("پیشنهاد درس و گروه از درس‌های مجاز گزارش؛ ابتدا پیش‌نمایش، سپس اعمال", "Suggest eligible courses from your report; preview before applying", "اقتراح مقررات مسموحة من التقرير؛ معاينة ثم تطبيق") : tr("ابتدا گزارش ۲۱۱ یا ۲۱۲ را وارد و تأیید کنید", "Import and confirm report 211 or 212 first", "استورد تقرير ٢١١ أو ٢١٢ وأكده أولاً")} onClick={onSmart}>{generating && generationMode === "smart" ? tr("در حال پیشنهاد…", "Finding suggestions…", "جارٍ الاقتراح…") : tr("انتخاب واحد هوشمند", "Smart course selection", "اختيار المقررات الذكي")}</button>
          <button className="mobile-board-toggle" aria-controls="course-timetable-preview" aria-expanded={mobileBoard} onClick={() => setMobileBoard(!mobileBoard)} aria-label={mobileBoard ? tr("بازگشت به درس‌ها", "Back to courses", "العودة للمقررات") : tr("نمایش جدول", "Show timetable", "عرض الجدول")}><Icon name={mobileBoard ? "list" : "calendar"} /></button>
        </div>
      </div>
      <dialog className="restart-dialog" ref={resetDialog} aria-labelledby="restart-heading">
        <h2 id="restart-heading">{tr("از نو بچین؟","Start over?","البدء من جديد؟")}</h2>
        <p>{tr("تمام دروس انتخاب‌شده و برنامه هفتگی فعلی پاک می‌شوند و می‌توانید انتخاب واحد را از ابتدا شروع کنید.","Clear all selected courses and start planning again.","سيتم مسح المقررات المختارة والجدول الحالي لتبدأ من جديد.")}</p>
        <p className="small muted">{tr("فعالیت‌ها، امتحان‌های قبلی، گزارش و تنظیمات حفظ می‌شوند.","Activities, previous exams, report and preferences are kept.","تُحفظ الأنشطة والامتحانات السابقة والتقرير والإعدادات.")}</p>
        <form method="dialog" className="row wrap gap">
          <button autoFocus>{tr("انصراف","Cancel","إلغاء")}</button>
          <button className="restart-selection" onClick={onReset}>{tr("بله، از نو بچین","Yes, start over","نعم، ابدأ من جديد")}</button>
        </form>
      </dialog>
      <div className="report-bar">
        {reportCodes && <div className="report-file" role="status">
          <strong>✓ {tr("گزارش","Report","تقرير")} {fa(scenario.reportInfo?.number || "211/212")} {tr("بارگذاری شد","loaded","محمّل")}</strong>
          {scenario.reportInfo?.name && <bdi title={scenario.reportInfo.name}>{scenario.reportInfo.name}</bdi>}
        </div>}
        <label className="report-upload">
          <span aria-hidden="true">↑</span>
          {reading ? tr("در حال خواندن…","Reading…","جارٍ التحميل…") : reportCodes ? tr("جایگزینی","Replace","استبدال") : tr("بارگذاری گزارش ۲۱۱/۲۱۲","Upload report 211/212","رفع تقرير ٢١١/٢١٢")}
          <input type="file" accept="application/pdf,.pdf" disabled={reading} onChange={e=>{
            const file=e.target.files?.[0];
            e.target.value="";
            if(file) void importPdf(file);
          }}/>
        </label>
        {reportCodes && <ActionMenu label={tr("مدیریت گزارش","Manage report","إدارة التقرير")}>
          <button onClick={()=>{setMobileBoard(false);requestAnimationFrame(()=>reportPanel.current?.scrollIntoView({block:"start"}));}}>{tr("جزئیات تطبیق","Match details","تفاصيل المطابقة")}</button>
          <button className="bad-text" disabled={reading} onClick={()=>{dispatch({type:"setReportGroups",codes:null});setReportMessage("");setPendingGroups(null);setHistory({passed:[],review:[]});setReportText("");}}>{tr("حذف گزارش","Remove report","حذف التقرير")}</button>
        </ActionMenu>}
      </div>
      <div className="course-workspace">
      <div className="course-library">
      <ScheduleWarning schedule={schedule} />
      <ManualEvents key={scenario.id} scenario={scenario} dispatch={dispatch} open={manualOpen} onOpenChange={setManualOpen} />
      <div className="course-catalog" role="region" aria-label={tr("فهرست دروس", "Course catalog", "قائمة المقررات")} tabIndex={0}>
      <div className="card stack">
        <label className="field">
          <span>{t("جست‌وجو در همه دروس (نام، کد یا استاد)")}</span>
          <input
            type="search"
            value={query}
            placeholder={tr("نام درس، استاد یا کد ۷ رقمی", "Course, instructor or 7-digit code", "اسم المقرر أو الأستاذ أو رمز من ٧ أرقام")}
            onKeyDown={(e) => {
              const code = latinDigits(query.trim());
              if (e.key === "Enter" && !e.nativeEvent.isComposing && list.length === 1 && list[0]?.course === code) {
                e.preventDefault();
                dispatch({ type: "addCourse", course: code });
              }
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
          />
        </label>
        {list.length === 1 && list[0]?.course === latinDigits(query.trim()) &&
          <p role="status">{scenario.courses.some((c) => c.course === list[0]!.course)
            ? tr("در برنامهٔ شماست", "In your schedule", "مضاف إلى جدولك")
            : tr("برای افزودن این درس Enter را بزنید.", "Press Enter to add this course.", "اضغط Enter لإضافة هذا المقرر.")}</p>}
        {!query.trim() && !reportCodes && (
          <details className="course-filters">
            <summary>{tr("فیلتر دروس", "Course filters", "تصفية المقررات")}{faculty && " · " + faculty}</summary>
            <div className="row wrap gap">
            <label className="field grow">
              <span>{t("دانشکده")}</span>
              <select value={faculty} onChange={(e) => onPlace(e.target.value, null)}>
                <option value="">{t("انتخاب کنید")}</option>
                {index.faculties.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label className="field grow">
              <span>{t("گروه آموزشی و مقطع")}</span>
              <select
                value={department ?? ""}
                disabled={!faculty}
                onChange={(e) => onPlace(faculty, e.target.value === "" ? null : Number(e.target.value))}
              >
                <option value="">{t("انتخاب کنید")}</option>
                {depts.map((i) => (
                  <option key={i} value={i}>
                    {index.data.departments[i]!.department} — {index.data.departments[i]!.level}
                  </option>
                ))}
              </select>
            </label>
            </div>
          </details>
        )}
      </div>

      <div ref={reportPanel} className="report-panel stack">
        {!pendingGroups && reportMessage && <p role="status" className="small">{reportMessage}</p>}
        {pendingGroups && <dialog className="report-dialog" ref={reviewDialog} aria-labelledby="report-heading" onCancel={cancelReview}>
          <header><h2 id="report-heading">{tr("بارگذاری گزارش","Upload report","تحميل التقرير")} {fa(pendingInfo?.number || "211/212")}</h2><button onClick={cancelReview} aria-label={t("بستن")}>×</button></header>
          <div className="review-body stack">
          <p role="status">{reportMessage}</p>
        {!!history.review.length && <p className="warn-text small">{tr("تطبیق نام یا کد نیازمند بررسی است. سابقهٔ قبولی خودکار ثبت نشد.","Check these names or codes. No pass was inferred.","تحقق من الأسماء أو الرموز. لم يُسجّل اجتياز تلقائي.")} {fa(history.review.join(" / "))}</p>}

          {pendingInfo?.name && <bdi className="small pending-file">{pendingInfo.name}</bdi>}
          <p className="small muted">{tr("گزارش مجازها کارنامه نیست. سوابق قبولی را در تنظیمات ← قواعد دروس عمومی بررسی کنید.","Check prior passes in Settings → General education rules. Eligibility alone does not establish a pass.","راجع المقررات المجتازة في الإعدادات. الإتاحة لا تثبت الاجتياز.")}</p>
          {!!history.passed.length && <fieldset className="history-confirm">
            <legend>{tr("تأیید قبولی‌های گزارش","Confirm passed courses","تأكيد المقررات المجتازة")}</legend>
            {subjects.filter(s=>history.passed.includes(s.id)).map(s=><label className="check" key={s.id}>
              <input type="checkbox" checked={confirmed.includes(s.id)} onChange={e=>setConfirmed(e.target.checked ? [...confirmed,s.id] : confirmed.filter(id=>id!==s.id))}/>{s.title}
            </label>)}
          </fieldset>}
          <ul className="plain report-preview">{pendingGroups.map(code => {
            const group = index.byCode.get(code)!;
            return <li key={code}>{group.name} · <bdi>{fa(code)}</bdi> · {group.teacher}</li>;
          })}</ul>
          </div><footer><button onClick={cancelReview}>{tr("انصراف","Cancel","إلغاء")}</button>
          <button className="primary" onClick={() => {
            const general=scenario.settings.general;
            if(confirmed.length) dispatch({type:"settings",patch:{general:{...general,passed:[...new Set([...general.passed,...confirmed])]}}});
            if(pendingGroups.length) dispatch({ type: "setReportGroups", codes: pendingGroups, sourceCodes: pendingSource, info:pendingInfo });
            setQuery("");
            document.querySelector(".course-catalog")?.scrollTo(0,0);
            document.querySelector(".report-text-fallback")?.removeAttribute("open");
            setReportText("");
            setHistory({passed:[],review:[]});
            setShown(PAGE);
            setPendingGroups(null);
            setReportMessage("");
          }}>{!pendingGroups.length ? tr("تأیید سوابق","Confirm history","تأكيد السجل") : tr("تأیید و پردازش", "Confirm and process", "تأكيد ومعالجة")}</button></footer>
        </dialog>}
        <details className="report-text-fallback">
          <summary>{tr("ورود با متن کپی‌شدهٔ گزارش", "Paste report text", "لصق نص التقرير")}</summary>
          <label className="field">
            <span>{tr("متن گزارش یا کد درس و گروه، مثل 1916021_01", "Report text or course/group codes, e.g. 1916021_01", "نص التقرير أو رموز المقرر والمجموعة، مثل 1916021_01")}</span>
            <textarea rows={4} value={reportText} onChange={e => setReportText(e.target.value)} />
          </label>
          <button disabled={reading || !reportText.trim()} onClick={() => reviewReport(codesFromText(reportText),reportText.split(/\r?\n/))}>
            {tr("بررسی کدها", "Review codes", "فحص الرموز")}
          </button>
        </details>
        {reading && <ScheduleLoader>{tr("در حال خواندن گروه‌های درسی از گزارش…", "Reading course groups from the report…", "جارٍ قراءة مجموعات المقررات من التقرير…")}</ScheduleLoader>}
        {reportCodes && !pendingGroups && <ReportMatches codes={scenario.reportSourceCodes ?? scenario.reportGroups!} index={index} legacy={!scenario.reportSourceCodes} />}
      </div>
      {found && (
        <p className="muted small search-count">
          {list.length === 0 ? t("درسی پیدا نشد.") : `${fa(list.length)}${found.more && !reportCodes ? "+" : ""} ${tr("درس", "courses", "مقررات")}`}
        </p>
      )}
      {!found && !reportCodes && department === null && <p className="muted">{t("دانشکده و گروه آموزشی را انتخاب کنید، یا جست‌وجو کنید.")}</p>}

      {generating && <ScheduleLoader>{tr("در حال بررسی محدودیت‌ها و چیدن برنامه…", "Checking constraints and building your schedule…", "جارٍ فحص القيود وترتيب جدولك…")}</ScheduleLoader>}
      <ul className="plain courses">
        {list.slice(0, shown).map((c) => (
          <CourseCard schedule={schedule} key={c.course} c={c} index={index} scenario={scenario} dispatch={dispatch} showFaculty={found !== null} onDrag={setDrag} onDrop={dropGroup} />
        ))}
      </ul>
      {list.length > shown && (
        <button className="secondary wide" onClick={() => setShown(shown + PAGE)}>
          {tr("نمایش", "Show", "عرض")} {fa(Math.min(PAGE, list.length - shown))} {tr("درس دیگر", "more courses", "مقررات أخرى")}
        </button>
      )}
      </div>
      <Plan schedule={schedule} index={index} scenario={scenario} dispatch={dispatch} colorOf={colorOf} onBrowse={() => document.querySelector(".course-catalog")?.scrollIntoView({ block: "start" })} />
      </div>
      <div className="schedule-column">
      <aside tabIndex={-1} id="course-timetable-preview" className={`browse-board ${mobileBoard ? "mobile-board-open" : ""} ${drag ? "is-dragging" : ""} ${drag?.over ? "drop-hover" : ""}`} data-schedule-drop="">
        <div className="board-heading"><div><span className="eyebrow">{tr("پیش‌نمایش زنده", "Live preview", "معاينة مباشرة")}</span><h2>{t("جدول هفتگی")}</h2></div>
          <span className="credit-total">{faNumber(scheduledUnits)} <small>{tr("واحد در جدول", "scheduled credits", "وحدات مجدولة")}</small></span></div>
        <p className="board-hint">{tr("گروه را به جدول بکشید.", "Use the Drag handle to bring a group here.", "استخدم مقبض السحب لإضافة مجموعة هنا.")}</p>
        <ScheduleWarning schedule={schedule} />
        {generationApplied && !schedule.general.blocked && !schedule.pending.length && !schedule.conflicts.length && <p className="small generation-feedback" role="status">{tr("برنامه با موفقیت اعمال شد", "Suggested schedule applied to your timetable.", "تم تطبيق الجدول المقترح.")}</p>}
        <WeekGrid groups={previewGroups} colorOf={course => Math.max(0, scenario.courses.findIndex(c => c.course === course))} />
        {previewReport.conflicts.length > 0 && <p className="conflict-banner" role="status">{tr("تداخل در برنامه", "Schedule conflict", "تعارض في الجدول")} · {fa(previewReport.conflicts.length)}</p>}
        <div className="board-selected">{pickedGroups.map(group => <div key={group.code}><span><Virtual group={group}/>{group.name}</span><StatusBadge status={schedule.byCourse.get(group.course)!.status} /><button className="link" aria-label={tr(`برداشتن ${group.name}`, `Remove ${group.name}`, `إزالة ${group.name}`)} onClick={() => dispatch({ type: "pick", course: group.course, group: null })}>×</button></div>)}</div>
        {dragNotice && <p className="small" role="status">{dragNotice}</p>}
      </aside>
      <ExamSchedule groups={pickedGroups} colorOf={colorOf} minGapDays={scenario.settings.minExamGapDays} />
      {!!previousExams.length && <details className="card previous-exams" open={!pickedGroups.length}>
        <summary>{tr("امتحان‌های برنامهٔ قبلی","Previous plan exams","امتحانات الجدول السابق")}</summary>
        <ExamList groups={previousExams} colorOf={colorOf} minGapDays={scenario.settings.minExamGapDays}/>
      </details>}
      <Warnings report={report} />
      <ScheduleExport schedule={schedule} index={index} scenario={scenario} colorOf={colorOf} />
      <EnrollmentCodes key={schedule.rows.filter(row=>row.scheduled && !row.invalid).map(row=>row.code).join("|")} groups={schedule.rows.flatMap(row=>row.scheduled && !row.invalid && row.group ? [row.group] : [])}/>
      </div>
      </div>
      {children}
      {dragNotice && !mobileBoard && <p className="mobile-drag-notice" role="status">{dragNotice}</p>}
      {drag && createPortal(<>
        <div className="drag-ghost" style={{ left: drag.x + 14, top: drag.y - 20 }}>{dragging?.name}</div>
        <div className={`mobile-drop-target ${drag.over ? "drop-hover" : ""}`} data-schedule-drop="">{tr("برای افزودن اینجا رها کن", "Drop here to add", "أفلت هنا للإضافة")}</div>
      </>, document.body)}
    </section>
  );
}

const CourseCard = memo(function CourseCard({
  schedule,
  c,
  index,
  scenario,
  dispatch,
  showFaculty,
  onDrag,
  onDrop,
}: {
  schedule: Schedule;
  c: CourseInfo;
  index: TermIndex;
  scenario: Scenario;
  dispatch: (a: Action) => void;
  showFaculty: boolean;
  onDrag: (position: DragPosition | null) => void;
  onDrop: (code: string) => void;
}) {
  const faculties = [...new Set(c.departments.map((d) => index.data.departments[d]!.faculty))].join("، ");
  const [open, setOpen] = useState(false);
  const row = schedule.byCourse.get(c.course);
  const inPlan = !!row;
  const match=lookup(c.course,index.general);
  const bucket=match.subject?.bucket;
  const gender = scenario.settings.gender;
  const groups = c.groups.filter((g) => genderAllowed(g, gender) && (!scenario.reportGroups || scenario.reportGroups.includes(g.code)));
  const teachers = [...new Set(groups.map(g => g.teacher.trim()).filter(Boolean))];
  const hidden = c.groups.length - groups.length;
  const picked = row?.group?.code;
  const others = schedule.allGroups.filter(g => g.course !== c.course);
  const classClash = (g: typeof groups[number]) => others.some((other) => g.sessions.some((a) => other.sessions.some((b) => sessionsConflict(a, b))));

  return (
    <li className={`card course${inPlan ? " in-plan" : ""}`}>
      <div className="course-head">
        <button className="link course-title" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="course-name"><Virtual group={row?.group ?? (groups.every(g=>virtual(g)) ? groups[0] : undefined)}/>{fa(c.name)}</span>
          <span className="course-meta">
            {row && <StatusBadge status={row.status} />}
            <span className="meta-code">{tr("کد", "Code", "الرمز")} <bdi>{fa(c.course)}</bdi></span>
            <span className="meta-units">{faNumber(row?.units ?? c.units)} {tr("واحد", "credits", "وحدات")}</span>
            <span className="meta-groups">{fa(groups.length)} {tr("گروه", "groups", "مجموعات")}</span>
          </span>
          {showFaculty && <span className="muted small">{faculties}</span>}
        </button>
        <button
          className={inPlan ? "secondary" : "primary"}
          onClick={() => dispatch(inPlan ? { type: "removeCourse", course: c.course } : { type: "addCourse", course: c.course })}
        >
          {inPlan ? t("حذف از برنامه") : t("افزودن")}
        </button>
      </div>
      {match.review && <p className="small warn-text">{tr("هم‌ارزی این درس نیازمند بررسی است.","Equivalence requires review.","التكافؤ يحتاج إلى مراجعة.")}</p>}
      {!!bucket && <details className="course-family"><summary>{tr("هم‌گروه‌های معارف","Equivalent electives","المقررات المتكافئة")} · {fa(bucket)}{subjects.some(s=>s.bucket===bucket&&scenario.settings.general.passed.includes(s.id)) && tr(" · گذرانده شده"," · completed"," · مكتملة")}</summary>
        {subjects.filter(s=>s.bucket===bucket).map(s=>s.title).join(" / ")}
      </details>}
      {groups.length > 0 && <div className="course-teachers">
        <span className="small muted">{tr("استاد", "Instructor", "الأستاذ")}</span>
        {teachers.length === 0 && <span>{tr("اعلام نشده", "To be announced", "لم يُعلن بعد")}</span>}
        {(open ? teachers : teachers.slice(0, 1)).map(name => <span className="teacher-rating" key={name}>
          <span>{name}</span>
          <span className="rating-stars" role="img" aria-label={tr("بدون امتیاز", "Not yet rated", "لا يوجد تقييم")} title={tr("بدون امتیاز", "Not yet rated", "لا يوجد تقييم")}>☆☆☆☆☆</span>
        </span>)}
        {!open && teachers.length > 1 && <button className="link small-btn" onClick={() => setOpen(true)}>
          +{fa(teachers.length - 1)} {tr("استاد دیگر", "more instructors", "أساتذة آخرون")}
        </button>}
      </div>}
      {open && (
        <ul className="plain groups">
          {groups.map((g) => (
            <li key={g.code} className={picked === g.code ? "picked" : ""}>
              <GroupDetails g={g} reportDate={index.data.reportDate} />
              <div className="row gap group-actions">
                <GroupDragHandle code={g.code} disabled={picked === g.code} onMove={onDrag} onDrop={onDrop} />
                <button
                  className={picked === g.code ? "secondary small-btn" : "small-btn"}
                  disabled={picked !== g.code && !scenario.settings.allowClassConflicts && classClash(g)}
                  title={picked !== g.code && !scenario.settings.allowClassConflicts && classClash(g) ? tr("تداخل کلاس؛ برای مجاز کردن، گزینه ترم آخر را در تنظیمات فعال کنید.", "Class conflict; enable final-semester mode in settings to allow it.", "تعارض محاضرة؛ فعّل خيار الفصل الأخير للسماح به.") : undefined}
                  onClick={() => dispatch({ type: "pick", course: c.course, group: picked === g.code ? null : g })}
                >
                  {hasWeeklySchedule(g) ? (picked === g.code ? t("برداشتن از جدول") : t("گذاشتن در جدول")) : picked === g.code ? tr("لغو انتخاب گروه","Unselect group","إلغاء المجموعة") : tr("انتخاب بدون ساعت","Select without time","اختيار بلا موعد")}
                </button>
                <span className="muted small">{timesSummary(g)} {picked !== g.code && !scenario.settings.allowClassConflicts && classClash(g) && tr("— تداخل کلاس؛ گزینه ترم آخر را در تنظیمات فعال کنید.", "— Class conflict; enable final-semester mode in settings.", "— تعارض محاضرة؛ فعّل خيار الفصل الأخير في الإعدادات.")}</span>
              </div>
            </li>
          ))}
          {hidden > 0 && <li className="muted small">{fa(hidden)} {tr("گروه با جنسیت دیگر پنهان شد.", "groups hidden by the gender filter.", "مجموعات مخفية حسب فلتر الجنس.")}</li>}
        </ul>
      )}
    </li>
  );
});

function reportError(error: unknown) {
  switch (error instanceof Error && error.message) {
    case "image_only": return tr("متن قابل انتخاب پیدا نشد. از صفحه چاپ گلستان، ذخیره به‌صورت PDF را انتخاب کنید.", "No selectable text found. Use Save as PDF in Golestan’s print dialog.", "لم نجد نصاً قابلاً للتحديد. احفظ التقرير بصيغة PDF من نافذة الطباعة.");
    case "no_codes": return tr("کد درس و گروه خوانده نشد. گزارش کامل را دوباره به‌صورت PDF ذخیره کنید.", "Could not read the group codes. Save the full report as PDF again.", "تعذرت قراءة رموز المجموعات. احفظ التقرير الكامل بصيغة PDF مرة أخرى.");
    case "too_many_pages":
    case "too_large": return tr("حد فایل ۱۵ مگابایت و ۵۰ صفحه است.", "File limit: 15 MB and 50 pages.", "الحد الأقصى ١٥ ميغابايت و٥٠ صفحة.");
    default: return tr("فایل PDF باز نشد. یک نسخه سالم و بدون رمز انتخاب کنید.", "Could not open the PDF. Select an intact, unlocked copy.", "تعذر فتح الملف. اختر نسخة سليمة وغير محمية بكلمة مرور.");
  }
}


function ReportMatches({ codes, index, legacy }: { codes: string[]; index: TermIndex; legacy: boolean }) {
  const matched = codes.filter(code => index.byCode.has(code));
  const missing = codes.filter(code => !index.byCode.has(code));
  return <div className="report-matches">
    {legacy && <p className="small muted">{tr("این فیلتر از نسخهٔ قبلی است؛ برای شمارش کدهای ناموجود، گزارش را دوباره وارد کنید.", "Older filter; import the report again to count missing codes.", "هذا فلتر قديم؛ أعد إدخال التقرير لحساب الرموز الغائبة.")}</p>}
    <div className="match-counts">
      <span>✓ {fa(matched.length)} {tr("گروه منطبق","matched groups","مجموعة مطابقة")}</span>
      {!legacy && <span className={missing.length?"bad-text":"muted"}>× {fa(missing.length)} {tr("گروه نامنطبق","unmatched groups","مجموعة غير مطابقة")}</span>}
    </div>
    <details>
      <summary>{tr("گروه‌های تطبیق‌یافته", "Matched groups", "المجموعات المطابقة")} ({fa(matched.length)})</summary>
      <ul className="plain report-preview">{matched.map(code => {
        const group = index.byCode.get(code)!;
        return <li key={code}>{group.name} · <bdi>{fa(code)}</bdi> · {group.teacher}</li>;
      })}</ul>
    </details>
    {missing.length > 0 && <details>
      <summary>{tr("کدهای موجود در گزارش که در دادهٔ ترم نبودند", "Report codes absent from semester data", "رموز التقرير الغائبة عن بيانات الفصل")} ({fa(missing.length)})</summary>
      <ul className="plain report-preview">{missing.map(code => <li key={code}><bdi>{fa(code)}</bdi></li>)}</ul>
    </details>}
  </div>;
}
