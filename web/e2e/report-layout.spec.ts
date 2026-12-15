import {test,expect} from "@playwright/test";
import {open,revealTimetable} from "./helpers";
import {reportPdf} from "./reportPdf";
import {readFileSync,mkdirSync} from "node:fs";
import type {TermData} from "../src/core/types";
test("light surfaces, session location and first report confirmation",async({page},info)=>{
  await open(page);
  await page.evaluate(()=>document.documentElement.dataset.theme="light");
  const groups=(JSON.parse(readFileSync("../data/terms/4051.json","utf8")) as TermData).groups;
  const g=groups.find(g=>g.sessions.some(s=>s.day!==null && /کلاس [0-9]+$/.test(s.place)))!;
  await page.getByRole("searchbox").fill(g.course);
  await page.locator(".course-title").click();
  await page.locator("li.groups, .groups > li").filter({hasText:g.teacher}).getByRole("button",{name:"گذاشتن در جدول"}).first().click();
  await revealTimetable(page);
  await page.locator(".browse-board .block").first().click();
  const dir="../review/report-layout";
  mkdirSync(dir,{recursive:true});
  const phase=process.env.CAPTURE_BASELINE?"before":"after";
  await page.screenshot({path:dir+"/"+phase+"-"+info.project.name+"-light.png"});
  if(phase==="after"){
    const block=page.locator(".browse-board .block").first();
    await expect(block.locator(".block-time")).toBeVisible();
    await expect(page.locator(".week-selection")).toContainText("شماره کلاس");
    const box=await block.boundingBox();
    if(box && box.width>90 && box.height>80) await expect(block.locator(".block-location")).toBeVisible();
    if(box && box.width<75) await expect(block.locator(".block-location")).toBeHidden();
  }
  const input=page.locator(".report-upload input");
  for(const n of ["211","212"]){
    await input.setInputFiles({name:"report-"+n+".pdf",mimeType:"application/pdf",buffer:reportPdf(groups.slice(0,55).map(g=>g.code))});
    await expect(page.locator(".pending-file")).toBeVisible();
    if(phase==="before"){await page.screenshot({path:dir+"/before-"+info.project.name+"-report.png"});return;}
    const modal=page.locator(".report-dialog");
    const ok=modal.getByRole("button",{name:"تأیید و پردازش"});
    await expect(ok).toBeInViewport();
    await modal.locator(".review-body").evaluate(el=>el.scrollTop=el.scrollHeight);
    await expect(ok).toBeInViewport();
    await expect(modal.locator("header")).toBeInViewport();
    await page.screenshot({path:dir+"/after-"+info.project.name+"-report.png"});
    if(n==="211")await modal.getByText("انصراف",{exact:true}).click();
    else await ok.click();
  }
  await expect(page.locator(".report-file")).toContainText("report-212.pdf");
});
