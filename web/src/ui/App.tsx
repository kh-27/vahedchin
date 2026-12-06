import { SettingsPanel } from "./SettingsPanel";
import { Landing } from "./Landing";
import { useSectionMotion } from "./motion";
import { ScheduleLoader } from "./ScheduleLoader";
import { setLanguage, t, tr, type Language } from "../lib/i18n";
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { active, generateInput, initialState, manualEventGroup, pickProblems, reducer, type Action, type AppState } from "../app/scenario";
import { runGenerate, type Running } from "../app/runGenerate";
import type { TermIndex } from "../app/termIndex";
import { useTerm } from "../app/useTerm";
import { useInstallPrompt, useOnline } from "../app/usePwa";
import { Backup } from "./Backup";
import { Directory118 } from "./Directory118";
import { loadState, persist, saveState } from "../storage/db";
import { fa, faReportTime } from "../lib/text";
import { Browse } from "./Browse";
import { Plan } from "./Plan";
import { Results, type GenState } from "./Results";
import { Settings } from "./Settings";

export function App() {
  const [language, changeLanguage] = useState<Language>(() => {
    try { const saved = localStorage.getItem("language"); return saved === "en" || saved === "ar" ? saved : "fa"; } catch { return "fa"; }
  });
  setLanguage(language);
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "en" ? "ltr" : "rtl";
    try { localStorage.setItem("language", language); } catch { /* private browsing */ }
  }, [language]);
  const [theme, setTheme] = useState(() => {
    const saved = remembered<string>("theme", "");
    return saved === "light" || saved === "dark" ? saved : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    remember("theme", theme);
  }, [theme]);
  const [entered, setEntered] = useState(() => remembered("entered", false));
  const [firstLoad] = useState(() => !remembered("intro-seen", false));
  const term = useTerm();
  useEffect(() => {
    if (term.status === "ready") remember("intro-seen", true);
  }, [term.status]);
  const controls = <div className="row gap appearance">
    <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
      {theme === "dark" ? tr("☀ حالت روشن", "☀ Light mode", "☀ الوضع الفاتح") : tr("☾ حالت تاریک", "☾ Dark mode", "☾ الوضع الداكن")}
    </button>
    <select aria-label="Language / اللغة / زبان" value={language} onChange={(e) => changeLanguage(e.target.value as Language)}>
      <option value="fa">فارسی</option><option value="en">English</option><option value="ar">العربية</option>
    </select>
  </div>;
  if (firstLoad && term.status === "loading") return (
    <main className="intro splash">
      <span className="seal" aria-hidden="true">و</span>
      <h1>{t("واحدچین")}</h1>
      <ScheduleLoader>{t("در حال دریافت داده ارائه دروس…")}</ScheduleLoader>
    </main>
  );
  if (term.status === "loading") return <Shell><ScheduleLoader>{t("در حال دریافت داده ارائه دروس…")}</ScheduleLoader></Shell>;
  if (term.status === "error") return <Shell>{tr("داده دریافت نشد:", "Could not load data:", "تعذر تحميل البيانات:")} {term.message}</Shell>;
  if (!entered) return <Landing key={language} controls={controls} onEnter={() => { remember("entered", true); setEntered(true); }} />;
  return <Ready index={term.index} controls={<>{controls}<button className="link home-link" onClick={() => { remember("entered", false); setEntered(false); }}>{tr("معرفی واحدچین", "About Vahedchin", "عن واحدچین")}</button></>} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="app">
      <header className="top">
        <h1>{t("واحدچین")}</h1>
      </header>
      <div className="card">{children}</div>
    </main>
  );
}

/** Per-viewer convenience: remember where the user was browsing. */
function remembered<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}
function remember(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: ignore */
  }
}

