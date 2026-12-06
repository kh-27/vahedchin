import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { gsap } from "gsap";
import { tr, t } from "../lib/i18n";
import { fa } from "../lib/text";

export function Landing({ controls, onEnter }: { controls: ReactNode; onEnter: () => void }) {
  const root = useRef<HTMLElement>(null);
  const [overlap, setOverlap] = useState(false);
  useLayoutEffect(() => {
    let active = true;
    const media = gsap.matchMedia();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    void Promise.all([import("gsap/ScrollTrigger"), import("gsap/SplitText")]).then(([{ ScrollTrigger }, { SplitText }]) => {
      if (!active) return;
      gsap.registerPlugin(ScrollTrigger, SplitText);
      media.add("(prefers-reduced-motion: no-preference)", () => {
      const title = root.current?.querySelector(".landing-title");
      const split = title ? SplitText.create(title, { type: "words", aria: "auto" }) : null;
      if (split) gsap.from(split.words, { y: 34, opacity: 0, stagger: .07, duration: .8, ease: "power3.out" });
      root.current?.querySelectorAll(".landing-reveal").forEach(element => {
        gsap.from(element, { y: 24, opacity: 0, duration: .65, scrollTrigger: { trigger: element, start: "top 94%", once: true } });
      });
      gsap.to(".orbit-petal", { rotation: 90, duration: 18, repeat: -1, ease: "none", transformOrigin: "50% 50%", scrollTrigger: { trigger: ".landing-hero", start: "top bottom", end: "bottom top", toggleActions: "play pause resume pause" } });
      return () => split?.revert();
      }, root);
    }).catch(() => { /* The introduction remains readable if animation modules cannot load. */ });
    return () => { active = false; media.revert(); };
  }, []);

  return <main className="landing app" ref={root}>
    <header className="landing-nav">
      <a href="#intro" className="wordmark"><span className="brand-mark" aria-hidden="true">و</span>{t("واحدچین")}</a>
      <div className="row gap wrap">{controls}<button className="primary" onClick={onEnter}>{tr("ورود به برنامه", "Open planner", "الدخول إلى المخطط")} <span aria-hidden="true">↗</span></button></div>
    </header>
    <section className="landing-hero" id="intro">
      <div className="hero-copy">
        <p className="eyebrow">{tr("انتخاب واحد، با خیال جمع", "Your semester, thoughtfully arranged", "خطّط لفصلك بثقة")}</p>
        <h1 className="landing-title">{tr("ترم تو.", "Your semester.", "فصلك.")}<br/><em>{tr("به سبک تو.", "Your rhythm.", "على طريقتك.")}</em></h1>
        <p className="hero-description">{tr("درس‌ها، استادها و ساعت‌ها را کنار هم ببین. برنامه‌ای بساز که با هفتهٔ تو جور باشد.", "Bring courses, instructors and times together. Build a schedule that fits your week.", "اجمع المقررات والأساتذة والأوقات. أنشئ جدولاً يناسب أسبوعك.")}</p>
        <div className="row gap wrap hero-actions">
          <button className="primary large-button" onClick={onEnter}>{tr("شروع برنامه‌ریزی", "Start planning", "ابدأ التخطيط")} <span aria-hidden="true">↗</span></button>
          <a className="text-link" href="#how-it-works">{tr("ببین چطور کار می‌کند", "See how it works", "شاهد كيف يعمل")} ↓</a>
        </div>
        <p className="hero-footnote">{tr("بدون ثبت‌نام · فارسی، English، العربية", "No account needed · فارسی, English, العربية", "دون تسجيل · فارسی، English، العربية")}</p>
      </div>
      <div className="hero-art" onPointerMove={event => {
        if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        gsap.to(event.currentTarget.querySelector(".orbit-petal"), { x: (event.clientX - bounds.left - bounds.width / 2) * .045, y: (event.clientY - bounds.top - bounds.height / 2) * .045, duration: .6, overwrite: "auto" });
      }} onPointerLeave={event => { gsap.to(event.currentTarget.querySelector(".orbit-petal"), { x: 0, y: 0, duration: .6 }); }}>
        <div className="orbit-petal" aria-hidden="true"><i/><i/><i/><i/></div>
        <div className="demo-window">
          <div className="demo-toolbar"><span>{tr("یک هفتهٔ متعادل", "A balanced week", "أسبوع متوازن")}</span><span className="demo-dots" aria-hidden="true">● ● ●</span></div>
          <div className="demo-days">{[tr("شنبه", "Sat", "السبت"), tr("یکشنبه", "Sun", "الأحد"), tr("دوشنبه", "Mon", "الإثنين")].map(day => <span key={day}>{day}</span>)}</div>
          <div className="demo-grid">
            <div className="demo-lesson demo-mint">{tr("ریاضی", "Math", "رياضيات")}<small>{fa("08:00 – 10:00")}</small></div>
            <div className="demo-lesson demo-lilac">{tr("زبان", "English", "لغة")}<small>{fa("10:00 – 12:00")}</small></div>
            <div className={`demo-lesson demo-peach ${overlap ? "demo-overlap" : ""}`}>{tr("فیزیک", "Physics", "فيزياء")}<small>{fa(overlap ? "09:00 – 11:00" : "10:00 – 12:00")}</small></div>
          </div>
          <div className={`demo-feedback ${overlap ? "is-conflict" : ""}`} role="status">{overlap ? tr("دو کلاس هم‌زمان شده‌اند", "Two classes overlap", "هناك محاضرتان متداخلتان") : tr("کلاس‌های متوالی، بدون تداخل", "Back-to-back classes, no conflict", "محاضرات متتالية دون تعارض")}</div>
          <button className="demo-toggle" aria-pressed={overlap} onClick={() => setOverlap(!overlap)}>{tr("تداخل را امتحان کن", "Try an overlap", "جرّب التعارض")} <span aria-hidden="true">↔</span></button>
        </div>
        <span className="art-caption">{tr("پیش‌نمایش تعاملی با دادهٔ نمونه", "Interactive preview with sample data", "معاينة تفاعلية ببيانات نموذجية")}</span>
      </div>
    </section>
    <section className="landing-features landing-reveal" id="how-it-works">
      <div className="section-heading"><span className="eyebrow">{tr("همه‌چیز سر جای خودش", "Everything in its place", "كل شيء في مكانه")}</span><h2>{tr("از انتخاب درس تا یک هفتهٔ بهتر.", "From course choices to a better week.", "من اختيار المقررات إلى أسبوع أفضل.")}</h2></div>
      <div className="feature-grid">{[
        [tr("درس‌هایت را پیدا کن", "Find your courses", "ابحث عن مقرراتك"), tr("با نام، کد یا استاد جست‌وجو کن؛ یا گزارش گلستانت را وارد کن.", "Search by name, code or instructor, or import your Golestan report.", "ابحث بالاسم أو الرمز أو الأستاذ، أو أدخل تقرير گلستان.")],
        [tr("هفته‌ات را بچین", "Arrange your week", "رتّب أسبوعك"), tr("گروه را به جدول بکش و تداخل را همان لحظه ببین. گروه‌های دیگر را هم مقایسه کن.", "Drag a group onto the timetable and see conflicts immediately. Compare other groups.", "اسحب المجموعة إلى الجدول وشاهد التعارضات فوراً. قارن المجموعات الأخرى.")],
        [tr("برنامهٔ مناسب را انتخاب کن", "Choose what fits", "اختر ما يناسبك"), tr("چیدمان خودکار، ترجیح استاد و چند برنامهٔ جایگزین؛ تصمیم آخر با توست.", "Automatic schedules, instructor preferences and alternative plans. You make the final choice.", "جداول تلقائية وتفضيلات الأساتذة وخطط بديلة. القرار الأخير لك.")],
      ].map(([title, body]) => <article className="feature-card" key={title}><span className="feature-symbol" aria-hidden="true">↗</span><h3>{title}</h3><p>{body}</p></article>)}</div>
    </section>
    <section className="landing-closing landing-reveal"><div><h2>{tr("جای درس‌ها مشخص؛ وقتت برای خودت.", "A place for your courses. More room for you.", "مكان لمقرراتك ووقت أكثر لك.")}</h2><p>{tr("ذخیره در مرورگر، دسترسی آفلاین و خروجی تصویر؛ برنامه‌ات همراه توست.", "Browser storage, offline access and image export. Keep your plan with you.", "حفظ في المتصفح ووصول دون إنترنت وتصدير صورة. جدولك معك.")}</p></div><button className="primary large-button" onClick={onEnter}>{tr("ساخت اولین برنامه", "Build your first plan", "أنشئ جدولك الأول")} ↗</button></section>
    <footer className="landing-footer">{tr("واحدچین · برنامه‌ریز دانشجویان دانشگاه سمنان", "Vahedchin · Semester planning for Semnan University", "واحدچین · تخطيط الفصل لطلاب جامعة سمنان")}</footer>
  </main>;
}
