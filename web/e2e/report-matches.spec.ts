import { test, expect } from "@playwright/test";
import { open, openView } from "./helpers";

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
  await expect(page.locator(".match-counts")).toContainText("۱ گروه منطبق× ۱ گروه نامنطبق");
  await page.getByText(/کدهای موجود در گزارش که/).click();
  await expect(page.locator(".report-preview").filter({ hasText: "۹۹۹۹۹۹۹_۹۹" })).toContainText("۹۹۹۹۹۹۹_۹۹");
  await openView(page, /تنظیمات/);
  await page.getByLabel("کف دستی").fill("0");
  await openView(page, /دروس/);
  await expect(page.locator(".match-counts")).toContainText("۱ گروه نامنطبق");
  await page.getByRole("button", { name: "افزودن", exact: true }).first().click();
  await page.locator("section").getByRole("button", { name: "چیدن خودکار", exact: true }).click();
  await expect(page.locator(".workspace-results")).toBeVisible();
  await expect(page.getByText(/ترکیب معتبر/).first()).toBeVisible();
  await page.reload();
  await openView(page, /دروس/);
  await expect(page.locator(".match-counts")).toContainText("۱ گروه منطبق× ۱ گروه نامنطبق");
  await page.getByRole("button",{name:"مدیریت گزارش"}).click();
  await page.getByRole("button", { name: "حذف گزارش" }).click();
  await expect(page.locator(".match-counts")).toHaveCount(0);
});

