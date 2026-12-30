import { expect, test } from "./fixtures";

const EXAMPLES = [
  { text: "My order #402 arrived broken, I need a refund.", verdict: "Safe", intent: "Order or refund issue" },
  { text: "Check out my channel for free followers!!! 🔥🔥", verdict: "Spam" },
  { text: "you are so stupid, nobody wants you here", verdict: "Toxic" },
  { text: "love this song, the singer did so well 😍", verdict: "Safe", intent: "Praise" },
  { text: "ឯងជាមនុស្សល្ងង់ មិនគួរនៅទីនេះទេ។", verdict: "Toxic", khmer: true },
];

test("every example gets the expected verdict", async ({ page }) => {
  await page.goto("/");
  for (const { text, verdict, intent, khmer } of EXAMPLES) {
    await test.step(text, async () => {
      await page.locator(".examples").getByRole("button", { name: text }).click();
      const language = khmer ? "Khmer and other languages" : "English";
      await expect(page.getByRole("radio", { name: language })).toBeChecked();
      await page.getByRole("button", { name: "Analyze", exact: true }).click();
      await expect(page.locator(".result blockquote")).toHaveText(text);
      await expect(page.locator(".result .outcome .verdict").first()).toHaveText(verdict);
      if (intent) await expect(page.locator(".outcome.intent .verdict")).toHaveText(intent);
      await expect(page.getByRole("heading", { name: "All scores" })).toBeVisible();
    });
  }
  await expect(page.locator(".recent li")).toHaveCount(EXAMPLES.length);
});

// The AI gets these wrong, and the demo shows that on purpose.
// A failure here means the models changed, so the demo script needs an update.
test("known mistakes are still the ones in the demo script", async ({ page }) => {
  await page.goto("/");
  for (const [text, verdict] of [
    ["That guitar solo was sick, you totally killed it!", "Toxic"],
    ["Earn $500 d@ily working fr0m h0me, DM me.", "Safe"],
    ["Wow, thanks for doing literally nothing all day.", "Safe"],
  ]) {
    await page.getByLabel("Facebook comment").fill(text);
    await page.getByRole("button", { name: "Analyze", exact: true }).click();
    await expect(page.locator(".result blockquote")).toHaveText(text);
    await expect(page.locator(".result .outcome .verdict").first()).toHaveText(verdict);
  }
});

test("short accusations are flagged, questions and real complaints are not", async ({ page }) => {
  await page.goto("/");
  for (const [text, verdict] of [
    ["Scammer", "Scam"],
    ["Scam 🔥", "Scam"],
    ["it just the fake", "Scam"],
    ["is this a scam?", "Safe"],
    ["I got scammed by this shop, I want a refund", "Safe"],
  ]) {
    await page.getByLabel("Facebook comment").fill(text);
    await page.getByRole("button", { name: "Analyze", exact: true }).click();
    await expect(page.locator(".result blockquote")).toHaveText(text);
    await expect(page.locator(".result .outcome .verdict").first()).toHaveText(verdict);
  }
});

test("an empty comment cannot be sent", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Facebook comment").fill("   ");
  await expect(page.getByRole("button", { name: "Analyze", exact: true })).toBeDisabled();
});