function Ready({ index, controls }: { index: TermIndex; controls: React.ReactNode }) {
  const viewRef = useRef<HTMLDivElement>(null);
  const data = index.data;
  const [state, rawDispatch] = useReducer(reducer, data.term, initialState);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  useSectionMotion(viewRef, loaded ? "dashboard" : "loading");
  const [place, setPlace] = useState(() => remembered<{ faculty: string; department: number | null }>("place", { faculty: "", department: null }));
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [gen, setGen] = useState<GenState>({ status: "idle" });
  const running = useRef<Running | null>(null);
  const currentScenario = useRef<ReturnType<typeof active> | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [applied, setApplied] = useState(false);
  const [scheduleRevision, setScheduleRevision] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [mobileBoard, setMobileBoard] = useState(false);
  const dispatch = useCallback((action: Action) => {
    const job = running.current;
    running.current = null;
    job?.cancel();
    setGen({ status: "idle" });
    setApplied(false);
    setResultOpen(false);
    rawDispatch(action);
  }, []);

  useEffect(() => () => { const job = running.current; running.current = null; job?.cancel(); }, []);

  // FR-44: restore, then save every change.
  useEffect(() => {
    loadState()
      .then((s) => s && dispatch({ type: "replace", state: s }))
      .catch((e: unknown) => setStorageError(String(e)))
      .finally(() => setLoaded(true));
    void persist();
  }, []);
  // Queue the IndexedDB write before painting the updated plan, including on a rapid reload.
  useLayoutEffect(() => {
    if (loaded) saveState(state).catch((e: unknown) => setStorageError(String(e)));
  }, [state, loaded]);


  useEffect(() => remember("place", place), [place]);

  const install = useInstallPrompt();
  const online = useOnline();
  const scenario = active(state);
  currentScenario.current = scenario;
  const colorOf = useCallback(
    (course: string) => {
      const i = scenario.courses.findIndex((c) => c.course === course);
      return i < 0 ? 9 : i;
    },
    [scenario.courses],
  );
  const problems = useMemo(() => pickProblems(scenario, index.byCode), [scenario, index]);
  useEffect(() => {
    if (gen.status === "error" || (gen.status === "done" && gen.result.results.length === 0)) {
      document.querySelector(".workspace-results")?.scrollIntoView({ block: "nearest" });
    }
  }, [gen]);

  if (!loaded) return <Shell><ScheduleLoader>{tr("در حال بازیابی برنامه…", "Restoring your schedule…", "جارٍ استعادة جدولك…")}</ScheduleLoader></Shell>;

  const run = () => {
    if (running.current) return;
    const source = scenario;
    setResultOpen(true);
    setApplied(false);
    setGen({ status: "running", startedAt: Date.now() });
    let job: Running;
    try {
      job = runGenerate(generateInput(scenario, data.groups));
    } catch (error) {
      const message = error instanceof Error && error.message.startsWith("invalid unit limits")
        ? tr("کف و سقف واحد در تنظیمات معتبر نیست؛ کف باید نامنفی و کمتر یا مساوی سقف باشد.", "Check credit limits in Settings: the minimum must be non-negative and no greater than the maximum.", "تحقق من حدود الوحدات في الإعدادات؛ يجب ألا يكون الحد الأدنى سالباً أو أكبر من الحد الأقصى.")
        : error instanceof Error ? error.message : String(error);
      setGen({ status: "error", message });
      return;
    }
    running.current = job;
    job.result
      .then((result) => {
        if (running.current !== job) return;
        setGen({ status: "done", result });
        if (currentScenario.current !== source) {
          setGen({ status: "error", message: tr("برنامه هنگام محاسبه تغییر کرد؛ دوباره چیدن را اجرا کنید.", "The plan changed during calculation. Generate again.", "تغير الجدول أثناء الحساب. أعد المحاولة.") });
          return;
        }
        const best = result.results[0];
        if (best) {
          rawDispatch({ type: "applyCombination", groups: best.codes.map(code => index.byCode.get(code)).filter((group): group is NonNullable<typeof group> => !!group) });
          setApplied(true);
          setScheduleRevision(value => value + 1);
        }
      })
      .catch((e: unknown) => {
        if (running.current !== job) return;
        const msg = e instanceof Error ? e.message : String(e);
        setGen(msg === "cancelled" ? { status: "idle" } : { status: "error", message: msg });
      })
      .finally(() => {
        if (running.current === job) running.current = null;
      });
  };

  return (
    <main className="app">
      <header className="top">
        <div className="topbar">
          <div className="brand"><span className="brand-mark" aria-hidden="true">و</span><div><h1>{t("واحدچین")}</h1><span>{tr("دانشگاه سمنان", "Semnan University", "جامعة سمنان")}</span></div></div>
          <div className="row wrap gap">{controls}<button onClick={() => setSettingsOpen(true)} aria-label={tr("تنظیمات", "Settings", "الإعدادات")}>⚙ {t("تنظیمات")}</button><ScenarioBar state={state} dispatch={dispatch} term={data.term} /></div>
        </div>
        <div className="hero dashboard-intro">
          <div><span className="eyebrow">{tr("هفته را از نو بچین", "Make room for your week", "رتّب أسبوعك من جديد")}</span><h2>{tr("میز انتخاب واحد", "Semester planner", "تخطيط الفصل الدراسي")}</h2>
            <p>{tr("برنامهٔ فعال", "Current schedule", "الجدول الحالي")} · {scenario.name}</p></div>
          <div className="term-panel"><span>{t("نیمسال جاری")}</span><strong>{fa(data.termTitle)}</strong><small>{t("داده گلستان:")} {faReportTime(data.reportDate, data.reportTime)}</small></div>
        </div>
      </header>

      {!online && (
        <p className="card small" role="status">
          {tr("آفلاین هستید؛ از داده ذخیره‌شده استفاده می‌شود.", "You are offline; using saved data.", "أنت غير متصل؛ تُستخدم البيانات المحفوظة.")} ({faReportTime(data.reportDate, data.reportTime)})
        </p>
      )}
      {storageError && <p className="card warn-text small">{tr("ذخیره در مرورگر کار نکرد؛ برنامه‌ها با بستن صفحه از بین می‌روند.", "Browser storage failed; schedules will be lost when the page closes.", "فشل التخزين في المتصفح؛ ستُفقد الجداول عند إغلاق الصفحة.")} ({storageError})</p>}
      {scenario.term !== data.term && (
        <p className="card warn-text small">{tr(`این برنامه برای ترم ${fa(scenario.term)} ساخته شده ولی داده فعلی ترم ${fa(data.term)} است.`, `This schedule is for semester ${fa(scenario.term)}, but current data is for ${fa(data.term)}.`, `هذا الجدول للفصل ${fa(scenario.term)}، لكن البيانات الحالية للفصل ${fa(data.term)}.`)}</p>
      )}
      {problems.length > 0 && (
        <div className="card warn-text small stack" role="alert">
          <p>
            {tr(`داده جدید منتشر شده و ${fa(problems.length)} گروه انتخاب‌شده شما حذف شده یا تغییر کرده است:`, `New data has been published; ${fa(problems.length)} selected groups have changed or been removed:`, `نُشرت بيانات جديدة؛ تغيرت أو أزيلت ${fa(problems.length)} من مجموعاتك المختارة:`)}
          </p>
          <ul className="plain">
            {problems.map((p) => (
              <li key={p.code}>
                {index.courses.get(p.course)?.name ?? p.course} ({tr("گروه", "Group", "المجموعة")} {fa(p.code.split("_")[1] ?? "")}):{" "}
                {p.kind === "missing" ? t("دیگر ارائه نمی‌شود") : t("ساعت، امتحان یا استاد عوض شده")}
              </li>
            ))}
          </ul>
          <button
            className="secondary small-btn"
            onClick={() =>
              dispatch({
                type: "acceptChanges",
                groups: problems.map((p) => index.byCode.get(p.code)).filter((g) => g !== undefined),
              })
            }
          >
            {t("دیدم")}
          </button>
        </div>
      )}

      <div className="workspace-view" ref={viewRef}>
        <div className="workspace-actions"><button onClick={() => {
          if (!window.confirm(tr("انتخاب واحد و جدول این برنامه پاک شود؟", "Clear the selected courses and timetable?", "هل تريد مسح المقررات والجدول؟"))) return;
          const job = running.current; running.current = null; job?.cancel(); setGen({ status: "idle" }); setResultOpen(false);
          dispatch({ type: "resetSelection" });
          setMobileBoard(false);
        }}>{tr("شروع مجدد انتخاب واحد", "Restart course selection", "بدء اختيار المقررات من جديد")}</button></div>
        <Browse index={index} scenario={scenario} dispatch={dispatch} faculty={place.faculty}
          department={place.department} onGenerate={run} generating={gen.status === "running"} scheduleRevision={scheduleRevision} generationApplied={applied}
          mobileBoard={mobileBoard} onMobileBoardChange={setMobileBoard}
          onPlace={(faculty, department) => setPlace({ faculty, department })} />
        {resultOpen && <section className="workspace-results" aria-live="polite">
          {gen.status === "done" && gen.result.results.length > 0 && applied && <p role="status">{tr("برنامه در جدول اعمال شد.", "Schedule applied to timetable.", "تم تطبيق الجدول.")}</p>}
          <Results gen={gen} manualGroups={scenario.manualEvents.map(manualEventGroup)} index={index} colorOf={colorOf}
            canRun={scenario.courses.length > 0} onRun={run} onCancel={() => { const job = running.current; running.current = null; job?.cancel(); setGen({ status: "idle" }); }}
            onApply={groups => { rawDispatch({ type: "applyCombination", groups }); setApplied(true); setScheduleRevision(value => value + 1); }} />
          <button disabled={gen.status === "running"} onClick={() => setResultOpen(false)}>{tr("بستن نتایج", "Close results", "إغلاق النتائج")}</button>
        </section>}
        <details className="workspace-more" onToggle={e => setDetailsOpen(e.currentTarget.open)}><summary>{tr("جزئیات برنامه و خروجی", "Schedule details and export", "تفاصيل الجدول والتصدير")}</summary>{detailsOpen && <Plan index={index} scenario={scenario} dispatch={dispatch} colorOf={colorOf} onBrowse={() => {
          setMobileBoard(false);
          requestAnimationFrame(() => document.querySelector(".course-library")?.scrollIntoView());
        }} />}</details>
      </div>
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)}>
          <Settings key={scenario.id} settings={scenario.settings} dispatch={dispatch} teachers={[...new Set(data.groups.map(g => g.teacher).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa"))} />
          <Backup state={state} dispatch={dispatch} />
      </SettingsPanel>}

      {install && (
        <div className="card row between wrap gap">
          <span className="small">{t("واحدچین را مثل یک اپ روی گوشی نصب کنید؛ بعد از آن بدون اینترنت هم باز می‌شود.")}</span>
          <button className="primary small-btn" onClick={() => void install()}>
            {t("نصب")}
          </button>
        </div>
      )}
      <details className="directory-access" onToggle={e => setDirectoryOpen(e.currentTarget.open)}>
        <summary>{tr("دفتر تلفن ۱۱۸ دانشگاه", "University directory 118", "دليل الجامعة ١١٨")}</summary>
        {directoryOpen && <Directory118 />}
      </details>
      <footer className="small muted foot">
        {t("برنامه‌های شما فقط در همین مرورگر ذخیره می‌شود و به هیچ سروری فرستاده نمی‌شود. منبع داده: گزارش ۱۱۰ گلستان دانشگاه سمنان.")}
      </footer>
    </main>
  );
}

