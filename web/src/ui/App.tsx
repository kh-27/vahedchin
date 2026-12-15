import { GeneralNotice, RuleDialog } from "./GeneralRules";
import { resolveCombination, validateSchedule } from "../app/validateSchedule";
import { ActionMenu, Icon } from "./Controls";
import { SettingsPanel } from "./SettingsPanel";
import { Landing } from "./Landing";
import { useSectionMotion } from "./motion";
import { ScheduleLoader } from "./ScheduleLoader";
import { setLanguage, t, tr, type Language } from "../lib/i18n";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { active, generateInput, smartInput, initialState, manualEventGroup, pickProblems, reduceWithCatalog, actionIssue, type Action, type AppState } from "../app/scenario";
import type { PlanningMode } from "../worker/generate.worker";
import { runGenerate, type Running } from "../app/runGenerate";
import type { TermIndex } from "../app/termIndex";
import { useTerm } from "../app/useTerm";
import { useInstallPrompt, useOnline } from "../app/usePwa";
import { Backup } from "./Backup";
import { Directory118 } from "./Directory118";
import { loadState, persist, saveState } from "../storage/db";
import { fa, faReportTime } from "../lib/text";
import { Browse } from "./Browse";
import { Results, type GenState } from "./Results";
const Settings = lazy(async () => ({default:(await import("./Settings")).Settings}));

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
    <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? tr("☀ حالت روشن", "☀ Light mode", "☀ الوضع الفاتح") : tr("☾ حالت تاریک", "☾ Dark mode", "☾ الوضع الداكن")}>
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
    <select aria-label="Language / اللغة / زبان" value={language} onChange={(e) => changeLanguage(e.target.value as Language)}>
      <option value="fa">FA</option><option value="en">EN</option><option value="ar">AR</option>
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
  return <Ready index={term.index} controls={controls} about={<button className="link home-link" onClick={() => { remember("entered", false); setEntered(false); }}>{tr("معرفی واحدچین", "About Vahedchin", "عن واحدچین")}</button>} />;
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

