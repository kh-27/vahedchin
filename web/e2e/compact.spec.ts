import { test, expect } from "@playwright/test";
import { open, addFirstCourse, revealTimetable } from "./helpers";

for (const [width, height] of [[360,800],[390,844],[430,932],[768,1024],[1366,768],[1920,1080]] as const) {
  const mobile = width <= 800;
  test(`FR-80: planner at ${width} × ${height}`, async ({page}, info) => {
    test.skip((info.project.name === "phone") !== mobile);
    await page.setViewportSize({width,height});
    await open(page);
    const menu = page.getByRole("button", {name:"مدیریت برنامه"});
    await menu.click();
    await page.locator(".scenario-bar").getByText("جدید", {exact:true}).click();
    await menu.click();
    await expect(page.locator(".scenario-bar option")).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await addFirstCourse(page);
    const dock = page.locator(".planner-actions");
    await page.evaluate(() => { window.scrollTo(0,0); document.querySelector(".course-catalog")!.scrollTop = 0; });
    await page.screenshot({path:info.outputPath("catalog.png"), animations:"disabled"});
    for (const lang of ["en","ar","fa"]) {
      await page.locator(".appearance select").selectOption(lang);
      await expect(page.locator("html")).toHaveAttribute("dir",lang==="en"?"ltr":"rtl");
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await page.locator(".topbar").evaluate(el=>el.clientHeight)).toBeLessThan(72);
      if (mobile) {
        expect(await dock.evaluate(el=>el.clientHeight)).toBeLessThanOrEqual(110);
        expect(await dock.locator(".planner-action-buttons").evaluate(el=>el.clientWidth)).toBeGreaterThan(width-30);
        expect(await dock.evaluate(el=>el.getBoundingClientRect().bottom)).toBeCloseTo(height,0);
      }
      expect(await dock.locator("button:visible").evaluateAll(buttons=>buttons.every(b=>{
        const r=b.getBoundingClientRect();
        return r.left>=0 && r.right<=innerWidth && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }))).toBe(true);
    }
    await revealTimetable(page);
    await expect(page.locator(".browse-board .week")).toBeVisible();
    const blocks = page.locator(".browse-board .block");
    await blocks.last().click();
    await expect(page.locator(".browse-board .week-selection")).toBeVisible();
    await expect(page.locator(".browse-board .block[aria-pressed=true]")).toHaveCount(1);
    await page.screenshot({path:info.outputPath("week.png"), animations:"disabled"});
    if (mobile) {
      await page.locator(".foot").evaluate(el=>el.scrollIntoView({block:"end",behavior:"instant"}));
      expect(await page.locator(".foot").evaluate(el=>el.getBoundingClientRect().bottom)).toBeLessThan((await dock.boundingBox())!.y);
    } else {
      expect((await page.locator(".browse-board").boundingBox())!.width).toBeGreaterThan((await page.locator(".course-library").boundingBox())!.width);
    }
  });
}
