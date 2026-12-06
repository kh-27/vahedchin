import { expect, type Page } from "@playwright/test";

export async function open(page: Page) {
  await page.goto("./");
  await page.getByRole("button", { name: "ورود به برنامه" }).click();
  await expect(page.getByRole("heading", { name: "واحدچین" })).toBeVisible();
  await expect(page.getByText("داده گلستان:")).toBeVisible();
}

/** Picked group codes as stored in IndexedDB (FR-44). */
export const storedPicks = () =>
  new Promise<string[]>((resolve) => {
    const req = indexedDB.open("vahedchin", 1);
    req.onsuccess = () => {
      const get = req.result.transaction("state").objectStore("state").get("app");
      get.onsuccess = () => resolve(Object.values((get.result?.scenarios?.[0]?.picks ?? {}) as Record<string, string>));
      get.onerror = () => resolve([]);
    };
    req.onerror = () => resolve([]);
  });

export async function openView(page: Page, name: RegExp) {
  if (name.test("تنظیمات")) {
    if (!await page.getByRole("dialog").isVisible()) await page.getByRole("button", {name: "تنظیمات", exact:true}).click();
    return;
  }
  if (await page.getByRole("dialog").isVisible()) await page.getByRole("button",{name:"بستن",exact:true}).click();
  const details = page.locator(".workspace-more");
  const isOpen = await details.getAttribute("open") !== null;
  if (name.test("برنامه") && !isOpen) await details.locator(":scope > summary").click();
  if (name.test("دروس") && isOpen) await details.locator(":scope > summary").click();
}
export const arrange = (page: Page) => page.locator(".course-library").getByRole("button", { name: "چیدن خودکار" });

export async function revealTimetable(page: Page) {
  const toggle = page.locator(".mobile-board-toggle");
  await expect(toggle).toBeAttached();
  if (await toggle.isVisible() && await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
}

/** Pick the first faculty and its first department/level, add its first course that has weekly classes. */
export async function addFirstCourse(page: Page): Promise<string> {
  await openView(page, /دروس/);
  await page.getByLabel("دانشکده").selectOption({ index: 1 });
  await page.getByLabel("گروه آموزشی و مقطع").selectOption({ index: 1 });
  const cards = page.locator("li.course");
  await expect(cards.first()).toBeVisible();
  const n = await cards.count();
  for (let i = 0; i < n; i++) {
    const card = cards.nth(i);
    await card.locator(".course-title").click();
    const withTimes = card.locator(".groups > li").filter({ hasNotText: "بدون ساعت هفتگی" });
    if ((await withTimes.count()) > 0) {
      const name = (await card.locator(".course-name").textContent()) ?? "";
      await card.getByRole("button", { name: "افزودن" }).click();
      await withTimes.first().getByRole("button", { name: "گذاشتن در جدول" }).click();
      return name;
    }
    await card.locator(".course-title").click();
  }
  throw new Error("no course with weekly classes in the first department");
}