function ScenarioBar({ state, dispatch, term }: { state: AppState; dispatch: (a: Parameters<typeof reducer>[1]) => void; term: string }) {
  const s = active(state);
  return (
    <div className="row gap scenario-bar">
      <select aria-label={t("برنامه")} value={s.id} onChange={(e) => dispatch({ type: "switchScenario", id: e.target.value })}>
        {state.scenarios.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
      <button className="link small" onClick={() => dispatch({ type: "newScenario", term, name: `${t("برنامه")} ${fa(state.scenarios.length + 1)}` })}>
        {t("جدید")}
      </button>
      <button className="link small" onClick={() => dispatch({ type: "duplicateScenario", name: `${s.name} (${t("کپی")})` })}>
        {t("کپی")}
      </button>
      <button
        className="link small"
        onClick={() => {
          const name = window.prompt(t("نام برنامه"), s.name)?.trim();
          if (name) dispatch({ type: "renameScenario", name });
        }}
      >
        {t("نام")}
      </button>
      {state.scenarios.length > 1 && (
        <button
          className="link small bad-text"
          onClick={() => {
            if (window.confirm(tr(`«${s.name}» حذف شود؟`, `Delete “${s.name}”?`, `هل تريد حذف «${s.name}»؟`))) dispatch({ type: "deleteScenario" });
          }}
        >
          {t("حذف")}
        </button>
      )}
    </div>
  );
}
