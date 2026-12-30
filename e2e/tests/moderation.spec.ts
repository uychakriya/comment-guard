import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const QUESTION = "how much is the white dress? do you have size M?";
const PRAISE = "love this dress 😍";
const SPAM = "Check out my channel for free followers!!!";
const INSULT = "you are so stupid, nobody wants you here";

async function postExample(page: Page, button: string, text: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  await expect(page.getByLabel("Your comment")).toHaveValue(text);
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.locator("blockquote")).toHaveText(text);
}

// One long test, because the inbox depends on the comments posted before it.
test("demo post hides bad comments and the admin reviews them", async ({ page }) => {
  const thread = page.locator(".thread");
  const outcome = page.locator(".outcome");
  const queue = page.locator(".queue li");

  await test.step("post four comments", async () => {
    await page.goto("/demo");
    await expect(page.getByText("No Page connected")).toBeVisible(); // proves Facebook is off
    await expect(page.getByRole("heading", { name: "0 public comments" })).toBeVisible();

    await postExample(page, "A question", QUESTION);
    await expect(outcome).toContainText("Shown to everyone. Intent: question");
    await postExample(page, "Praise", PRAISE);
    await expect(outcome).toContainText("Shown to everyone. Intent: praise");
    await postExample(page, "Spam", SPAM);
    await expect(outcome).toContainText("Hidden from the public");
    await postExample(page, "An insult", INSULT);
    await expect(outcome).toContainText("Hidden from the public");

    await expect(page.getByRole("heading", { name: "2 public comments" })).toBeVisible();
    await expect(thread).toContainText(QUESTION);
    await expect(thread).toContainText(PRAISE);
    await expect(thread).not.toContainText(SPAM);
    await expect(thread).not.toContainText(INSULT);
    await expect(thread).toContainText("Just now");
    await page.getByRole("button", { name: "Like", exact: true }).click();
    await page.screenshot({ path: "test-results/post.png", fullPage: true });
    await page.setViewportSize({ width: 375, height: 760 });
    await page.screenshot({ path: "test-results/post-phone.png" });
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  await test.step("Enter sends a comment, Shift+Enter starts a new line", async () => {
    const box = page.getByLabel("Your comment");
    await box.fill("love the yellow one");
    await box.press("Shift+Enter");
    await expect(box).toHaveValue("love the yellow one\n");
    await box.press("Enter");
    await expect(page.locator("blockquote")).toHaveText("love the yellow one");
    await expect(page.getByRole("heading", { name: "3 public comments" })).toBeVisible();
  });

  await test.step("review the insult and the spam", async () => {
    // The two inboxes stay folded away until Inbox is clicked.
    const demoInbox = page.getByRole("link", { name: /^Demo inbox/ });
    const menu = page.getByRole("navigation").getByRole("button", { name: /^Inbox/ });
    await expect(demoInbox).toBeHidden();
    await expect(menu).toContainText("2 to review");
    await page.screenshot({ path: "test-results/menu-closed.png" });
    await menu.click();
    await demoInbox.click();
    await menu.click();
    await expect(demoInbox).toBeHidden();
    await menu.click();
    await expect(demoInbox).toBeVisible();
    await page.screenshot({ path: "test-results/menu-open.png" });
    await expect(queue).toHaveCount(2);
    await queue.filter({ hasText: INSULT }).getByRole("button", { name: "Keep hidden" }).click();
    await expect(queue).toHaveCount(1);
    await queue.filter({ hasText: SPAM }).getByRole("button", { name: "Show it again" }).click();
    await expect(page.getByText("Nothing to review.")).toBeVisible();
  });

  await test.step("answer the question", async () => {
    await page.getByRole("button", { name: /Needs a reply/ }).click();
    await expect(queue).toHaveCount(1);
    await expect(queue).toContainText(QUESTION);
    await queue.getByRole("button", { name: "Mark as answered" }).click();
    await expect(page.getByText("No open questions, orders or complaints.")).toBeVisible();
  });

  await test.step("the public sees the admin's decisions", async () => {
    await page.getByRole("link", { name: "Demo post", exact: true }).first().click();
    await expect(page.getByRole("heading", { name: "4 public comments" })).toBeVisible();
    await expect(thread).toContainText(SPAM);
    await expect(thread).not.toContainText(INSULT);
  });
});
