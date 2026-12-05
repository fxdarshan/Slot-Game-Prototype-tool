import { expect, test } from "@playwright/test";

test("studio shell opens with all setup sections and the stage", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Slot Prototype Studio")).toBeVisible();
  for (const label of [
    "Basics",
    "Grid",
    "Symbols",
    "Paytable",
    "Maths",
    "Spin",
    "Features",
    "Look",
    "Assets",
  ]) {
    await expect(page.getByRole("button", { name: label, exact: true })).toBeVisible();
  }
  await expect(page.getByTestId("stage")).toBeVisible();

  await page.getByRole("button", { name: "Symbols", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Symbols" })).toBeVisible();
});
