import { expect, test } from "@playwright/test";
import { addFirstCourse, arrange, open, openView } from "./helpers";

test("all settings stay functional, persist and fit both themes", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await open(page);
  await openView(page, /تنظیمات/);
  const panel = page.getByRole("dialog");
  await expect(page.getByText("واحد مجاز: ۱۲–۲۰")).toBeVisible();
  await page.getByRole("radio", { name: /مشروط/ }).check();
  await expect(page.getByText("واحد مجاز: ۱۲–۱۶")).toBeVisible();
  await page.getByRole("radio", { name: /معدل الف/ }).check();
  await expect(page.getByText("واحد مجاز: ۱۲–۲۴")).toBeVisible();
  await page.getByRole("radio", { name: /^عادی/ }).check();
  await expect(page.getByText("واحد مجاز: ۱۲–۲۰")).toBeVisible();
  await page.getByLabel("یا معدل ترم قبل").fill("۱۷٫۵");
  await expect(page.getByRole("radio", { name: /معدل الف/ })).toBeChecked();
  await expect(page.getByText("واحد مجاز: ۱۲–۲۴")).toBeVisible();
  await page.getByLabel("کف دستی").fill("0");
  await page.getByLabel("سقف دستی").fill("22");
  await expect(page.getByText("واحد مجاز: ۰–۲۲")).toBeVisible();
  for (const name of ["خواهران", "برادران", "نمایش همه گروه‌ها"]) {
    await page.getByRole("radio", { name, exact: true }).check();
    await expect(page.getByRole("radio", { name, exact: true })).toBeChecked();
  }
  const overlap = page.getByLabel("اجازه تداخل کلاس‌ها در چیدمان خودکار");
  await overlap.check();
  await expect(panel.locator(".settings-state")).toHaveText("فعال");
  await overlap.uncheck();
  await expect(panel.locator(".settings-state")).toHaveText("غیرفعال");
  await overlap.check();
  const preferred = page.getByRole("combobox", {name: "استاد ترجیحی", exact: true });
  const excluded = page.getByRole("combobox", {name: "استادانی که نمی‌خواهم", exact: true });
  const teacher1 = (await preferred.locator("option").nth(1).textContent())!;
  const teacher2 = (await excluded.locator("option").nth(2).textContent())!;
  await preferred.selectOption(teacher1);
  await excluded.selectOption(teacher2);
  await page.getByLabel("روز", { exact: true }).selectOption("4");
  await page.getByLabel("از ساعت", { exact: true }).fill("13:00");
  await page.getByLabel("تا ساعت", { exact: true }).fill("15:00");
  await panel.getByRole("button", { name: "افزودن", exact: true }).click();
  await expect(panel.getByText(/چهارشنبه ۱۳:۰۰/)).toBeVisible();
  const sliders = panel.locator('input[type="range"]');
  for (let i = 0; i < 8; i++) {
    await sliders.nth(i).focus();
    await sliders.nth(i).press("Home");
    for (let step = 0; step < i + 1; step++) await sliders.nth(i).press("ArrowUp");
  }
  const values = await sliders.evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));
  expect(values).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
  await page.getByLabel("ساعت «صبح زود» (کلاس قبل از این ساعت جریمه می‌شود)").fill("09:30");
  await page.getByLabel("اگر دو امتحان کمتر از این تعداد روز فاصله داشتند هشدار بده (خالی: خاموش)").fill("3");
  await page.reload();
  await openView(page, /تنظیمات/);
  await expect(page.getByText("واحد مجاز: ۰–۲۲")).toBeVisible();
  await expect(overlap).toBeChecked();
  await expect(panel.getByRole("button", { name: `${teacher1} ×`, exact: true })).toBeVisible();
  await expect(panel.getByRole("button", { name: `${teacher2} ×`, exact: true })).toBeVisible();
  await expect(panel.getByText(/چهارشنبه ۱۳:۰۰/)).toBeVisible();
  expect(await sliders.evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value))).toEqual(values);
  await expect(page.getByLabel("ساعت «صبح زود» (کلاس قبل از این ساعت جریمه می‌شود)")).toHaveValue("09:30");
  await expect(page.getByLabel("اگر دو امتحان کمتر از این تعداد روز فاصله داشتند هشدار بده (خالی: خاموش)")).toHaveValue("۳");
  await panel.getByRole("button", { name: `${teacher1} ×`, exact: true }).click();
  await panel.getByRole("button", { name: `${teacher2} ×`, exact: true }).click();
  await panel.getByRole("button", { name: "حذف", exact: true }).click();
  await expect(panel.getByText(/چهارشنبه ۱۳:۰۰/)).toHaveCount(0);
  for (const theme of ["light", "dark"]) {
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    await panel.evaluate(element => element.scrollTop = 0);
    await panel.screenshot({ path: info.outputPath(`settings-${theme}.png`), animations: "disabled" });
    const sizes = await panel.evaluate(element => ({ scroll: element.scrollWidth, client: element.clientWidth }));
    expect(sizes.scroll).toBeLessThanOrEqual(sizes.client + 1);
  }
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("button", { name: "تنظیمات", exact: true })).toBeFocused();
  expect(errors).toEqual([]);
});

test("invalid limits keep an existing timetable intact and can be corrected", async ({ page }) => {
  await open(page);
  await addFirstCourse(page);
  await openView(page, /برنامه/);
  await openView(page, /تنظیمات/);
  await page.getByLabel("سقف دستی").fill("5");
  await expect(page.getByRole("dialog").getByText("مقادیر واحد نامعتبر است.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "بستن", exact: true }).click();
  await expect(page.locator(".plan-calendar")).toBeVisible();
  await arrange(page).click();
  await expect(page.getByText(/کف و سقف واحد در تنظیمات معتبر نیست/)).toBeVisible();
  await expect(page.locator(".board-selected > div")).toHaveCount(1);
  await openView(page, /تنظیمات/);
  await page.getByLabel("سقف دستی").fill("24");
  await expect(page.getByText("واحد مجاز: ۱۲–۲۴")).toBeVisible();
});
