import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(resolve(process.env.DISON_BROWSER_QA ?? ".", "package.json"));
const { chromium } = require("playwright");
const root = fileURLToPath(new URL("../apps/website/dist/", import.meta.url));
const output = resolve(process.env.DISON_SCREENSHOTS ?? "website-screenshots");
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
};
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (!pathname.startsWith("/dison/")) {
      response.writeHead(404).end();
      return;
    }
    const path = resolve(root, decodeURIComponent(pathname.slice(7)) || "index.html");
    if (!path.startsWith(root.endsWith(sep) ? root : root + sep)) {
      response.writeHead(403).end();
      return;
    }
    const bytes = await readFile(path);
    response.setHeader("Content-Type", mime[extname(path)] ?? "application/octet-stream");
    response.end(bytes);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/dison/`;
let browser;

try {
  browser = await chromium.launch({ headless: true });
  await mkdir(output, { recursive: true });
  for (const width of [320, 390, 768, 1024, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      locale: "en-US",
      permissions: ["clipboard-read", "clipboard-write"],
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400 && response.url().startsWith(url)) {
        errors.push(response.url());
      }
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.locator("h1").waitFor();
    assert.match(await page.locator("h1").innerText(), /One bot/);
    assert.equal(await page.locator("h1").count(), 1);
    assert.equal(await page.locator("#install").count(), 1);
    assert.equal(await page.locator("#example-panel").count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(
      await page
        .locator(".brand img")
        .first()
        .evaluate((image) => image.complete && image.naturalWidth > 0),
    );
    await page.screenshot({ path: resolve(output, `dison-${width}.png`), fullPage: true });
    if (width <= 850) {
      const heroY = await page.locator("h1").evaluate((el) => el.getBoundingClientRect().top);
      const headerHeight = await page
        .locator(".header-inner")
        .evaluate((el) => el.getBoundingClientRect().height);
      await page.getByRole("button", { name: "Menu" }).click();
      await page.locator("#primary-nav[open]").waitFor();
      assert.equal(
        await page.locator("h1").evaluate((el) => el.getBoundingClientRect().top),
        heroY,
      );
      assert.equal(
        await page.locator(".header-inner").evaluate((el) => el.getBoundingClientRect().height),
        headerHeight,
      );
      const drawer = await page.locator("#primary-nav").boundingBox();
      assert.ok(drawer && Math.abs(drawer.x + drawer.width - width) < 2 && drawer.width < width);
      await page.keyboard.press("Escape");
      await page.locator("#primary-nav[open]").waitFor({ state: "hidden" });
      assert.equal(await page.evaluate(() => document.body.style.overflow), "");
      await page.getByRole("button", { name: "Menu" }).click();
      await page
        .getByRole("navigation", { name: "Primary" })
        .getByRole("link", { name: "Install" })
        .click();
      assert.equal(
        await page.getByRole("button", { name: "Menu" }).getAttribute("aria-expanded"),
        "false",
      );
    }
    if (width <= 700) await page.getByRole("button", { name: "Plugin example" }).click();
    await page.getByRole("button", { name: "Windows", exact: true }).click();
    assert.match(await page.locator(".terminal pre").innerText(), /installer\.cmd/);
    await page.getByRole("button", { name: "Copy installation commands" }).click();
    await page.waitForFunction(async () =>
      (await navigator.clipboard.readText()).includes("installer.cmd"),
    );
    await page.getByRole("tab", { name: "dison.yml" }).click();
    assert.match(await page.getByRole("tabpanel").innerText(), /pluginGrants/);
    await page.getByRole("tab", { name: "dison.yml" }).press("ArrowLeft");
    assert.match(await page.getByRole("tabpanel").innerText(), /from "discord.js"/);
    await page.getByRole("button", { name: "Copy plugin example" }).click();
    await page.waitForFunction(async () =>
      (await navigator.clipboard.readText()).includes('from "discord.js"'),
    );
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const selectLanguage = async (code) => {
      await page.locator(".locale-trigger").click();
      await page.locator(".locale-options button").filter({ hasText: code }).click();
    };
    await selectLanguage("KR");
    await page.waitForFunction(() => document.documentElement.lang === "ko");
    await page.goto(url + "?lang=ko#api/dison");
    await page.getByRole("heading", { name: "API 레퍼런스", exact: true }).waitFor();
    assert.match(await page.locator(".api-detail").innerText(), /discord.channel.send/);
    assert.ok((await page.locator(".api-symbol").count()) > 20);
    assert.ok((await page.locator(".api-symbol .doc-table").count()) > 0);
    if (width <= 1000) {
      const top = await page
        .locator(".reference-title")
        .evaluate((el) => el.getBoundingClientRect().top);
      await page.locator('[aria-controls="api-toc"]').click();
      await page.locator("#api-toc[open]").waitFor();
      assert.equal(
        await page.locator(".reference-title").evaluate((el) => el.getBoundingClientRect().top),
        top,
      );
      await page.keyboard.press("Escape");
      await page.locator("#api-toc[open]").waitFor({ state: "hidden" });
    }
    if (width <= 720) {
      const top = await page
        .locator(".reference-title")
        .evaluate((el) => el.getBoundingClientRect().top);
      await page.locator('[aria-controls="api-navigation"]').click();
      await page.locator("#api-navigation[open]").waitFor();
      const drawer = await page.locator("#api-navigation").boundingBox();
      assert.ok(drawer && Math.abs(drawer.x) < 2 && drawer.width < width);
      assert.equal(
        await page.locator(".reference-title").evaluate((el) => el.getBoundingClientRect().top),
        top,
      );
    }
    await page.locator("#api-search").fill("TaskScheduler");
    assert.ok(
      await page.getByRole("link", { name: "Task / TaskScheduler / TaskHandler" }).isVisible(),
    );
    await page.getByRole("link", { name: "Task / TaskScheduler / TaskHandler" }).click();
    await page
      .locator(".api-detail")
      .getByRole("heading", { name: "Task / TaskScheduler / TaskHandler", exact: true })
      .waitFor();
    assert.match(await page.locator(".api-detail").innerText(), /schedule\(task: Task/);
    for (const [language, title] of [
      ["ja", "API リファレンス"],
      ["ru", "Справочник API"],
      ["es", "Referencia API"],
      ["en", "API reference"],
    ]) {
      await selectLanguage({ ja: "JP", ru: "RU", es: "ES", en: "EN" }[language]);
      await page.getByRole("heading", { name: title, exact: true }).waitFor();
      await page.waitForFunction((lang) => document.documentElement.lang === lang, language);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.screenshot({ path: resolve(output, `dison-api-${width}.png`), fullPage: true });
    await page.goto(url + "?lang=ko#docs");
    await page
      .getByRole("article")
      .getByRole("heading", { name: "시작하기", exact: true })
      .waitFor();
    assert.match(await page.locator(".doc-prose").innerText(), /installer\.cmd/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (width <= 720) await page.locator('[aria-controls="docs-navigation"]').click();
    await page.locator("#docs-search").fill("개발자 가이드");
    await page
      .locator(".reference-sidebar")
      .getByRole("link", { name: "개발자 가이드", exact: true })
      .click();
    await page
      .getByRole("article")
      .getByRole("heading", { name: "개발자 가이드", exact: true })
      .waitFor();
    await page.locator(".doc-prose").getByRole("link", { name: "SDK 명세", exact: true }).click();
    await page.getByRole("heading", { name: "SDK specification", exact: true }).waitFor();
    assert.match(
      await page.locator(".doc-prose").innerText(),
      /Native discord.js interoperability/,
    );
    await page.goto(url + "?lang=en#api/plugin-base~symbol-PluginBase.getConfig");
    await page.locator('[id="symbol-PluginBase.getConfig"]').waitFor();
    assert.match(
      await page.locator('[id="symbol-PluginBase.getConfig"]').innerText(),
      /getConfig\(\): Config/,
    );
    await page.screenshot({
      path: resolve(output, `dison-reference-${width}.png`),
      fullPage: true,
    });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`Website browser QA passed: ${width}px`);
  }
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
