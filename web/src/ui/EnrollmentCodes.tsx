import {useState} from "react";
import type {Group} from "../core/types";
import {tr} from "../lib/i18n";

export const formatEnrollmentCode=(code:string)=>code.slice(0,-2)+" "+code.slice(-2);

export function EnrollmentCodes({groups}:{groups:Group[]}){
  const [open,setOpen]=useState(false);
  const [notice,setNotice]=useState("");
  const codes=[...new Set(groups.map(group=>group.course))];
  async function copy(value:string){
    try{
      await navigator.clipboard.writeText(value);
      setNotice(tr("کدها با موفقیت کپی شدند.","Codes copied successfully.","تم نسخ الرموز بنجاح."));
    }catch{
      setOpen(true);
      setNotice(tr("کپی انجام نشد؛ متن کدها را انتخاب و کپی کنید.","Select the codes to copy them manually.","حدد الرموز لنسخها يدوياً."));
    }
  }
  return <section className="card enrollment-codes">
    <h3>{tr("کدهای انتخاب واحد","Enrollment codes","رموز التسجيل")}</h3>
    <p className="small muted">{tr("کد درس‌های انتخاب‌شده برای ثبت دستی در سامانه دانشگاه","Selected course codes for manual university registration","رموز المقررات المختارة للتسجيل اليدوي")}</p>
    <div className="row wrap gap">
      <button disabled={!codes.length} onClick={()=>void copy(codes.map(formatEnrollmentCode).join("\n"))}>{tr("کپی همه کدها","Copy all codes","نسخ جميع الرموز")}</button>
      <button className="secondary" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?tr("بستن","Close","إغلاق"):tr("نمایش کدها","Show codes","عرض الرموز")}</button>
    </div>
    {open && <ul className="plain enrollment-code-list">{codes.map(code=><li key={code}><code dir="ltr">{formatEnrollmentCode(code)}</code><button className="link" aria-label={tr("کپی کد "+code,"Copy code "+code,"نسخ الرمز "+code)} onClick={()=>void copy(formatEnrollmentCode(code))}>{tr("کپی","Copy","نسخ")}</button></li>)}</ul>}
    <p role="status" className="small">{notice}</p>
  </section>;
}
