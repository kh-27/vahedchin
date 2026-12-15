import { Virtual } from "./Virtual";
import { checkGeneral, type GeneralRules } from "../core/general";
import { GeneralNotice } from "./GeneralRules";
import { resolveCombination } from "../app/validateSchedule";
import { hasWeeklySchedule } from "../core/weekly";
import { useEffect, useState } from "react";
import { ScheduleLoader } from "./ScheduleLoader";
import { t, tr } from "../lib/i18n";
import { findConflicts } from "../core/conflict";
import { conflictText, explanationText } from "../lib/labels";
import type { Group } from "../core/types";
import type { TermIndex } from "../app/termIndex";
import type { PlanningMode, WorkerResult } from "../worker/generate.worker";
import { fa, faDate, faNumber } from "../lib/text";
import { criterionName, displayScore, scoreBand, scoreLabel } from "../lib/scorePresentation";
import { WeekGrid } from "./WeekGrid";
import { ExamList } from "./ExamList";

export type GenState = {status:"idle"} | {status:"running";startedAt:number} | {status:"done";result:WorkerResult} | {status:"error";message:string};
const PAGE=20;
export function Results({rules,gen,index,colorOf,onCancel,onRun,onApply,canRun,manualGroups,mode,selectedCodes}: {
  rules:GeneralRules;gen:GenState;index:TermIndex;colorOf:(course:string)=>number;onCancel:()=>void;onRun:()=>void;onApply:(codes:string[])=>void;canRun:boolean;manualGroups:Group[];mode:PlanningMode;selectedCodes:string[];
}) {
  const [shown,setShown]=useState(PAGE);
  const [open,setOpen]=useState<number|null>(null);
  useEffect(()=>{if(gen.status==="done"){setShown(gen.result.mode==="smart"?5:PAGE);setOpen(null);}},[gen]);
  if(gen.status==="idle") return <section className="card stack"><p>{tr("درس‌ها و ترجیحات را بررسی کنید و برنامه بسازید.","Review your courses and preferences, then generate a schedule.","راجع المقررات والتفضيلات وأنشئ جدولاً.")}</p><button className="primary" disabled={!canRun} onClick={onRun}>{mode==="smart"?tr("انتخاب واحد هوشمند","Smart course selection","اختيار المقررات الذكي"):t("چیدن خودکار")}</button></section>;
  if(gen.status==="running") return <section className="card stack" aria-busy="true"><ScheduleLoader>{mode==="smart"?tr("در حال انتخاب درس‌های مجاز، بیشینه‌سازی واحد و امتیازدهی…","Selecting eligible courses, maximizing credits and scoring…","جارٍ اختيار المقررات المسموحة وتعظيم الوحدات وتقييمها…"):tr("در حال ساختن ترکیب‌ها و محاسبهٔ تطابق…","Generating and scoring schedules…","جارٍ إنشاء الجداول وتقييم التطابق…")}</ScheduleLoader><button onClick={onCancel}>{t("لغو")}</button></section>;
  if(gen.status==="error") return <section className="card stack"><p className="bad-text">{tr("خطا در چیدن برنامه:","Schedule generation error:","خطأ في إنشاء الجدول:")} {gen.message}</p><button className="primary" onClick={onRun}>{t("دوباره")}</button></section>;
  const r=gen.result, smart=r.mode==="smart";
  const name=(course:string)=>fa(index.courses.get(course)?.name??course)+" ("+fa(course)+")";
  const activeKey=[...selectedCodes].sort().join("|");
  const compact=r.results.reduce((best,res,i,all)=>res.metrics.idleHours<all[best]!.metrics.idleHours?i:best,0);
  const balanced=r.results.reduce((best,res,i,all)=>res.metrics.imbalance<all[best]!.metrics.imbalance?i:best,0);
  return <section className="stack result-list">
    <div className="card stack result-summary">
      <div className="row between wrap gap"><h2>{smart?tr("پیشنهادهای انتخاب واحد هوشمند","Smart course suggestions","اقتراحات المقررات الذكية"):tr("ترکیب‌های درس‌های انتخابی شما","Your course combinations","تركيبات مقرراتك المختارة")}</h2><button className="secondary" onClick={onRun}>{smart?tr("پیشنهاد دوباره","Find suggestions again","إعادة الاقتراح"):t("چیدن دوباره")}</button></div>
      <p>{r.total===0?t("هیچ ترکیب معتبری پیدا نشد."):fa(r.total.toLocaleString("en-US"))+" "+tr("ترکیب معتبر","valid combinations","جدول صالح")+(r.truncated?"؛ "+tr("نمایش برترین‌ها","top results shown","عرض أفضل النتائج")+": "+fa(r.results.length):"") + "."}</p>
      {smart&&<p className="small muted">{tr("فقط گروه‌های دارای زمان هفتگی پیشنهاد می‌شوند. اعمال پیشنهاد جایگزین انتخاب‌های فعلی می‌شود.", "Only groups with weekly times are suggested. Applying replaces current choices.", "تُقترح فقط المجموعات ذات المواعيد الأسبوعية. التطبيق يستبدل الاختيارات الحالية.")}</p>}
      {smart&&r.total>0&&<p>{r.complete?tr("بیشترین واحد معتبر:","Maximum valid credits:","أقصى وحدات صالحة:"):tr("بیشترین واحد پیدا‌شده:","Highest credit load found:","أعلى عدد وحدات تم إيجاده:")} <strong>{faNumber(r.bestUnits)}</strong></p>}
      {!r.complete&&<p className="warn-text">{tr("جست‌وجو کامل نشد. نتایج معتبرند، اما بهینه‌بودن نهایی تضمین نشده است.","Search was incomplete. Suggestions are valid, but optimality is not established.","لم يكتمل البحث. الاقتراحات صالحة، لكن لم يثبت أنها الأفضل نهائياً.")}</p>}
      {r.explanation&&<p className="warn-text">{explanationText(r.explanation,name)}</p>}
      <details className="small muted"><summary>{tr("درباره امتیاز","About scores","حول التقييم")}</summary>{tr("امتیاز ۱ تا ۱۰؛ بیشتر یعنی تطابق بهتر. زمان محاسبه:","Scores 1–10; higher means a better match. Calculation time:","الدرجة من ١ إلى ١٠؛ الأعلى أفضل تطابقاً. وقت الحساب:")} {fa(Math.round(r.ms))} {tr("میلی‌ثانیه.","ms.","مللي ثانية.")}</details>
    </div>
    <ol className="plain stack combinations">{r.results.slice(0,shown).map((res,i)=>{
      const groups=resolveCombination(res.codes,index);
      if (!groups?.length) return <li key={i} className="bad-text">{tr("هیچ گروه قابل اعمالی وجود ندارد.", "No applicable groups.", "لا توجد مجموعات قابلة للتطبيق.")}</li>;
      const missing=groups.filter(g=>!hasWeeklySchedule(g));
      const conflicts=findConflicts([...groups,...manualGroups]).conflicts;
      const isActive=[...res.codes].sort().join("|")===activeKey;
      const firstExam=groups.flatMap(g=>g.exams).sort((a,b)=>a.date.localeCompare(b.date))[0];
      const band=scoreBand(res.score);
      const previewColor = smart ? (course:string)=>Math.max(0,groups.findIndex(g=>g.course===course)) : colorOf;
      return <li key={res.codes.join("|")} className={"card stack combination-card"+(isActive?" is-applied":"")} data-score={res.score} data-codes={res.codes.join("|")}>
        <div className="combination-head">
          <div className="combination-badges"><span className="combination-number">{tr("ترکیب","Combination","الجدول")} {fa(i+1)}</span><div title={scoreLabel(res.score)} className={"combination-score score-"+band}><span>{tr("امتیاز تطابق","Match score","درجة التطابق")}</span><strong>{faNumber(displayScore(res.score))} <small>{tr("از ۱۰","/ 10","من ١٠")}</small></strong></div><span className="combination-units">{faNumber(res.units)} {tr("واحد","credits","وحدات")}</span></div>
          <button className="primary apply-combination" onClick={()=>onApply(res.codes)}>{smart?tr("اعمال این برنامه","Apply this schedule","تطبيق هذا الجدول"):t("انتخاب این برنامه")}</button>
        </div>
        <GeneralNotice rules={rules} review={checkGeneral(groups.map(g=>g.course),rules,index.general,smart)} />
        {missing.length>0&&<p className="warn-text small">{tr("بدون زمان هفتگی", "No weekly time", "بلا موعد أسبوعي")} · {missing.map(g=>fa(g.name)).join("، ")} · {faNumber(res.units-missing.reduce((sum,g)=>sum+g.units,0))} {tr("واحد در جدول", "scheduled credits", "وحدات مجدولة")}</p>}
        {isActive&&!missing.length&&!conflicts.length&&<p className="small applied-label" role="status">{tr("این ترکیب در جدول فعال است.","This combination is active in your timetable.","هذا الجدول مطبق حالياً.")}</p>}
        {smart&&<div className="suggestion-tags">{i===0&&<span>{tr("بیشترین واحد · بهترین تطابق","Most credits · best match","أكثر وحدات · أفضل تطابق")}</span>}{i===compact&&<span>{tr("فشرده‌ترین پیشنهاد","Most compact suggestion","الاقتراح الأكثر تقارباً")}</span>}{i===balanced&&<span>{tr("متعادل‌ترین پیشنهاد","Most balanced suggestion","الاقتراح الأكثر توازناً")}</span>}</div>}
        <div className="combination-metrics"><span>{fa(res.metrics.days)} {tr("روز حضور","campus days","أيام حضور")}</span><span>{tr("ساعت خالی:","Idle hours:","ساعات الفراغ:")} {faNumber(Math.round(res.metrics.idleHours*10)/10)}</span><span className={conflicts.length?"bad-text":""}>{tr("تداخل:","Conflicts:","التعارضات:")} {fa(conflicts.length)}</span><span>{tr("امتحان:","Exams:","الامتحانات:")} {fa(groups.reduce((sum,g)=>sum+g.exams.length,0))}{firstExam?" · "+faDate(firstExam.date):""}</span></div>
        <details className="course-breakdown"><summary>{tr("درس‌ها و گروه‌ها","Courses and groups","المقررات والمجموعات")} · {fa(groups.length)}</summary><ul className="plain combination-courses">{groups.map(g=><li key={g.code}><strong><Virtual group={g}/>{fa(g.name)}</strong><span>{tr("گروه","Group","المجموعة")} {fa(g.group)} · {fa(g.teacher||tr("استاد اعلام نشده","Instructor TBA","الأستاذ غير معلن"))}</span></li>)}</ul></details>
        <details className="score-details"><summary>{tr("جزئیات امتیاز","Score details","تفاصيل التقييم")}</summary><p className="small muted">{tr("۱ امتیاز پایه + ۹ × میانگین وزنی تطابق معیارها. هر معیار از ۱ تا ۱۰ است؛ معیار با وزن صفر اثری ندارد.","1 baseline point + 9 × weighted mean of normalized criteria. Criteria are rated 1–10; zero weight means no effect.","نقطة أساسية + ٩ × المتوسط الموزون للتطابق. كل معيار من ١ إلى ١٠؛ الوزن صفر لا يؤثر.")}</p><table><thead><tr><th>{tr("معیار","Criterion","المعيار")}</th><th>{tr("وزن","Weight","الوزن")}</th><th>{tr("تطابق /۱۰","Match /10","التطابق /١٠")}</th><th>{tr("سهم نهایی","Contribution","المساهمة")}</th></tr></thead><tbody>{res.criteria.map(c=><tr key={c.key}><th>{criterionName(c.key)}</th><td>{faNumber(c.weight)}</td><td>{faNumber(displayScore(c.quality))}</td><td>{faNumber(Math.round(c.contribution*100)/100)}</td></tr>)}</tbody></table></details>
        <button className="link combination-preview" aria-expanded={open===i} onClick={()=>setOpen(open===i?null:i)}>{tr("پیش‌نمایش جدول و امتحان‌ها","Preview timetable and exams","معاينة الجدول والامتحانات")}</button>
        {open===i&&<div className="combination-preview-content"><WeekGrid groups={[...groups,...manualGroups]} colorOf={previewColor}/><h3>{t("برنامه امتحانات")}</h3><ExamList groups={groups} colorOf={previewColor} minGapDays={null}/>{conflicts.map((c,n)=><p className="bad-text small" key={n}>{conflictText(c)}</p>)}</div>}
      </li>;
    })}</ol>
    {r.results.length>shown&&<button className="secondary wide" onClick={()=>setShown(shown+PAGE)}>{t("ترکیب‌های بیشتر")}</button>}
  </section>;
}
