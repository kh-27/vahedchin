import { useEffect, useRef } from "react";
import { checkGeneral, degrees, subjects, type GeneralRules } from "../core/general";
import { tr } from "../lib/i18n";
import { fa } from "../lib/text";

type Review=ReturnType<typeof checkGeneral>;

export function Equivalence({buckets}:{buckets:Set<number>}) {
  return <>
    <p>{tr("طبق جدول مرجع، از درس‌های هم‌ارز فقط یک درس در فارغ‌التحصیلی محاسبه می‌شود و برای درس دیگر شهریهٔ دورهٔ شبانه دریافت خواهد شد.",
      "Under the supplied table, only one equivalent course counts toward graduation. The other incurs evening-program tuition.",
      "وفق الجدول المرجعي يُحتسب مقرر واحد فقط للتخرج وتُفرض رسوم الدراسة المسائية على المقرر الآخر.")}</p>
    {[...buckets].map(bucket=><p key={bucket}><b>{tr("گروه","Group","المجموعة")} {fa(bucket)} · </b>
      {subjects.filter(s=>s.bucket===bucket).map(s=>s.title).join(" / ")}</p>)}
  </>;
}

export function RuleDialog({review,close}:{review:Review;close:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    dialog.querySelector("h2")?.focus();
    return ()=>dialog.close();
  },[]);
  return <dialog className="rule-dialog card stack" ref={ref} onCancel={close} aria-labelledby="rule-reason">
    <h2 tabIndex={-1} id="rule-reason">{review.repeated.length ? tr("درس گذرانده‌شده در پیشنهاد است","Already passed","مقرر مجتاز") + " · " + review.repeated.join(" / ") : review.overLimit ? tr("حداکثر دو درس انتخابی معارف در پیشنهاد هوشمند مجاز است.","Only two Islamic studies electives are allowed in smart selection.","الحد الأقصى مقرران اختياريان في الاختيار الذكي.") :
      tr("از این گروه فقط یک درس مجاز است. یک درس هم‌گروه را قبلاً انتخاب کرده‌اید یا گذرانده‌اید.","You already selected or passed a course in this family. Only one is allowed.","سبق اختيار مقرر من المجموعة أو اجتيازه. يُسمح بمقرر واحد فقط.")}</h2>
    {!!review.duplicates.size && <Equivalence buckets={review.duplicates}/>}
    <button className="primary" onClick={close}>{tr("متوجه شدم","Got it","حسناً")}</button>
  </dialog>;
}

export function GeneralNotice({rules,review}:{rules:GeneralRules;review:Review}) {
  const target=rules.degree ? degrees[rules.degree] : null;
  if (!review.duplicates.size && !review.review.length && !(target && review.total>target)) return null;
  return <div role="alert" className="schedule-warning general-notice">
    {!!review.duplicates.size && <>
      <strong>{review.blocked ? tr("انتخاب‌های هم‌گروه را اصلاح کنید","Review conflicting selections","راجع الاختيارات المتكافئة") : tr("هشدار هم‌ارزی","Equivalent courses","مقررات متكافئة")}</strong>
      <Equivalence buckets={review.duplicates}/>
    </>}
    {!!review.review.length && <p>{tr("تطبیق نام یا کد نیازمند بررسی است","Check course name or code","تحقق من الاسم أو الرمز")} · {fa(review.review.join(" / "))}</p>}
    {target && review.total>target && <p>{tr("مجموع واحدهای عمومی ثبت‌شده و انتخابی از عدد مرجع مقطع بیشتر است.","Recorded and selected credits exceed your degree reference.","الوحدات المسجلة والمختارة تتجاوز العدد المرجعي للمرحلة.")} {fa(review.total)} / {fa(target)}</p>}
  </div>;
}

export function GeneralSettings({rules,change}:{rules:GeneralRules;change:(rules:GeneralRules)=>void}) {
  const passed=checkGeneral([],rules);
  const target=rules.degree ? degrees[rules.degree] : null;
  return <fieldset className="settings-card stack general-settings">
    <legend>{tr("قواعد دروس عمومی","General education rules","قواعد المقررات العامة")}</legend>
    <div className="general-switches">
      <label className="settings-toggle"><input type="checkbox" checked={rules.enforce} onChange={e=>change({...rules,enforce:e.target.checked})}/>
        {tr("اعمال قواعد گروه‌بندی دروس عمومی","One course per elective family","مقرر واحد لكل مجموعة اختيارية")}</label>
      <label className="settings-toggle"><input type="checkbox" checked={rules.smartLimit} onChange={e=>change({...rules,smartLimit:e.target.checked})}/>
        {tr("حداکثر دو درس انتخابی معارف در انتخاب هوشمند","Smart selection · up to two Islamic studies electives","مقرران اختياريان للمعارف الإسلامية كحد أقصى في الاختيار الذكي")}</label>
    </div>
    <p className="muted small">{tr("شش درس الزامی از هر دو محدودیت مستثنا هستند. سقف دو درس فقط برای پیشنهاد هوشمند است.","The six mandatory courses are exempt. The two-course cap applies only to smart suggestions.","المقررات الستة الإلزامية مستثناة. حد المقررين يخص الاقتراحات الذكية فقط.")}</p>
    <details>
      <summary>{tr("دروس گذرانده‌شده و مقطع","Passed courses and degree","المقررات المجتازة والمرحلة")} · {fa(rules.passed.length)}</summary>
      <p className="small muted">{tr("فقط درس‌هایی را علامت بزنید که قبلاً گذرانده‌اید. گزارش مجازها به‌تنهایی سابقهٔ قبولی را نشان نمی‌دهد.","Mark only courses you passed. An eligibility list alone does not establish completion.","حدّد ما اجتزته فقط. قائمة المقررات المتاحة لا تثبت الاجتياز.")}</p>
      <label className="field"><span>{tr("مقطع تحصیلی","Degree","المرحلة الدراسية")}</span>
        <select value={rules.degree ?? ""} onChange={e=>change({...rules,degree:(e.target.value||null) as GeneralRules["degree"]})}>
          <option value="">{tr("مشخص نشده","Unspecified","غير محدد")}</option>
          <option value="bachelor">{tr("کارشناسی پیوسته","Bachelor’s","بكالوريوس متصل")} · {fa(degrees.bachelor)}</option>
          <option value="completion">{tr("کارشناسی ناپیوسته","Bachelor’s completion","بكالوريوس تكميلي")} · {fa(degrees.completion)}</option>
          <option value="associate">{tr("کاردانی","Associate","دبلوم")} · {fa(degrees.associate)}</option>
        </select>
      </label>
      {target && <p className="small">{tr("واحد گذراندهٔ ثبت‌شده / مرجع مقطع","Recorded credits / degree reference","الوحدات المجتازة / المرجع")} · {fa(passed.total)} / {fa(target)}</p>}
      <div className="history-list">{[0,1,2,3,4,5].map(bucket=><div key={bucket}>
        <strong>{bucket ? tr("گروه","Family","المجموعة")+" "+fa(bucket) : tr("الزامی","Mandatory","إلزامي")}</strong>
        {subjects.filter(s=>s.bucket===bucket).map(s=><label key={s.id} className="check">
          <input type="checkbox" checked={rules.passed.includes(s.id)} onChange={e=>change({...rules,passed:e.target.checked?[...rules.passed,s.id]:rules.passed.filter(id=>id!==s.id)})}/>
          {s.title} · {fa(s.units)}</label>)}
      </div>)}</div>
      <GeneralNotice rules={rules} review={passed}/>
    </details>
  </fieldset>;
}
