import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { arrange, open, openView, revealTimetable } from "./helpers";

test.use({ serviceWorkers: "block" });

async function catalog(page: Page) {
  const term = JSON.parse(readFileSync("../data/terms/4051.json", "utf8"));
  const template = term.groups[0];
  term.groups = Array.from({ length: 45 }, (_, i) => ({
    ...template, code: `${9000001 + i}_01`, course: String(9000001 + i), group: "01",
    name: `درس تست ${i + 1}`, units: 3, teacher: "استاد تست", gender: "mixed",
    sessions: [{ kind: "lecture", type: "theory", day: i % 6, date: null, start: "08:00", end: "10:00", week: "all", half: null, place: "کلاس ۱", weekNumber: null }],
    exams: [{ kind: "final", date: i < 2 || i === 3 ? "1405/10/20" : "1405/10/22", start: i === 1 ? "11:00" : i === 3 ? "13:00" : "10:00", end: i === 1 ? "13:00" : i === 3 ? "15:00" : "12:00" }],
  }));
  await page.route("**/data/4051.json", route => route.fulfill({ json: term }));
}

async function pick(page: Page, code: string) {
  await openView(page, /دروس/);
  await page.getByRole("searchbox").fill(code);
  if (await page.locator(".course-title").getAttribute("aria-expanded") !== "true") await page.locator(".course-title").click();
  await page.getByRole("button", { name: "گذاشتن در جدول", exact: true }).click();
}

test("FR-75/76: actions stay reachable after catalog and page scrolling", async ({ page }, info) => {
  await catalog(page); await open(page);
  await pick(page, "9000001");
  await page.getByRole("searchbox").fill("درس تست");
  await expect(page.locator("li.course")).toHaveCount(40);
  const list = page.locator(".course-catalog");
  await list.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect(page.locator(".report-upload")).toBeInViewport();
  await expect(page.locator("li.course").last()).toBeInViewport();
  await expect(arrange(page)).toBeInViewport();
  expect(await arrange(page).evaluate(button => {
    const r=button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  })).toBe(true);
  await page.locator(".plan-courses").scrollIntoViewIfNeeded();
  await expect(arrange(page)).toBeInViewport();
  await page.getByRole("button",{name:"اقدامات بیشتر"}).click();
  await page.getByRole("button", { name: "افزودن فعالیت دستی", exact: true }).click();
  await expect(page.getByLabel("عنوان", { exact: true })).toBeInViewport();
  await page.getByLabel("عنوان", { exact: true }).fill("پروژه شخصی");
  const form=page.locator("#manual-activity-form");
  await form.getByRole("combobox", { name: "روز", exact: true }).selectOption("4");
  await form.getByLabel("از ساعت").fill("14:00");
  await form.getByLabel("تا ساعت").fill("15:00");
  await form.getByRole("button", { name: "افزودن", exact: true }).click();
  await expect(page.locator(".manual-events > ul")).toContainText("پروژه شخصی");
  const activities = page.locator(".activity-toggle");
  await activities.click();
  await expect(page.locator("#activity-list")).toBeHidden();
  await activities.click();
  await expect(page.locator("#activity-list")).toBeVisible();
  await revealTimetable(page);
  await expect(page.locator(".browse-board .week")).toContainText("پروژه شخصی");
  for (const theme of ["light", "dark"]) {
    await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
    await page.locator(".exam-jump").click();
    await page.locator(".exam-card").screenshot({path:info.outputPath(`exams-${theme}.png`),animations:"disabled"});
    await page.locator(".planner-dashboard").evaluate(element=>element.scrollIntoView({block:"start",behavior:"instant"}));
    await page.screenshot({path:info.outputPath(`dashboard-${theme}.png`),animations:"disabled"});
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await openView(page, /تنظیمات/); await page.getByLabel("کف دستی").fill("0"); await openView(page, /دروس/);
  await arrange(page).click();
  await expect(page.locator(".generation-feedback")).toBeVisible();

  await page.getByRole("button",{name:"اقدامات بیشتر"}).click();
  await page.getByRole("button",{name:"از نو بچین",exact:true}).click();
  await page.locator(".restart-dialog").getByText("بله، از نو بچین",{exact:true}).click();
  await expect(page.locator(".course-row")).toHaveCount(0);
  await expect(page.locator(".manual-events > ul > li")).toHaveCount(1);
  await expect(page.locator(".browse-board .block")).toHaveCount(1);
  await expect(page.locator(".previous-exams .exams li").first()).toBeVisible();
  await expect(page.locator(".exam-summary [data-stat=total] strong")).toHaveText("۰");
  await expect(page.locator(".workspace-results")).toHaveCount(0);
  await expect(page.getByRole("searchbox")).toHaveValue("درس تست");
  await pick(page,"9000001"); await arrange(page).click();
  await expect(page.locator(".board-selected > div")).toHaveCount(1);
});

test("FR-75: exam dates, nearest exam and real overlaps remain visible", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-06T09:00:00Z"));
  await catalog(page); await open(page);
  const errors:string[]=[]; page.on("pageerror",error=>errors.push(error.message));
  await expect(page.getByRole("heading",{name:"برنامه امتحانات",exact:true})).toBeVisible();
  await pick(page,"9000003"); await pick(page,"9000002"); await pick(page,"9000001");
  const card=page.locator(".exam-card");
  await expect(card.locator(".exam-summary [data-stat=total] strong")).toHaveText("۳");
  await expect(card.locator(".exam-summary [data-stat=conflicts] strong")).toHaveText("۱");
  await expect(card.locator(".next-exam")).toContainText("۲۰ دی ۱۴۰۵");
  await expect(card.locator(".next-exam")).toContainText("درس تست ۱");
  await page.locator(".exam-jump").click();
  await expect(card.locator("h2")).toBeInViewport();
  await expect(card.locator(".exams li").first()).toContainText("درس تست ۱");
  await expect(card.locator(".exams li.conflict")).toHaveCount(2);
  await expect(card.locator(".exam-time").first()).toContainText("۱۰:۰۰");
  await expect(page.locator(".planner-conflicts")).toHaveText("۱ تداخل");
  await page.reload();
  await expect(card.locator(".exam-summary [data-stat=total] strong")).toHaveText("۳");
  await expect(card.locator(".exams li.conflict")).toHaveCount(2);
  await revealTimetable(page);
  await page.getByRole("button", {name:"برداشتن درس تست 2",exact:true}).click();
  await pick(page,"9000004");
  await expect(card.locator(".exam-summary [data-stat=conflicts] strong")).toHaveText("۰");
  await expect(card.locator(".exams li.conflict")).toHaveCount(0);
  await expect(card.locator(".exams li.same-day")).toHaveCount(2);
  expect(errors).toEqual([]);
});
