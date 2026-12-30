import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

// Windows keeps the virtual environment's Python in a different folder.
const python = process.platform === "win32" ? "..\\.venv\\Scripts\\python.exe" : "../.venv/bin/python";

const backend = (port: number, env: Record<string, string>) => ({
  command: `${python} -m uvicorn api:app --app-dir ../backend --port ${port}`,
  url: `http://localhost:${port}/health`,
  reuseExistingServer: false,
  env: { ...env, MODERATION_DB: join(tmpdir(), `comment-checker-e2e-${port}-${Date.now()}.db`) },
});

// The tests get their own backend: Facebook off and an empty, temporary inbox.
// fixtures.ts sends the page's API calls here instead of to port 8000.
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  workers: 3,
  timeout: 90_000,
  expect: { timeout: 45_000 }, // the first comment waits for the AI to load
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:3000",
    channel: "chrome", // uses the installed Google Chrome
    screenshot: "on",
    trace: "retain-on-failure",
  },
  webServer: [
    backend(8100, { FB_PAGE_ID: "", FB_PAGE_TOKEN: "" }),
    // facebook.spec.ts uses a backend connected to a fake Facebook.
    { command: "node fake-facebook.mjs", url: "http://localhost:8101/page", reuseExistingServer: false },
    backend(8102, {
      FB_GRAPH_URL: "http://localhost:8101",
      FB_PAGE_ID: "page",
      FB_PAGE_TOKEN: "fake",
      FB_AUTO_HIDE: "true",
    }),
    {
      command: "pnpm dev",
      cwd: "../frontend",
      url: "http://localhost:3000",
      reuseExistingServer: true,
    },
  ],
});
