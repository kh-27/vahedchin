import {test,expect} from "@playwright/test";
import {readFileSync,mkdirSync} from "node:fs";
import {open,revealTimetable,openView} from "./helpers";
test.use({serviceWorkers:"block"});
test("final group codes, clipboard, deletion and complete PNG cards",async({page,context},info)=>{
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  const term=JSON.parse(readFileSync("../data/terms/4051.json","utf8"));
  const base=term.groups[0];
  term.groups=["1916021","1916205","0016100"].map((course,i)=>({...base,code:course+"_01",course,group:"01",name:["برنامه‌سازی وب","طراحی سیستم‌های اطلاعات","آزمایشگاه"][i],units:3,gender:"mixed",notes:"",sessions:[{kind:"lecture",type:"theory",day:i,start:"08:00",end:"09:00",date:null,week:"all",half:null,weekNumber:null,place:i===2?"مجازی":"دانشکده برق و کامپیوتر کلاس 209"}],exams:[]}));
  await page.route("**/data/4051.json",route=>route.fulfill({json:term}));
  await open(page);
  for(const g of term.groups){
    await openView(page,/دروس/);
    await page.getByRole("searchbox").fill(g.course);
    await page.locator(".course-title").click();
    await page.getByRole("button",{name:"گذاشتن در جدول",exact:true}).click();
  }
  await openView(page,/دروس/);
  const codes=page.locator(".enrollment-codes");
  await codes.getByRole("button",{name:"نمایش کدها"}).click();
  await expect(codes.locator("code")).toHaveText(["19160 21","19162 05","00161 00"]);
  await codes.getByRole("button",{name:"کپی همه کدها"}).click();
  expect((await page.evaluate(()=>navigator.clipboard.readText())).replace(/\r\n/g,"\n")).toBe("19160 21\n19162 05\n00161 00");
  await codes.getByRole("button",{name:"کپی کد 0016100",exact:true}).click();
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe("00161 00");
  mkdirSync("../review/enrollment",{recursive:true});
  await codes.screenshot({path:"../review/enrollment/codes-"+info.project.name+".png"});
  const [file]=await Promise.all([page.waitForEvent("download"),page.locator(".plan-calendar button").click()]);
  await file.saveAs("../review/enrollment/schedule-"+info.project.name+".png");
  await page.getByRole("searchbox").fill("1916205");
  await page.getByRole("button",{name:"حذف از برنامه",exact:true}).click();
  await codes.getByRole("button",{name:"نمایش کدها"}).click();
  await expect(codes.locator("code")).toHaveText(["19160 21","00161 00"]);
  await page.reload();
  await expect(page.locator(".course-row > select")).toHaveCount(2);
  expect(await page.locator(".course-row > select").evaluateAll(els=>els.map(e=>(e as HTMLSelectElement).value))).toEqual(["1916021_01","0016100_01"]);
});