function Ready({ index, controls, about }: { about: React.ReactNode; index: TermIndex; controls: React.ReactNode }) {
  const viewRef = useRef<HTMLDivElement>(null);
  const data = index.data;
  const [state, rawDispatch] = useReducer((state:AppState,action:Action)=>reduceWithCatalog(state,action,index.general), data.term, initialState);
  const [issue,setIssue]=useState<ReturnType<typeof actionIssue>>(null);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  useSectionMotion(viewRef, loaded ? "dashboard" : "loading");
  const [place, setPlace] = useState(() => remembered<{ faculty: string; department: number | null }>("place", { faculty: "", department: null }));
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [gen, setGen] = useState<GenState>({ status: "idle" });
  const [generationMode, setGenerationMode] = useState<PlanningMode>("arrange");
  const lastGeneratedMode = useRef<PlanningMode | null>(null);
  const pendingRescore = useRef<PlanningMode | null>(null);
  const recalculate = useRef<((mode:PlanningMode)=>void) | null>(null);
  const running = useRef<Running | null>(null);
  const currentScenario = useRef<ReturnType<typeof active> | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [applied, setApplied] = useState(false);
  const [scheduleRevision, setScheduleRevision] = useState(0);
  const [mobileBoard, setMobileBoard] = useState(false);
  const dispatch = useCallback((action: Action) => {
    const problem=currentScenario.current && actionIssue(currentScenario.current,action,index.general);
    if (problem) { setIssue(problem); return; }
    if (action.type === "prefs" && lastGeneratedMode.current) pendingRescore.current = lastGeneratedMode.current;
    else { pendingRescore.current = null; lastGeneratedMode.current = null; }
    const job = running.current;
    running.current = null;
    job?.cancel();
    setGen({ status: "idle" });
    setApplied(false);
    setResultOpen(false);
    rawDispatch(action);
  }, [index]);

  // Re-run the full search after the preference editor closes, not just the old shortlist.
  useEffect(() => {
    if (!loaded || settingsOpen || !pendingRescore.current) return;
    const timer = window.setTimeout(() => {
      const mode = pendingRescore.current;
      if (mode) { pendingRescore.current = null; recalculate.current?.(mode); }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [state, settingsOpen, loaded]);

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
  const schedule = useMemo(() => validateSchedule(scenario, index), [scenario, index]);
  useEffect(()=>{
    if (schedule.general.duplicates.size && !settingsOpen) {
      document.querySelector(".app > .general-notice")?.scrollIntoView({block:"nearest"});
    }
  },[schedule.general.duplicates.size,settingsOpen]);
  const problems = useMemo(() => pickProblems(scenario, index.byCode), [scenario, index]);
  useEffect(() => {
    if (gen.status === "error" || (gen.status === "done" && (gen.result.results.length === 0 || gen.result.mode === "smart"))) {
      document.querySelector(".workspace-results")?.scrollIntoView({ block: "nearest" });
    }
  }, [gen]);

  if (!loaded) return <Shell><ScheduleLoader>{tr("در حال بازیابی برنامه…", "Restoring your schedule…", "جارٍ استعادة جدولك…")}</ScheduleLoader></Shell>;

  const applyGroups = (codes: string[], replaceCourses = false) => {
    const groups = resolveCombination(codes,index);
    if (!groups?.length || scenario.term !== data.term || (!replaceCourses && scenario.courses.some(c => c.required && !groups.some(g => g.course === c.course)))) {
      setGen({status:"error", message:tr("گروه‌های پیشنهاد با درس‌های این ترم سازگار نیستند. برنامهٔ قبلی حفظ شد.", "Invalid suggestion for this semester. Your previous plan was kept.", "المجموعات غير صالحة لهذا الفصل. تم الاحتفاظ بالجدول السابق.")});
      return;
    }
    const action:Action={type:"applyCombination",groups,replaceCourses};
    const problem=actionIssue(scenario,action,index.general);
    if (problem) {setIssue(problem);return;}
    rawDispatch(action);
    setApplied(true);
    setScheduleRevision(value=>value+1);
    requestAnimationFrame(()=>document.getElementById("course-timetable-preview")?.scrollIntoView({block:"start",behavior:"instant"}));
  };

  const run = (mode: PlanningMode = "arrange") => {
    if (running.current) return;
    pendingRescore.current = null;
    const source = scenario;
    setGenerationMode(mode);
    setResultOpen(true);
    setApplied(false);
    setGen({ status: "running", startedAt: Date.now() });
    let job: Running;
    try {
      job = runGenerate({... (mode === "smart" ? smartInput(scenario,data.groups) : generateInput(scenario, data.groups)),mode});
    } catch (error) {
      const message = error instanceof Error && error.message.startsWith("invalid unit limits")
        ? tr("کف و سقف واحد در تنظیمات معتبر نیست؛ کف باید نامنفی و کمتر یا مساوی سقف باشد.", "Check credit limits in Settings: the minimum must be non-negative and no greater than the maximum.", "تحقق من حدود الوحدات في الإعدادات؛ يجب ألا يكون الحد الأدنى سالباً أو أكبر من الحد الأقصى.")
        : error instanceof Error && error.message === "report_required"
          ? tr("ابتدا گزارش ۲۱۱ یا ۲۱۲ را وارد و گروه‌های تطبیق‌یافته را تأیید کنید.", "Import and confirm report 211 or 212 first.", "استورد تقرير ٢١١ أو ٢١٢ وأكد المجموعات أولاً.")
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
        lastGeneratedMode.current = mode;
        const best = result.results[0];
        if (best && mode === "arrange") {
          applyGroups(best.codes);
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
  recalculate.current = run;

  return (
    <main className="app">
      <header className="top">
        <div className="topbar">
          <div className="brand"><span className="brand-mark" aria-hidden="true">و</span><div><h1>{t("واحدچین")}</h1><span>{tr("دانشگاه سمنان", "Semnan University", "جامعة سمنان")}</span></div></div>
          <div className="toolbar">{controls}<button onClick={() => setSettingsOpen(true)} aria-label={tr("تنظیمات", "Settings", "الإعدادات")}><Icon name="gear" /></button>
            <ActionMenu label={tr("مدیریت برنامه", "Manage schedules", "إدارة الجداول")}><ScenarioBar state={state} dispatch={dispatch} term={data.term} />{about}</ActionMenu></div>
        </div>
        <div className="hero dashboard-intro">
          <div><h2>{tr("میز انتخاب واحد", "Semester planner", "تخطيط الفصل الدراسي")}</h2>
            <p>{tr("برنامهٔ فعال", "Current schedule", "الجدول الحالي")} · <bdi>{scenario.name}</bdi></p></div>
          <div className="term-panel"><span>{t("نیمسال جاری")}</span><strong>{fa(data.termTitle)}</strong><small>{t("داده گلستان:")} {faReportTime(data.reportDate, data.reportTime)}</small></div>
        </div>
      </header>

      {!online && (
        <p className="card small" role="status">
          {tr("آفلاین هستید؛ از داده ذخیره‌شده استفاده می‌شود.", "You are offline; using saved data.", "أنت غير متصل؛ تُستخدم البيانات المحفوظة.")} ({faReportTime(data.reportDate, data.reportTime)})
        </p>
      )}
      {storageError && <p className="card warn-text small">{tr("ذخیره‌سازی اصلی مرورگر با خطا روبه‌رو شد؛ برای نگهداری مطمئن، خروجی پشتیبان بگیرید.", "Primary browser storage failed; export a backup to keep your schedules safe.", "فشل التخزين الأساسي في المتصفح؛ صدّر نسخة احتياطية لحفظ جداولك.")} ({storageError})</p>}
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
              <li key={p.course}>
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

      {issue && <RuleDialog review={issue} close={()=>setIssue(null)} />}
      <GeneralNotice rules={scenario.settings.general} review={schedule.general} />
      <div className="workspace-view" ref={viewRef}>
        <Browse schedule={schedule} index={index} scenario={scenario} dispatch={dispatch} faculty={place.faculty}
          department={place.department} onGenerate={()=>run("arrange")} onSmart={()=>run("smart")} generating={gen.status === "running"} generationMode={generationMode} scheduleRevision={scheduleRevision} generationApplied={applied}
          mobileBoard={mobileBoard} onMobileBoardChange={setMobileBoard} onReset={() => {
          if (!window.confirm(tr("انتخاب واحد و جدول این برنامه پاک شود؟", "Clear the selected courses and timetable?", "هل تريد مسح المقررات والجدول؟"))) return;
          const job = running.current; running.current = null; job?.cancel(); setGen({ status: "idle" }); setResultOpen(false);
          dispatch({ type: "resetSelection" });
          setMobileBoard(false);
        }}
          onPlace={(faculty, department) => setPlace({ faculty, department })} />
        {resultOpen && <section className="workspace-results" aria-live="polite">
          {gen.status === "done" && gen.result.results.length > 0 && applied && !schedule.general.blocked && !schedule.pending.length && !schedule.conflicts.length && <p role="status">{tr("برنامه در جدول اعمال شد.", "Schedule applied to timetable.", "تم تطبيق الجدول.")}</p>}
          <Results rules={scenario.settings.general} gen={gen} selectedCodes={schedule.picked.map(g=>g.code)} mode={generationMode} manualGroups={scenario.manualEvents.map(manualEventGroup)} index={index} colorOf={colorOf}
            canRun={generationMode === "smart" ? !!scenario.reportGroups?.length : scenario.courses.length > 0} onRun={()=>run(generationMode)} onCancel={() => { const job = running.current; running.current = null; job?.cancel(); setGen({ status: "idle" }); }}
            onApply={codes => applyGroups(codes,generationMode === "smart")} />
          <button disabled={gen.status === "running"} onClick={() => setResultOpen(false)}>{tr("بستن نتایج", "Close results", "إغلاق النتائج")}</button>
        </section>}

      </div>
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)}>
          <Suspense fallback={<ScheduleLoader>{tr("بارگیری تنظیمات…","Loading settings…","تحميل الإعدادات…")}</ScheduleLoader>}>
          <Settings key={scenario.id} settings={scenario.settings} dispatch={dispatch} teachers={[...new Set(data.groups.map(g => g.teacher).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa"))} />
          </Suspense>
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

function ScenarioBar({ state, dispatch, term }: { state: AppState; dispatch: (a: Action) => void; term: string }) {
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
