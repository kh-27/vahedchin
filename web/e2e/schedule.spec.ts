import { test, expect } from "@playwright/test";
import { open, arrange, openView, revealTimetable } from "./helpers";
import { readFileSync } from "node:fs";

test.use({serviceWorkers:"block"});

test("FR-81: 4051 — 20 chosen credits, 11 weekly, 7 sessions and 6 exams",async({page},info)=>{
  // Recreate the visible groups plus an untimed project from the same term.
  const codes=["1916209_01","1916224_01","1916226_01","1916229_01","1916021_02","9099055_33","9099048_61","1916147_01"];
  await open(page);
  await page.locator(".report-text-fallback summary").click();
  await page.locator("textarea").fill(codes.join("\n"));
  await page.getByRole("button",{name:"بررسی کدها"}).click();
  await page.getByRole("button",{name:"تأیید و نمایش درس‌ها"}).click();
  const search=page.getByRole("searchbox");
  for(const code of codes){
    await search.fill(code.split("_")[0]!);
    await search.press("Enter");
  }
  await expect(page.locator(".course-row")).toHaveCount(8);
  await expect(page.locator(".credit-total")).toContainText("۰");
  await arrange(page).click();
  const board=page.locator(".browse-board");
  const check=async()=>{
    await expect(board.locator(".credit-total")).toContainText("۱۱");
    await expect(board.locator(".block")).toHaveCount(7);
    await expect(board.locator('[data-group="1916226_01"]')).toHaveCount(2);
    await expect(board.locator('[data-group="1916209_01"]')).toHaveCount(2);
    await expect(page.locator(".course-row [data-status=untimed]")).toHaveCount(3);
    await expect(page.locator(".course-row [data-status=scheduled]")).toHaveCount(5);
    await expect(page.locator(".exam-summary [data-stat=total] strong")).toHaveText("۶");
    await expect(page.locator(".planner-overview")).toContainText("۲۰");
    await expect(board.locator(".generation-feedback")).toHaveCount(0);
    const warning=board.locator(".schedule-warning");
    await expect(warning.locator("summary")).toContainText("۳ درس");
    await warning.locator("summary").click();
    await expect(warning.locator("li")).toHaveCount(3);
    await expect(warning).toContainText("آداب فناوری اطلاعات");
    await expect(warning).toContainText("مدیریت پروژه های فناوری اطلاعات");
    await expect(warning).toContainText("غیرحضوری");
    await expect(warning).toContainText("۹ واحد");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  };
  await check();
  await page.screenshot({path:info.outputPath("weekly-review.png")});
  await page.reload();
  await revealTimetable(page);
  await check();
  await openView(page,/دروس/);
  await page.locator(".course-row").filter({hasText:"طراحی الگوریتم"}).getByRole("button",{name:"حذف",exact:true}).click();
  await expect(board.locator('[data-group="1916226_01"]')).toHaveCount(0);
  await expect(board.locator(".block")).toHaveCount(5);
  await expect(board.locator(".credit-total")).toContainText("۸");
});

test("FR-81: changing group replaces every session, clearing a group keeps the course",async({page})=>{
  const term=JSON.parse(readFileSync("../data/terms/4051.json","utf8"));
  const first=term.groups.find((g:{code:string})=>g.code==="1916226_01");
  term.groups=[first,{...first,group:"02",code:"1916226_02",sessions:[{...first.sessions[0],day:0}]}];
  await page.route("**/data/4051.json",route=>route.fulfill({json:term}));
  await open(page);
  await page.getByRole("searchbox").fill(first.course);
  await page.getByRole("searchbox").press("Enter");
  const select=page.locator(".course-row > select");
  await select.selectOption(first.code);
  await expect(page.locator('.browse-board [data-group="1916226_01"]')).toHaveCount(2);
  await select.selectOption("1916226_02");
  await expect(page.locator('.browse-board [data-group="1916226_01"]')).toHaveCount(0);
  await expect(page.locator('.browse-board [data-group="1916226_02"]')).toHaveCount(1);
  await select.selectOption("");
  await expect(page.locator(".browse-board .block")).toHaveCount(0);
  await expect(page.locator(".course-row [data-status=choose]")).toHaveCount(1);
});
