import { defineConfig, chromium } from "@playwright/test"
import { existsSync } from "node:fs"

const port = Number(process.env.POSTSPRIG_TEST_PORT || 3297)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid POSTSPRIG_TEST_PORT")
const baseURL = "http://127.0.0.1:" + port
const browserName = process.env.POSTSPRIG_BROWSER === "webkit" ? "webkit" : "chromium"
const systemChrome = browserName === "chromium" && !existsSync(chromium.executablePath()) && existsSync("/Applications/Google Chrome.app")

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45000,
  expect: { timeout: 7000 },
  workers: 1, // The simulator is single-operator. Each scenario resets its own test store.
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    browserName,
    channel: systemChrome ? "chrome" : undefined,
    viewport: {width:1440,height:960},
    reducedMotion:"reduce",
    serviceWorkers:"block",
    trace:"retain-on-failure",
    screenshot:"only-on-failure",
    actionTimeout:8000,
  },
  webServer: {
    command: "node tests/e2e/server.mjs " + port,
    url: baseURL + "/api/v1",
    timeout: 60000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGTERM", timeout: 8000 },
  },
})
