import type {Group,Session} from "../core/types";
import {virtual} from "./virtual";
import {fa} from "./text";
import {tr} from "./i18n";

export function sessionLocation(g:Group,s:Session){
  const missing=tr("ثبت نشده","Not listed","غير مسجل");
  if(virtual(g,s)) return {place:tr("کلاس مجازی","Online class","محاضرة افتراضية"),room:""};
  const raw=s.place.trim();
  const match=raw.match(/(?:^|\s)(?:کلاس|اتاق)(?:\s*شماره)?\s*[:：-]?\s*([0-9۰-۹٠-٩]+)\s*$/u);
  return {place:fa((match?raw.slice(0,match.index):raw).trim())||missing,
    room:tr("شماره کلاس","Room","رقم القاعة")+" "+(match?fa(match[1]!):missing)};
}
