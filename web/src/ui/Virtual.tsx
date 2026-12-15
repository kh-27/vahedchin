import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import type { Group, Session } from "../core/types";
import { monitorPath, virtual } from "../lib/virtual";
import { tr } from "../lib/i18n";

export function Virtual({group,session}:{group?:Group|undefined;session?:Session}) {
  const [tip,setTip]=useState<DOMRect|null>(null);
  useEffect(()=>{
    if(!tip) return;
    const id=setTimeout(()=>setTip(null),1800);
    return ()=>clearTimeout(id);
  },[tip]);
  if(!group || !virtual(group,session)) return null;
  const label=tr("کلاس مجازی","Online class","محاضرة افتراضية");
  return <span className="virtual" role="img" aria-label={label} title={label}
    onClick={e=>{ setTip(e.currentTarget.getBoundingClientRect()); }}>
    <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round"><path d={monitorPath}/></svg>
    {tip && createPortal(<span className="virtual-tip" role="tooltip" style={{left:Math.min(innerWidth-75,Math.max(75,tip.left+8)),top:Math.max(5,tip.top-38)}}>{label}</span>,document.body)}
  </span>;
}
