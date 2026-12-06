import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { open, openView } from "./helpers";

test.use({ serviceWorkers: "block" });

async function setupCourses(page: Page) {
  const term = JSON.parse(readFileSync("../data/terms/4051.json", "utf8"));
  const template = term.groups[0];
  term.groups = ["08:00", "10:00", "09:00"].map((start, i) => ({
    ...template, code: `900000${i + 1}_01`, course: `900000${i + 1}`, group: "01",
    name: ["درس اول", "درس متوالی", "درس متداخل"][i], units: 3, teacher: "استاد آزمایشی", gender: "mixed",
    exams: [], sessions: [{ kind: "lecture", type: "theory", day: 0, date: null, start,
      end: ["10:00", "12:00", "11:00"][i], week: "all", half: null, place: "کلاس ۱", weekNumber: null }],
  }));
  await page.route("**/data/4051.json", route => route.fulfill({ json: term }));
}

async function showGroup(page: Page, code: string) {
  await page.getByRole("searchbox").fill(code);
  const title = page.locator(".course-title");
  if (await title.getAttribute("aria-expanded") !== "true") await title.click();
  return page.getByRole("button", { name: "کشیدن گروه به جدول" });
}

test("redesign drag/drop, adjacency, overlap preview and mobile touch", async ({ page, context }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await setupCourses(page);
  await open(page);
  const touch = info.project.name === "phone";
  const client = touch ? await context.newCDPSession(page) : null;
  const moveGroup = async (code: string) => {
    const handle = await showGroup(page, code);
    await handle.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const origin = (await handle.boundingBox())!;
    const x = origin.x + origin.width / 2, y = origin.y + origin.height / 2;
    if (client) {
      await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 20, y: y + 10 }] });
    } else {
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 20, y + 10);
    }
    const target = page.locator(touch ? ".mobile-drop-target" : ".browse-board");
    await expect(target).toBeVisible();
    if (!touch) await target.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const bounds = (await target.boundingBox())!;
    const height = page.viewportSize()!.height;
    const destination = { x: bounds.x + bounds.width / 2, y: touch ? bounds.y + bounds.height / 2 : Math.max(100, Math.min(height - 120, bounds.y + bounds.height / 2)) };
    if (client) {
      await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [destination] });
    } else { await page.mouse.move(destination.x, destination.y, { steps: 8 }); }
    return async () => {
      if (client) await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      else await page.mouse.up();
    };
  };
  await (await moveGroup("9000001"))();
  await expect(page.locator(".board-selected")).toContainText("درس اول");
  await (await moveGroup("9000002"))();
  await expect(page.locator(".board-selected")).toContainText("درس متوالی");
  await expect(page.locator(".block.conflict")).toHaveCount(0);
  const end = await moveGroup("9000003");
  // The actual core conflict algorithm drives the live preview, including overlapping lanes.
  await expect(page.locator(".block.conflict")).toHaveCount(3);
  await end();
  await expect(page.locator(".board-selected")).not.toContainText("درس متداخل");
  if (touch) await page.locator(".mobile-board-toggle").click();
  await expect(page.locator(".browse-board")).toContainText("این گروه تداخل کلاس دارد");
  await page.screenshot({ path: info.outputPath("dashboard.png"), fullPage: true });
  if (touch) await page.locator(".mobile-board-toggle").click();
  await openView(page, /تنظیمات/);
  await page.getByLabel("اجازه تداخل کلاس‌ها در چیدمان خودکار").check();
  await openView(page, /دروس/);
  await (await moveGroup("9000003"))();
  await expect(page.locator(".board-selected")).toContainText("درس متداخل");
  await page.reload();
  await expect(page.locator(".board-selected")).toContainText("درس متداخل");
  if (touch) {
    await page.locator(".mobile-board-toggle").click();
    await page.getByRole("button", { name: "روزانه", exact: true }).click();
    await expect(page.locator(".agenda-class")).toHaveCount(3);
    await page.getByRole("button", { name: "کل هفته", exact: true }).click();
    await expect(page.locator(".browse-board .week")).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("tablet layout and animated Arabic introduction have no script errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("./");
  await expect(page.locator(".landing-title")).toBeVisible();
  await expect(page.locator(".landing-title")).toHaveAttribute("aria-label", /ترم تو/);
  await page.getByRole("combobox", { name: "Language / اللغة / زبان" }).selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator(".landing-title")).toContainText("فصلك");
  await page.getByRole("button", { name: "الدخول إلى المخطط", exact: true }).click();
  await expect(page.locator(".dashboard-intro")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("landing responds to theme, language, demo interaction and reduced motion", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await expect(page.locator(".landing-title")).toBeVisible();
  await page.getByRole("button", { name: "تداخل را امتحان کن" }).click();
  await expect(page.locator(".demo-feedback")).toContainText("دو کلاس");
  await page.screenshot({ path: info.outputPath("landing.png"), fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflow).toBe(false);
  await page.getByRole("combobox", { name: "Language / اللغة / زبان" }).selectOption("en");
  await expect(page.locator(".landing-title")).toContainText("Your semester");
  await page.getByRole("button", { name: "Open planner", exact: true }).click();
  await expect(page.locator(".dashboard-intro")).toBeVisible();
  expect(errors).toEqual([]);
});
