import {test,expect} from "@playwright/test";
import {addFirstCourse,open} from "./helpers";
test.use({serviceWorkers:"block"});

test("FR-44/79: interrupted IndexedDB writes recover the last visible selection after immediate reload",async({page})=>{
  await page.addInitScript(()=>{
    IDBObjectStore.prototype.put=function(){throw new Error("Simulated interrupted write");};
  });
  await open(page);
  const name=await addFirstCourse(page);
  const selected=await page.locator(".course-row > select").inputValue();
  await expect(page.locator(".board-selected")).toContainText(name);
  await page.reload();
  await expect(page.locator(".course-row")).toHaveCount(1);
  await expect(page.locator(".course-row > select")).toHaveValue(selected);
  await expect(page.locator(".board-selected")).toContainText(name);
});
