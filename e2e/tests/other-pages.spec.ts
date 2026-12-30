import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "./fixtures";

const SAMPLES = fileURLToPath(new URL("../../samples/intent_test_comments.csv", import.meta.url));

test("check many: analyze, filter and download", async ({ page }) => {
  await page.goto("/many");
  await page.getByRole("button", { name: "Use sample comments" }).click();
  await page.getByRole("button", { name: "Analyze 6 comments" }).click();
  await expect(page.getByRole("button", { name: "Download CSV" })).toBeVisible();

  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(6);
  await page.getByRole("button", { name: "Toxic (1)" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("you are so stupid");
  await page.getByRole("button", { name: "Spam (2)" }).click();
  await expect(rows).toHaveCount(2);

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe("comments_scored.csv");
  const csv = await readFile(await file.path(), "utf8");
  expect(csv.trim().split("\r\n")).toHaveLength(7); // header + 6 comments
});

test("check many: upload a CSV", async ({ page }) => {
  await page.goto("/many");
  await page.locator("#csv").setInputFiles(SAMPLES);
  await expect(page.getByRole("button", { name: "Analyze 60 comments" })).toBeEnabled();
  await page.getByRole("checkbox", { name: /Detect intent/ }).uncheck();
  await page.getByRole("button", { name: "Analyze 60 comments" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(60);
});

test("results page shows the saved scores", async ({ page }) => {
  await page.goto("/results");
  await expect(page.locator(".headline .toxic strong")).toHaveText("0.66");
  await expect(page.locator(".headline .spam strong")).toHaveText("0.96");
  await expect(page.locator(".headline .intent strong")).toHaveText("0.80");
});

test("a clear message appears when the backend is off", async ({ page }) => {
  await page.route("http://localhost:8000/**", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByText("Backend is off")).toBeVisible();
  await page.getByLabel("Facebook comment").fill("hello");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(page.locator(".result .error")).toContainText("The backend is not running");
});

test("the side menu closes to icons, stays closed, and opens again", async ({ page }) => {
  const menu = page.locator("header");
  const width = async () => Math.round((await menu.boundingBox())?.width ?? 0);
  await page.goto("/results");
  await expect.poll(width).toBe(248);
  await page.getByRole("button", { name: "Close the menu" }).click();
  await expect.poll(width).toBe(76);
  await page.screenshot({ path: "test-results/drawer-closed.png" });

  await page.reload();
  await expect.poll(width).toBe(76);
  await page.getByRole("link", { name: "Check many" }).click(); // the icons still work
  await expect(page.getByRole("heading", { name: "Check many comments" })).toBeVisible();

  await page.setViewportSize({ width: 375, height: 760 }); // phones keep their bottom menu
  await expect(page.getByRole("link", { name: /^Demo inbox/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open the menu" })).toBeHidden();
  await page.screenshot({ path: "test-results/drawer-phone.png" });
  await page.setViewportSize({ width: 1280, height: 720 });

  // Inbox has two pages, so its icon opens the drawer to show them.
  await page.getByRole("navigation").getByRole("button", { name: /^Inbox/ }).click();
  await expect.poll(width).toBe(248);
  await expect(page.getByRole("link", { name: /^Demo inbox/ })).toBeVisible();
  await page.screenshot({ path: "test-results/drawer-open.png" });
});
