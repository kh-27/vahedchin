import { useEffect, useRef, type ReactNode } from "react";
import { tr } from "../lib/i18n";
import { useSectionMotion } from "./motion";

export function SettingsPanel({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useSectionMotion(dialog, "settings");
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement as HTMLElement | null;
    element.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  return <dialog ref={dialog} className="settings-drawer" onCancel={onClose} onClick={event => {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
  }} aria-labelledby="settings-heading">
    <div className="row between"><div><h2 id="settings-heading">{tr("تنظیمات و ترجیحات", "Settings and preferences", "الإعدادات والتفضيلات")}</h2><p className="small muted">{tr("تغییرات به‌صورت خودکار ذخیره می‌شوند.", "Changes are saved automatically.", "تُحفظ التغييرات تلقائياً.")}</p></div><button autoFocus onClick={onClose} aria-label={tr("بستن", "Close", "إغلاق")}>×</button></div>
    {children}
  </dialog>;
}
