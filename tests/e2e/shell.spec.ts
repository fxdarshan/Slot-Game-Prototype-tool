import { expect, test, type Page } from "@playwright/test";
import { copyFileSync, readFileSync } from "node:fs";

const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
};
const nav = (page: Page, label: string) =>
  page
    .getByRole("navigation", { name: "Setup sections" })
    .getByRole("button", { name: label, exact: true })
    .click();
const idle = (page: Page) =>
  expect(page.getByTestId("spin-button")).toHaveAttribute("aria-label", "Spin", {
    timeout: 60_000,
  });

// A 4×4 red PNG, made without any image library.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEklEQVR4nGP4z8DwnwEKGBAMAFQ7A/38cr8xAAAAAElFTkSuQmCC",
  "base64",
);

test("studio opens with every setup section, the stage and the HUD", async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto("/?nowizard");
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
    await nav(page, label);
    await expect(page.getByRole("heading", { name: label, exact: true })).toBeVisible();
  }
  await expect(page.getByTestId("stage-canvas").locator("canvas")).toBeVisible();
  await expect(page.getByTestId("balance")).toHaveText("1,000.00");
  expect(errors).toEqual([]);
});

test("MVP flow: wizard → edit grid → add symbol → force free spins → export → play the export", async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  const errors = errorsOf(page);
  await page.goto("/?speed=8");
  // Wizard on first run
  await expect(page.getByRole("dialog", { name: /Welcome to MockD/ })).toBeVisible();
  await page.getByTestId("template-classic-5x3-lines").click();
  await page.getByTestId("wizard-next").click();
  await page.getByTestId("wizard-next").click();
  await page.getByTestId("wizard-name").fill("Gold Train test");
  await page.getByTestId("wizard-name").blur();
  await page.getByTestId("wizard-create").click();
  await expect(page.getByTestId("project-name")).toHaveText("Gold Train test");

  // Edit the grid: 5 → 6 reels, and back with undo
  await nav(page, "Grid");
  await page.getByRole("button", { name: "More reels" }).click();
  await expect(page.getByTestId("reels-stepper")).toContainText("6");
  await expect(page.getByTestId("problems")).toHaveText(/All good|note/);
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("reels-stepper")).toContainText("5");

  // Add a symbol
  await nav(page, "Symbols");
  const before = await page.getByTestId("symbol-list").locator("> div").count();
  await page.getByTestId("add-high").click();
  await expect(page.getByTestId("symbol-list").locator("> div")).toHaveCount(before + 1);

  // Force free spins
  await idle(page);
  await page.getByTestId("cheat-freeSpins-force").click();
  await expect(page.getByTestId("stage-status")).toContainText("FREE SPINS", { timeout: 30_000 });
  await idle(page);
  await expect(page.getByText(/spins ·/).first()).toBeVisible();

  // Export, then open the file and force free spins in it
  await page.getByTestId("export").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-html").click(),
  ]);
  const file = await download.path();
  const html = readFileSync(file!, "utf8");
  expect(html).toContain("Gold Train test");
  copyFileSync(file!, `${file}.html`);
  const player = await context.newPage();
  const playerErrors = errorsOf(player);
  await player.goto(`file://${file}.html`);
  await expect(player).toHaveTitle("Gold Train test · MockD");
  await player.locator("[data-force=freeSpins]").click();
  await expect(player.locator("#status")).toContainText("FREE SPINS", { timeout: 30_000 });
  expect(playerErrors).toEqual([]);
  expect(errors).toEqual([]);
});

test("tumble template cascades, near miss and big-win cheats run, art can be dropped in", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors = errorsOf(page);
  await page.goto("/?speed=8");
  await page.getByTestId("template-tumble-6x5").click();
  await page.getByTestId("wizard-next").click();
  await page.getByTestId("wizard-next").click();
  await page.getByTestId("wizard-create").click();
  await idle(page);
  for (let i = 0; i < 25; i++) {
    await page.getByTestId("spin-button").click();
    await idle(page);
    if (
      await page
        .getByTestId("timeline")
        .getByText(/Tumbles ×/)
        .count()
    )
      break;
  }
  await expect(page.getByTestId("timeline").getByText(/Tumbles ×/)).toBeVisible();
  await page.getByTestId("cheat-near-miss").click();
  await idle(page);
  await expect(page.getByTestId("timeline").getByText(/anticipation/)).toBeVisible();
  await page.getByTestId("cheat-big-win").click();
  await idle(page);
  expect(Number(await page.getByTestId("win").textContent())).toBeGreaterThanOrEqual(10);

  await nav(page, "Assets");
  await page
    .getByRole("button", { name: "Image for sym.H1" })
    .locator("input[type=file]")
    .setInputFiles({ name: "h1.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("img", { name: "sym.H1 art" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("work is autosaved in the browser and .slotproj files round-trip", async ({ page }) => {
  await page.goto("/?speed=8");
  await page.getByTestId("wizard-next").click();
  await page.getByTestId("wizard-next").click();
  await page.getByTestId("wizard-create").click();
  await nav(page, "Basics");
  await page.getByTestId("game-name").fill("Autosave check");
  await page.getByTestId("game-name").press("Enter");
  await expect(page.getByTestId("save-state")).toHaveText("Saved in this browser", {
    timeout: 10_000,
  });
  await page.reload();
  await expect(page.getByTestId("project-name")).toHaveText("Autosave check");

  await page.getByTestId("project-menu").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("save-file").click(),
  ]);
  const path = await download.path();
  await nav(page, "Basics");
  await page.getByTestId("game-name").fill("Changed");
  await page.getByTestId("game-name").press("Enter");
  await page.getByTestId("project-menu").click();
  await expect(page.getByTestId("project-name")).toHaveText("Changed");
  await page.getByTestId("open-file").setInputFiles(path!);
  await expect(page.getByTestId("project-name")).toHaveText("Autosave check");
});
