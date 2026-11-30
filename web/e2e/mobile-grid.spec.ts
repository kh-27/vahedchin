import {test,expect} from "@playwright/test";
import {open,addFirstCourse,tab} from "./helpers";
test("weekly grid fits phone width and opens class details",async({page},info)=>{
 await open(page);
 await addFirstCourse(page);
 await tab(page,/برنامه/).click();
 const week=page.locator(".week");
 if(info.project.name==="phone"){
   const size=await week.evaluate(el=>({width:el.getBoundingClientRect().width,screen:innerWidth,scroll:el.parentElement!.scrollWidth,client:el.parentElement!.clientWidth,height:el.getBoundingClientRect().height}));
   expect(size.width).toBeLessThan(size.screen);
   expect(size.scroll).toBeLessThanOrEqual(size.client+1);
   expect(size.height).toBeLessThan(500);
 }
 await week.locator(".block").first().click();
 await expect(page.locator(".week-selection")).toBeVisible();
 await expect(page.locator(".week-selection p")).not.toBeEmpty();
 await page.locator(".week-selection button").click();
 await expect(page.locator(".week-selection")).toHaveCount(0);
});
