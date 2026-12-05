import { expect, test, type Page } from "@playwright/test";

const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
};

test("studio opens with every setup section, the stage and the HUD", async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto("/");
  await expect(page.getByText("MockD", { exact: true })).toBeVisible();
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
    await page
      .getByRole("navigation", { name: "Setup sections" })
      .getByRole("button", { name: label, exact: true })
      .click();
    await expect(page.getByRole("heading", { name: label, exact: true })).toBeVisible();
  }
  await expect(page.getByTestId("stage-canvas").locator("canvas")).toBeVisible();
  await expect(page.getByTestId("balance")).toHaveText("1,000.00");
  expect(errors).toEqual([]);
});

test("a spin takes the bet, shows a seed and fills the timeline; replay keeps the balance", async ({
  page,
}) => {
  const errors = errorsOf(page);
  await page.goto("/?speed=8");
  const spin = page.getByTestId("spin-button");
  await expect(spin).toBeEnabled();
  await spin.click();
  await expect(page.getByTestId("timeline")).toBeVisible();
  await expect(spin).toHaveAttribute("aria-label", "Spin", { timeout: 10_000 });
  const seed = await page.getByTestId("last-seed").textContent();
  const balance = await page.getByTestId("balance").textContent();
  expect(Number(balance!.replace(/,/g, ""))).toBeGreaterThanOrEqual(999);

  await page.getByRole("button", { name: "Replay last spin" }).click();
  await expect(page.getByRole("button", { name: "Replay last spin" })).toBeEnabled({
    timeout: 10_000,
  });
  await expect(page.getByTestId("last-seed")).toHaveText(seed!);
  await expect(page.getByTestId("balance")).toHaveText(balance!);
  expect(errors).toEqual([]);
});

test("auto-spin runs 100 spins on each template with no errors", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = errorsOf(page);
  await page.goto("/?speed=40");
  for (const template of ["classic-5x3-lines", "ways-243"]) {
    await page.locator("#template").selectOption(template);
    await expect(page.getByTestId("spin-button")).toBeEnabled();
    await page.getByTestId("auto-button").click();
    await expect
      .poll(async () => Number(await page.getByTestId("spin-count").textContent()), {
        timeout: 200_000,
        intervals: [1000],
      })
      .toBeGreaterThanOrEqual(100);
    await page.getByTestId("auto-button").click();
    await expect(page.locator("#template")).toBeEnabled({ timeout: 10_000 });
  }
  expect(errors).toEqual([]);
});
