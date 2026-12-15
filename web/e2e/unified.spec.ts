import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { open, openView, arrange } from "./helpers";
test.use({ serviceWorkers: "block" });

test("multiple courses, manual edits, failed generation and report-safe restart", async ({ page }) => {
 const term = JSON.parse(readFileSync("../data/terms/4051.json", "utf8"));
 const template = term.groups[0];
 term.groups = [0, 1, 2, 3].map(i => ({ ...template,
   course: `900000${i === 1 ? 1 : i === 0 ? 1 : i}`, code: `900000${i === 1 ? 1 : i === 0 ? 1 : i}_${i === 1 ? "02" : "01"}`,
   group: i === 1 ? "02" : "01", name: i < 2 ? "درس یک" : i === 2 ? "درس دو" : "درس سه", teacher: "استاد تست", gender: "mixed", units: 3, exams: [],
   sessions: [{ kind: "lecture", type: "theory", day: 0, date: null, start: ["08:00", "12:00", "10:00", "09:00"][i], end: ["10:00", "14:00", "12:00", "11:00"][i], week: "all", half: null, place: "کلاس ۱", weekNumber: null }],
 }));
 await page.route("**/data/4051.json", route => route.fulfill({ json: term }));
 await open(page);
 await page.getByText("ورود با متن کپی‌شدهٔ گزارش", { exact: true }).click();
 await page.locator("textarea").fill(term.groups.map((g:{code:string}) => g.code).join("\n") + "\n9999999_99");
 await page.getByRole("button", { name: "بررسی کدها" }).click();
 await page.getByRole("button", { name: "تأیید و نمایش درس‌ها" }).click();
 await openView(page, /تنظیمات/);
 await page.getByLabel("کف دستی").fill("0");
 await openView(page, /دروس/);
 const selectCourse = async (code:string, pick=false) => {
   await page.getByRole("searchbox").fill(code);
   await page.getByRole("button", { name: "افزودن", exact: true }).click();
   if(pick) { await page.locator(".course-title").click(); await page.getByRole("button",{name:"گذاشتن در جدول"}).last().click(); }
 };
 await selectCourse("9000001", true);
 await selectCourse("9000002");
 await arrange(page).click();
 await expect(page.locator(".board-selected > div")).toHaveCount(2);
 await expect(page.locator(".browse-board .block.conflict")).toHaveCount(0);
 await expect(page.locator(".credit-total")).toContainText("۶");
 if(await page.locator(".mobile-board-toggle").isVisible()) await page.locator(".mobile-board-toggle").click();
 await selectCourse("9000003");
 await arrange(page).click();
 await expect(page.getByText("هیچ ترکیب معتبری پیدا نشد.")).toBeVisible();
 await expect(page.locator(".board-selected > div")).toHaveCount(2);

 await page.getByRole("button",{name:"اقدامات بیشتر"}).click();
 await page.getByRole("button", {name:"از نو بچین"}).click();
  await page.locator(".restart-dialog").getByText("انصراف",{exact:true}).click();
 await expect(page.locator(".board-selected > div")).toHaveCount(2);

 await page.getByRole("button",{name:"اقدامات بیشتر"}).click();
 await page.getByRole("button", {name:"از نو بچین"}).click();
  await page.locator(".restart-dialog").getByText("بله، از نو بچین",{exact:true}).click();
 await expect(page.locator(".board-selected > div")).toHaveCount(0);
 await expect(page.locator(".browse-board .block")).toHaveCount(0);
 await expect(page.locator(".workspace-results")).toHaveCount(0);
 await expect(page.locator(".match-counts")).toContainText("۴ گروه منطبق× ۱ گروه نامنطبق");
 await openView(page, /تنظیمات/);
 await expect(page.getByLabel("کف دستی")).toHaveValue("۰");
 await openView(page, /دروس/);
 await selectCourse("9000002"); await arrange(page).click();
 await expect(page.locator(".board-selected > div")).toHaveCount(1);
 await page.reload();
 await expect(page.locator(".board-selected")).toContainText("درس دو");
 await expect(page.locator(".match-counts")).toContainText("۱ گروه نامنطبق");
});

test("generation is guarded and edits cancel stale work", async ({ page }) => {
 await page.addInitScript(() => {
   const NativeWorker = window.Worker;
   window.Worker = class extends NativeWorker {
     override postMessage(message: unknown) {
       (window as unknown as {releaseGeneration:()=>void}).releaseGeneration = () => super.postMessage(message);
     }
   };
 });
 await open(page);
 const index=await (await page.request.get("./data/index.json")).json();
 const term=await (await page.request.get("./data/"+index.terms[0].file)).json();
 await page.getByRole("searchbox").fill(term.groups[0].course);
 await page.getByRole("button",{name:"افزودن",exact:true}).click();
 await arrange(page).click();
 await expect(arrange(page)).toBeDisabled();
 await expect(page.locator(".workspace-results [aria-busy=true]")).toBeVisible();
 await openView(page, /تنظیمات/); await page.getByLabel("کف دستی").fill("0");
 await page.evaluate(() => (window as unknown as {releaseGeneration:()=>void}).releaseGeneration());
 await openView(page, /دروس/);
 await expect(arrange(page)).toBeEnabled();
 await expect(page.locator(".workspace-results")).toHaveCount(0);
 await expect(page.locator(".board-selected > div")).toHaveCount(0);
 await arrange(page).click();
 await page.evaluate(() => (window as unknown as {releaseGeneration:()=>void}).releaseGeneration());
 await expect(page.locator(".board-selected > div")).toHaveCount(1);
});
test("unified planning, generation, reset and recovery", async ({page}) => {
 await page.goto("./"); await page.getByRole("button",{name:"ورود به برنامه"}).click();
 const search=page.getByRole("searchbox");
 const index=await (await page.request.get("./data/index.json")).json();
 const data=await (await page.request.get("./data/"+index.terms[0].file)).json();
 const group=data.groups.find((g:{sessions:unknown[]})=>g.sessions.length>0);
 await search.fill(group.course); await page.getByRole("button",{name:"افزودن",exact:true}).first().click();
 await page.getByRole("button",{name:"تنظیمات",exact:true}).click();
 await page.getByLabel("کف دستی").fill("0");
 await page.getByRole("radio",{name:/معدل الف/}).check();
 await expect(page.getByText("واحد مجاز: ۰–۲۴")).toBeVisible();
 await page.getByRole("button",{name:"بستن",exact:true}).click();
 await arrange(page).click();
 await expect(page.locator(".board-selected")).toContainText(group.name,{timeout:15000});
 await page.reload(); await expect(page.locator(".board-selected")).toContainText(group.name);

 await page.getByRole("button",{name:"اقدامات بیشتر"}).click();
 await page.getByRole("button",{name:"از نو بچین"}).click();
  await page.locator(".restart-dialog").getByText("بله، از نو بچین",{exact:true}).click();
 await expect(page.locator(".board-selected > div")).toHaveCount(0);
 await expect(page.locator(".credit-total")).toContainText("۰");
 await search.fill(group.course); await page.getByRole("button",{name:"افزودن",exact:true}).first().click();
 await page.locator(".course-title").click();
 await page.getByRole("button",{name:"گذاشتن در جدول"}).first().click();
 await arrange(page).click();
 await expect(page.locator(".board-selected")).toContainText(group.name,{timeout:15000});
});
