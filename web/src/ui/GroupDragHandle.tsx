import { useEffect, useRef, type PointerEvent } from "react";
import { tr } from "../lib/i18n";

export interface DragPosition { code: string; x: number; y: number; over: boolean; }

/** A dedicated handle keeps normal touch scrolling available on the rest of the card. */
export function GroupDragHandle({ code, disabled, onMove, onDrop }: {
  code: string;
  disabled: boolean;
  onMove: (position: DragPosition | null) => void;
  onDrop: (code: string) => void;
}) {
  const gesture = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const callbacks = useRef({ onMove, onDrop });
  callbacks.current = { onMove, onDrop };
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") { gesture.current = null; callbacks.current.onMove(null); }
    };
    window.addEventListener("keydown", cancel);
    return () => { window.removeEventListener("keydown", cancel); callbacks.current.onMove(null); };
  }, []);
  const overTarget = (event: PointerEvent) => !!document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-schedule-drop]");
  return <button type="button" className="drag-handle" disabled={disabled}
    aria-label={tr("کشیدن گروه به جدول", "Drag group to timetable", "اسحب المجموعة إلى الجدول")}
    title={tr("بکش و روی جدول رها کن؛ یا از دکمهٔ گذاشتن در جدول استفاده کن.", "Drag onto the timetable, or use Add to timetable.", "اسحب إلى الجدول أو استخدم زر الإضافة.")}
    onPointerDown={event => {
      if (event.button !== 0 || disabled) return;
      gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      const current = gesture.current;
      if (!current || current.id !== event.pointerId) return;
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < 6 && !current.moved) return;
      current.moved = true;
      onMove({ code, x: event.clientX, y: event.clientY, over: overTarget(event) });
    }}
    onPointerUp={event => {
      const current = gesture.current;
      gesture.current = null;
      if (current?.moved && overTarget(event)) onDrop(code);
      onMove(null);
    }}
    onPointerCancel={() => { gesture.current = null; onMove(null); }}
    onLostPointerCapture={() => { gesture.current = null; onMove(null); }}
  ><span aria-hidden="true">⠿</span><span>{tr("بکش", "Drag", "اسحب")}</span></button>;
}
