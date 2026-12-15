import {reportPdf} from "./reportPdf";
import {readFileSync} from "node:fs";
import {test,expect,type Page} from "@playwright/test";
import {open,openView,arrange} from "./helpers";
test.use({serviceWorkers:"block"});

async function fixture(page:Page) {
 const term=JSON.parse(readFileSync("../data/terms/4051.json","utf8"));const base=term.groups[0];
 term.groups=[
  ["9000001_01","درس اول",8,1,"08:00","10:00","1405/10/10"],
  ["9000001_02","درس اول",8,2,"08:00","10:00","1405/10/10"],
  ["9000002_01","درس دوم",6,1,"10:00","12:00","1405/10/15"],
  ["9000003_01","درس سوم",5,3,"08:00","10:00","1405/10/20"],
  ["9000009_01","برنامه قبلی",3,5,"08:00","10:00","1405/10/29"],
 ].map(([code,name,units,day,start,end,date])=>({...base,code,course:String(code).split("_")[0],group:String(code).split("_")[1],name,units,gender:"mixed",teacher:"استاد تست",sessions:[{kind:"lecture",type:"theory",day,date:null,start,end,week:"all",half:null,place:"کلاس ۱",weekNumber:null}],exams:[{kind:"final",date,start:"08:00",end:"10:00"}]}));
 await page.route("**/data/4051.json",route=>route.fulfill({json:term}));
}
async function importReport(page:Page) {
 await page.locator('.report-upload input[type="file"]').setInputFiles({name:"report-212.pdf",mimeType:"application/pdf",buffer:reportPdf(["9000001_01","9000001_02","9000002_01","9000003_01"])});
 await page.getByRole("button",{name:"تأیید و نمایش درس‌ها",exact:true}).click();
 await expect(page.locator(".smart-enroll")).toBeEnabled();
}
async function oldSchedule(page:Page) {
 await page.getByRole("searchbox").fill("9000009");await page.locator(".course-title").click();
 await page.getByRole("button",{name:"گذاشتن در جدول",exact:true}).click();
 await expect(page.locator(".board-selected")).toContainText("برنامه قبلی");
 await page.getByRole("searchbox").fill("");
}

test("FR-77/78/79: PDF enables smart proposals, previews preserve the old plan and applying updates everything",async({page},info)=>{
 const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 await fixture(page);await open(page);
 await expect(page.locator(".smart-enroll")).toBeDisabled();
 await oldSchedule(page);await importReport(page);
  await expect(page.locator(".course-row > select")).toHaveValue("9000009_01");
 await page.locator(".smart-enroll").click();
 await expect(page.getByRole("heading",{name:"پیشنهادهای انتخاب واحد هوشمند",exact:true})).toBeVisible();
 const cards=page.locator(".combination-card");await expect(cards).toHaveCount(2);
 const scores=await cards.evaluateAll(elements=>elements.map(e=>Number(e.getAttribute("data-score"))));
 expect(scores[0]).toBeGreaterThan(scores[1]!);expect(scores.every(n=>n>=1&&n<=10)).toBe(true);
 await expect(page.getByText(/بیشترین واحد معتبر:/)).toContainText("۱۹");
 await expect(page.locator(".board-selected")).toContainText("برنامه قبلی");
 await expect(page.locator(".credit-total")).toContainText("۳");
 const second=cards.nth(1);const expected=(await second.getAttribute("data-codes"))!.split("|").sort();
 await second.getByText("جزئیات امتیاز",{exact:true}).click();
 await expect(second.locator(".score-details tbody tr")).toHaveCount(8);
 await second.getByRole("button",{name:"پیش‌نمایش جدول و امتحان‌ها",exact:true}).click();
 await expect(second.locator(".week .block")).toHaveCount(3);
 await expect(second.locator(".exams li")).toHaveCount(3);
 for(const theme of ["light","dark"]){await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);await second.screenshot({path:info.outputPath(`suggestion-${theme}.png`),animations:"disabled"});}
 await second.getByRole("button",{name:"اعمال این برنامه",exact:true}).click();
 await expect(page.locator(".board-selected > div")).toHaveCount(3);
 await expect(page.locator(".credit-total")).toContainText("۱۹");
 await expect(page.locator(".course-row")).toHaveCount(3);
 expect(await page.locator(".course-row > select").evaluateAll(elements=>elements.map(e=>(e as HTMLSelectElement).value).sort())).toEqual(expected);
 expect(await page.locator(".browse-board .block").evaluateAll(elements=>elements.map(e=>e.getAttribute("data-group")).sort())).toEqual(expected);
 await expect(page.locator(".exam-summary [data-stat=total] strong")).toHaveText("۳");
 await expect(page.locator(".planner-conflicts")).toHaveText("بدون تداخل");
 await expect(second.locator(".applied-label")).toBeVisible();
 await page.reload();await expect(page.locator(".credit-total")).toContainText("۱۹");
 expect(await page.locator(".course-row > select").evaluateAll(elements=>elements.map(e=>(e as HTMLSelectElement).value).sort())).toEqual(expected);
 expect(await page.locator(".browse-board .block").evaluateAll(elements=>elements.map(e=>e.getAttribute("data-group")).sort())).toEqual(expected);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);
});

