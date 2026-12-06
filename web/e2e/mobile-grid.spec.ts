import {test,expect} from "@playwright/test";
import {open,addFirstCourse,openView,revealTimetable} from "./helpers";
test("weekly grid fits phone width and opens class details",async({page},info)=>{
 await open(page);
 await addFirstCourse(page);
 await openView(page, /برنامه/);
 await revealTimetable(page);
 const week=page.locator(".browse-board .week");
 if(info.project.name==="phone"){
   const size=await week.evaluate(el=>({width:el.getBoundingClientRect().width,screen:innerWidth,scroll:el.parentElement!.scrollWidth,client:el.parentElement!.clientWidth,height:el.getBoundingClientRect().height}));
   expect(size.width).toBeLessThan(size.screen);
   expect(size.scroll).toBeLessThanOrEqual(size.client+1);
   expect(size.height).toBeLessThan(500);
   await expect.poll(() => week.evaluate(el => {
     const bounds=el.getBoundingClientRect();
     return bounds.top>=0 && bounds.bottom<=innerHeight-65;
   })).toBe(true);
 }
 await week.locator(".block").first().click();
 await expect(page.locator(".browse-board .week-selection")).toBeVisible();
 await expect(page.locator(".browse-board .week-selection p")).not.toBeEmpty();
 await page.locator(".browse-board .week-selection button").click();
 await expect(page.locator(".browse-board .week-selection")).toHaveCount(0);
});
