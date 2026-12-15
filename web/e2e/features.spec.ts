import { expect, test } from "@playwright/test";
import { open, openView, revealTimetable } from "./helpers";

test("manual activities persist and settings expose final semester and instructor choices", async ({ page }) => {
  await open(page);
  await openView(page, /برنامه/);
  await page.getByRole("button",{name:"اقدامات بیشتر"}).click();
  await page.getByRole("button", { name: "افزودن فعالیت دستی", exact: true }).click();
  await page.getByLabel("عنوان", { exact: true }).fill("حل تمرین شخصی");
  await page.getByRole("button", { name: "افزودن", exact: true }).click();
  await revealTimetable(page);
  await expect(page.locator(".browse-board .week")).toContainText("حل تمرین شخصی");
  await page.reload();
  await openView(page, /برنامه/);
  await revealTimetable(page);
  await expect(page.locator(".browse-board .week")).toContainText("حل تمرین شخصی");
  await openView(page, /تنظیمات/);
  await page.getByLabel("اجازه تداخل کلاس‌ها در چیدمان خودکار").check();
  await expect(page.getByRole("combobox", { name: "استاد ترجیحی", exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "استادانی که نمی‌خواهم", exact: true })).toBeVisible();
  await page.reload();
  await openView(page, /تنظیمات/);
  await expect(page.getByLabel("اجازه تداخل کلاس‌ها در چیدمان خودکار")).toBeChecked();
});

test("directory displays sourced contacts", async ({ page }) => {
  await open(page);
  await expect(page.locator("nav.tabs")).toHaveCount(0);
  await page.locator(".directory-access > summary").click();
  await expect(page.getByRole("heading", { name: "دفتر تلفن ۱۱۸ دانشگاه" })).toBeVisible();
  await expect(page.locator("article.card").first()).toBeVisible();
});


test("excellent standing resets an old manual cap and allows 24 credits", async ({ page }) => {
  await open(page);
  await openView(page, /تنظیمات/);
  await page.getByLabel("سقف دستی").fill("۲۰");
  await page.getByLabel("یا معدل ترم قبل").fill("۱۵");
  await page.getByRole("radio", { name: /معدل الف/ }).check();
  await expect(page.getByLabel("سقف دستی")).toHaveValue("");
  await expect(page.getByLabel("یا معدل ترم قبل")).toHaveValue("");
  await expect(page.getByText("واحد مجاز: ۱۲–۲۴")).toBeVisible();
  await page.reload();
  await openView(page, /تنظیمات/);
  await expect(page.getByRole("radio", { name: /معدل الف/ })).toBeChecked();
  await expect(page.getByText("واحد مجاز: ۱۲–۲۴")).toBeVisible();
});
