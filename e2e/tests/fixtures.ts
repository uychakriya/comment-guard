import { test as base } from "@playwright/test";

/** Sends API calls to the test backend, so the real inbox and Facebook Page are never touched. */
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route("http://localhost:8000/**", (route) =>
      route.continue({ url: route.request().url().replace(":8000", ":8100") }),
    );
    await use(context);
  },
});
export { expect } from "@playwright/test";
