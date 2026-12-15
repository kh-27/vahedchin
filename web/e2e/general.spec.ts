import {test, expect, type Page} from "@playwright/test";
import {readFileSync} from "node:fs";
import {open,openView,arrange} from "./helpers";
import {reportPdf} from "./reportPdf";
test.use({serviceWorkers:"block"});

const ids=["9099048","9099049","9099040","9099041","9099053","9099055","9099047"];
async function setup(page:Page){
  const term=JSON.parse(readFileSync("../data/terms/4051.json","utf8"));
  term.groups=ids.map((course,i)=>{
    const g=term.groups.find((x:{course:string})=>x.course===course);
    return {...g,course,code:course+"_01",group:"01",gender:"mixed",exams:[],
      sessions:[{kind:"lecture",type:"theory",day:i,date:null,start:"08:00",end:"09:00",week:"all",half:null,place:"",weekNumber:null}]};
  });
  await page.route("**/data/4051.json",route=>route.fulfill({json:term}));
  await open(page);
  await openView(page,/تنظیمات/);
  await page.getByLabel("کف دستی").fill("0");
  await openView(page,/دروس/);
}
async function add(page:Page,id:string) {
  await page.getByRole("searchbox").fill(id);
  await page.getByRole("searchbox").press("Enter");
}
test("FR-82: manual actions, independent switches, history, degree, ordinary scheduling and reload",async({page},info)=>{
  await setup(page);
  await add(page,ids[0]!);
  await add(page,ids[1]!);
  const dialog=page.locator(".rule-dialog");
  await expect(dialog).toContainText("شهریه");
  await expect(dialog).toContainText("حقوق اجتماعی و سیاسی");
  await dialog.locator("button").click();
  await expect(page.locator(".course-row")).toHaveCount(1);
  await page.locator(".course-title").click();
  await page.getByRole("button",{name:"گذاشتن در جدول",exact:true}).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".browse-board .block")).toHaveCount(0);
  for(const id of ids.slice(2,6)) await add(page,id);
  await arrange(page).click();
  await expect(page.locator(".browse-board .block")).toHaveCount(5);
  await openView(page,/تنظیمات/);
  const rules=page.locator(".general-settings");
  const enforce=rules.getByLabel(/اعمال قواعد/), limit=rules.getByLabel(/حداکثر دو درس/);
  await expect(enforce).toBeChecked();
  await expect(limit).toBeChecked();
  await enforce.uncheck();
  await expect(limit).toBeChecked();
  await rules.locator("summary").click();
  await rules.getByLabel("مقطع تحصیلی").selectOption("completion");
  await rules.getByLabel(/حقوق اجتماعی و سیاسی/).check();
  expect(await rules.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.screenshot({path:info.outputPath("general.png")});
  await openView(page,/دروس/);
  await add(page,ids[1]!);
  await expect(page.locator(".course-row")).toHaveCount(6);
  await expect(page.locator(".app > .general-notice")).toContainText("شهریه");
  await expect(page.locator(".app > .general-notice")).toContainText("بیشتر است");
  await page.reload();
  await openView(page,/تنظیمات/);
  await expect(enforce).not.toBeChecked();
  await expect(limit).toBeChecked();
  await rules.locator("summary").click();
  await expect(rules.getByLabel("مقطع تحصیلی")).toHaveValue("completion");
  await expect(rules.getByLabel(/حقوق اجتماعی و سیاسی/)).toBeChecked();
  await enforce.check();
  await openView(page,/دروس/);
  await arrange(page).click();
  await expect(page.locator(".result-summary")).toContainText("هم‌ارز");
  await expect(page.locator(".browse-board .block")).toHaveCount(5);
});

test("FR-82: explicit PDF pass only, smart cap, mandatory exemption and application",async({page})=>{
  await setup(page);
  const lines=["9099009_01 passed",...ids.map(id=>id+"_01")];
  await page.locator(".report-upload input").setInputFiles({name:"211.pdf",mimeType:"application/pdf",buffer:reportPdf(lines)});
  await expect(page.locator(".history-confirm")).toContainText("حقوق اجتماعی و سیاسی");
  await page.getByRole("button",{name:"تأیید و نمایش درس‌ها"}).click();
  await page.locator(".smart-enroll").click();
  const cards=page.locator(".combination-card");
  await page.getByRole("button",{name:"ترکیب‌های بیشتر"}).click();
  await expect(cards).toHaveCount(6);
  for(const codes of await cards.evaluateAll(els=>els.map(e=>e.getAttribute("data-codes")!))){
    expect(codes.split("|")).toHaveLength(3);
    expect(codes).toContain("9099047");
    expect(codes).not.toMatch(/9099048|9099049/);
  }
  await openView(page,/تنظیمات/);
  const limit=page.getByLabel(/حداکثر دو درس/);
  await limit.uncheck();
  await page.reload();
  await openView(page,/تنظیمات/);
  await expect(limit).not.toBeChecked();
  await expect(page.getByLabel(/اعمال قواعد/)).toBeChecked();
  await openView(page,/دروس/);
  await page.locator(".smart-enroll").click();
  await expect(cards).toHaveCount(1);
  await cards.locator(".apply-combination").click();
  await expect(page.locator(".course-row")).toHaveCount(5);
  await expect(page.locator(".browse-board .block")).toHaveCount(5);
  await expect(page.locator(".board-selected")).not.toContainText("انسان در اسلام");
});
