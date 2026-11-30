import { test, expect } from "@playwright/test";
import { open, tab } from "./helpers";

test("report match details persist and generation starts from course browsing", async ({ page }) => {
  await open(page);
  const catalog = await (await page.request.get("./data/index.json")).json();
  const term = await (await page.request.get("./data/" + catalog.terms[0].file)).json();
  const group = term.groups[0];
  const missing = "9999999_99";
  await page.getByText("ورود با متن کپی‌شدهٔ گزارش", { exact: true }).click();
  await page.locator("textarea").fill(group.code + "\n" + missing);
  await page.getByRole("button", { name: "بررسی کدها" }).click();
  await page.getByRole("button", { name: "تأیید و نمایش درس‌ها" }).click();
  await expect(page.getByText(/تطبیق با دادهٔ ترم/)).toContainText("۱ گروه موجود، ۱ گروه ناموجود");
  await page.getByText(/کدهای موجود در گزارش که/).click();
  await expect(page.locator(".report-preview").filter({ hasText: "۹۹۹۹۹۹۹_۹۹" })).toContainText("۹۹۹۹۹۹۹_۹۹");
  await tab(page, /تنظیمات/).click();
  await page.getByLabel("کف دستی").fill("0");
  await tab(page, /دروس/).click();
  await expect(page.getByText(/تطبیق با دادهٔ ترم/)).toContainText("۱ گروه ناموجود");
  await page.getByRole("button", { name: "افزودن", exact: true }).first().click();
  await page.locator("section").getByRole("button", { name: "چیدن خودکار", exact: true }).click();
  await expect(page.locator("nav").getByRole("button", { name: /چیدن خودکار/ })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(/ترکیب معتبر/).first()).toBeVisible();
  await page.reload();
  await tab(page, /دروس/).click();
  await expect(page.getByText(/تطبیق با دادهٔ ترم/)).toContainText("۱ گروه موجود، ۱ گروه ناموجود");
  await page.getByRole("button", { name: "حذف فیلتر" }).click();
  await expect(page.getByText(/تطبیق با دادهٔ ترم/)).toHaveCount(0);
});

