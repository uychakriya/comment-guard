import { expect, test } from "./fixtures";

test("only the post with the pasted caption is scanned", async ({ page, request }) => {
  await page.route("http://localhost:8000/**", (route) =>
    route.continue({ url: route.request().url().replace(":8000", ":8102") }),
  );
  const hidden = async () => (await request.get("http://localhost:8101/hidden")).json();
  const all = page.getByRole("button", { name: /All comments/ });
  const caption = page.getByLabel("Caption of the Facebook post to scan");
  const scan = page.getByRole("button", { name: "Scan this post" });

  await test.step("nothing is scanned before a post is chosen", async () => {
    await page.goto("/inbox");
    await expect(page.getByText("No post chosen")).toBeVisible();
    await expect(all).toContainText("0");
    await expect(scan).toBeDisabled();
    expect(await hidden()).toEqual([]);
  });

  await test.step("a wrong or unclear caption is refused", async () => {
    await caption.fill("a post that does not exist");
    await scan.click();
    await expect(page.getByText("No post with this caption was found")).toBeVisible();
    await caption.fill("TEST POST:  ");
    await scan.click();
    await expect(page.getByText("2 posts contain this text")).toBeVisible();
  });

  await test.step("the chosen post is scanned, and the other one is not", async () => {
    await caption.fill("test post: new summer dresses!   Sizes S to XL.");
    await scan.click();
    await expect(page.getByText("2 comments found.")).toBeVisible();
    await expect(all).toContainText("2");
    await expect(page.locator(".queue li")).toContainText("you are so stupid");
    await page.screenshot({ path: "test-results/scanning.png" });
    expect(await hidden()).toEqual(["c2"]);
  });

  await test.step("stop empties the inbox, and the other post has its own count", async () => {
    await page.getByRole("button", { name: "Stop scanning" }).click();
    await expect(caption).toBeVisible();
    await expect(all).toContainText("0");
    await caption.fill("Which colour do you like more?");
    await scan.click();
    await expect(page.getByText("1 comment found.")).toBeVisible();
    await expect(all).toContainText("1");
    expect(await hidden()).toEqual(["c2", "c3"]);
  });

  await test.step("the first post comes back with its comments, without checking them twice", async () => {
    await page.getByRole("button", { name: "Stop scanning" }).click();
    await caption.fill("New summer dresses!");
    await scan.click();
    await expect(page.getByText("2 comments found.")).toBeVisible();
    await expect(all).toContainText("2");
    expect(await hidden()).toEqual(["c2", "c3"]);
  });
});

test("the demo inbox works without a caption, and stays apart from Facebook", async ({ page, context }) => {
  await context.route("http://localhost:8000/**", (route) =>
    route.continue({ url: route.request().url().replace(":8000", ":8102") }),
  );
  const tile = (name: RegExp) => page.getByRole("button", { name });
  await page.goto("/inbox/demo");
  await expect(page.getByRole("heading", { name: "Demo inbox" })).toBeVisible();
  await expect(tile(/All comments/)).toContainText("0");
  await expect(page.getByLabel("Caption of the Facebook post to scan")).toHaveCount(0);

  // A customer comments in another tab, while the inbox stays open.
  const customer = await context.newPage();
  await customer.goto("/demo");
  await expect(customer.locator(".post-text")).toContainText("New blouses just arrived!");
  for (const example of ["A question", "Spam", "An insult"]) {
    await customer.getByRole("button", { name: example, exact: true }).click();
    await customer.getByRole("button", { name: "Post comment" }).click();
    await expect(customer.locator(".outcome")).toBeVisible();
  }
  await expect(customer.getByRole("heading", { name: "1 public comment" })).toBeVisible();

  await expect(tile(/All comments/)).toContainText("3");
  await expect(tile(/Needs review/)).toContainText("2");
  await expect(tile(/Needs a reply/)).toContainText("1");
  await expect(tile(/Hidden/)).toContainText("2");
  await expect(page.getByRole("link", { name: /^Demo inbox/ })).toContainText("2 to review");
  await page.screenshot({ path: "test-results/demo-inbox.png" });
  await page.setViewportSize({ width: 375, height: 760 });
  await page.screenshot({ path: "test-results/demo-inbox-phone.png" });
  await page.setViewportSize({ width: 1280, height: 720 });

  // The admin's decision reaches the open demo post.
  await page.locator(".queue li").filter({ hasText: "free followers" })
    .getByRole("button", { name: "Show it again" }).click();
  await expect(customer.getByRole("heading", { name: "2 public comments" })).toBeVisible();

  await page.getByRole("link", { name: /^Facebook inbox/ }).click();
  await expect(page.getByRole("heading", { name: "Facebook inbox" })).toBeVisible();
  await tile(/All comments/).click();
  const list = page.getByRole("region", { name: "All comments" });
  await expect(list).toBeVisible();
  await expect(list).not.toContainText("free followers");
});