test("smart failure keeps the current plan; changing preferences invalidates and recomputes scores",async({page})=>{
 await fixture(page);await open(page);await oldSchedule(page);await importReport(page);
 await openView(page,/تنظیمات/);await page.getByRole("radio",{name:/معدل الف/}).check();await page.getByLabel("کف دستی").fill("24");await openView(page,/دروس/);
 await page.locator(".smart-enroll").click();await expect(page.getByText("هیچ ترکیب معتبری پیدا نشد.")).toBeVisible();await expect(page.locator(".board-selected")).toContainText("برنامه قبلی");
 await openView(page,/تنظیمات/);await page.getByLabel("کف دستی").fill("12");await openView(page,/دروس/);
 await page.locator(".smart-enroll").click();const cards=page.locator(".combination-card");await expect(cards).toHaveCount(2);const before=Number(await cards.first().getAttribute("data-score"));
 await openView(page,/تنظیمات/);
 const sliders=page.getByRole("dialog").locator('input[type="range"]');for(let i=0;i<8;i++){await sliders.nth(i).focus();await sliders.nth(i).press("Home");}
 await sliders.first().press("End");await openView(page,/دروس/);await expect(cards).toHaveCount(0);
 await page.locator(".smart-enroll").click();await expect(cards).toHaveCount(2);const after=Number(await cards.first().getAttribute("data-score"));expect(after).not.toBe(before);expect(after).toBeCloseTo(8.5);
 await expect(page.locator(".board-selected")).toContainText("برنامه قبلی");
  await openView(page,/تنظیمات/);await sliders.first().focus();await sliders.first().press("Home");await sliders.nth(1).focus();await sliders.nth(1).press("End");await openView(page,/دروس/);
  await expect(cards).toHaveCount(2,{timeout:10000});
  expect(Number(await cards.first().getAttribute("data-score"))).toBeCloseTo(10);
  await expect(page.locator(".board-selected")).toContainText("برنامه قبلی");
});

test("manual automatic arrangement still applies immediately and a different combination replaces its groups",async({page})=>{
 await fixture(page);await open(page);
 for(const code of ["9000001","9000002","9000003"]){await page.getByRole("searchbox").fill(code);await page.getByRole("button",{name:"افزودن",exact:true}).click();}
 await arrange(page).click();const cards=page.locator(".combination-card");await expect(cards).toHaveCount(2);await expect(page.locator(".board-selected > div")).toHaveCount(3);
 const alternative=cards.nth(1);const expected=(await alternative.getAttribute("data-codes"))!.split("|").sort();await alternative.getByRole("button",{name:"انتخاب این برنامه",exact:true}).click();
 expect(await page.locator(".course-row > select").evaluateAll(elements=>elements.map(e=>(e as HTMLSelectElement).value).sort())).toEqual(expected);
 expect(await page.locator(".browse-board .block").evaluateAll(elements=>elements.map(e=>e.getAttribute("data-group")).sort())).toEqual(expected);
 await expect(page.locator(".credit-total")).toContainText("۱۹");
 await expect(page.locator(".exam-summary [data-stat=total] strong")).toHaveText("۳");
});
