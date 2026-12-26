// Run with the local Vite server and Playwright, as for benchmark-range.mjs.
// Use an isolated browser context with no wallet and block all external traffic.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const origin = new URL(process.env.RANGE_URL || "http://127.0.0.1:5147").origin;
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-webgl"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 815 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (/shader error|INVALID_|GL_INVALID|compile error/i.test(msg.text()))
      errors.push(msg.text().slice(-440));
  });
  page.setDefaultTimeout(75000);
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.startsWith("/v1")
      ? route.continue()
      : route.abort();
  });
  await page.routeWebSocket("**/*", () => {});
  // Simulate one local range unlock to test equipping without touching any wallet.
  await page.addInitScript(() =>
    localStorage.setItem(
      "hyperstrike.range.finishes.v1",
      JSON.stringify({ owned: ["cathedral"], equipped: null }),
    ),
  );
  await page.goto(origin + "/?map=foundry");
  await page
    .locator(".range-toggle:visible,.tab-range:visible")
    .first()
    .click();
  await page.locator(".range-enter:visible").first().click();
  const read = () =>
    page.evaluate(() => {
      const r = window.__hsRange;
      return {
        weapon: r.state().current,
        position: r.camera.position.toArray(),
        volume: localStorage.getItem("hyperstrike.range.volume"),
        fov: r.camera.fov,
        quality: localStorage.getItem("hyperstrike.range.quality"),
      };
    });
  async function look(yaw, pitch, label) {
    await page.waitForFunction(() => document.pointerLockElement);
    await page.evaluate(
      ([y, p]) => window.__hsRange.view(0, 7.2, y, p),
      [yaw, pitch],
    );
    await page.locator(".range-interact").filter({ hasText: label }).waitFor();
  }
  const leave = () =>
    page.locator(".range-overlay header button").first().click();
  await look(1.77, -0.03, "OPTICS");
  const start = await read();
  await page.mouse.wheel(0, -110);
  await page.waitForFunction(
    () => Math.abs(window.__hsRange.camera.fov - 80) < 0.01,
  );
  assert.equal((await read()).weapon, start.weapon);
  await page.keyboard.press("e");
  const optics = page.getByRole("slider", { name: "Field of view" });
  await optics.press("ArrowRight");
  await page.getByRole("button", { name: "Performance", exact: true }).click();
  await page.waitForFunction(
    () =>
      !window.__hsRange.composer.passes[1].enabled &&
      document.querySelector(".tuner button")?.disabled === false,
  );
  await leave();
  await look(2.48, -0.17, "MASTER VOLUME");
  const changed = await read();
  assert.equal(changed.quality, "PERFORMANCE");
  assert.ok(Math.abs(changed.fov - 85) < 0.01);
  assert.equal(changed.weapon, start.weapon);
  await page.mouse.wheel(0, 110);
  await page.waitForFunction(
    () => localStorage.getItem("hyperstrike.range.volume") === "0.95",
  );
  assert.equal((await read()).weapon, start.weapon);
  await page.keyboard.press("e");
  await page.getByRole("slider", { name: "Master volume" }).press("ArrowLeft");
  assert.equal((await read()).volume, "0.94");
  await leave();
  await look(-1.86, -0.04, "FINISH LAB");
  await page.keyboard.press("e");
  const families = page.locator(".finish-list button");
  await families.first().waitFor();
  assert.equal(await families.count(), 22);
  await families.last().click();
  await page.getByRole("button", { name: "Equip family", exact: true }).click();
  await page
    .locator(".finish-active")
    .filter({ hasText: "Seraphim" })
    .waitFor();
  await families.first().click();
  await page.locator(".finish-preview .mint-family").click();
  await page.locator(".finish-ticket").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".finish-ticket").waitFor({ state: "hidden" });
  assert.equal(await page.locator(".finish-lab").isVisible(), true);
  assert.deepEqual(errors, []);
  console.log(
    "Optics, preset change, audio, weapon retention, skin equip and mint review passed.",
  );
} finally {
  await browser.close();
}
