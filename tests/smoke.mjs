/* ============================================================
 * tests/smoke.mjs — 浏览器冒烟测试（Playwright Chromium）
 * ------------------------------------------------------------
 * 覆盖：首页加载、Tab 按需加载与切换、生活容器子工具、深链接、
 *       全局搜索命中公式、快速连点竞态、Service Worker 离线启动。
 * 用法：npm run test:smoke
 * ============================================================ */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PORT = Number(process.env.SMOKE_PORT || 23991);
const BASE = `http://localhost:${PORT}`;

const server = spawn(process.execPath, [join(ROOT, 'tools/serve.mjs'), String(PORT)], {
  cwd: ROOT,
  stdio: 'ignore',
});

async function waitForServer(timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/index.html`);
      if (res.ok) return;
    } catch {
      /* 服务尚未就绪 */
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`静态服务器未在 ${timeoutMs}ms 内就绪：${BASE}`);
}

const results = [];
function step(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      results.push(name);
      console.log(`  ✓ ${name}`);
    });
}

let browser = null;

try {
  await waitForServer();
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  const loadedViews = () =>
    page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map((r) => r.name)
        .filter((n) => /\/views\/[^/]+\.js$/.test(n))
        .map((n) => n.split('/').pop()),
    );

  await step('首页渲染并只加载首页视图', async () => {
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForSelector('#view .card');
    assert.equal(await page.title(), '全部工具 · MyBench');
    const views = await loadedViews();
    assert.deepEqual(views, ['home.js']);
  });

  await step('五个底部 Tab 首次切入时按需加载', async () => {
    const tabs = [
      ['currency', '汇率换算 · MyBench', 'CURRENCY'],
      ['units', '单位换算 · MyBench', 'UNITS'],
      ['science', '科学计算 · MyBench', 'SCIENCE'],
      ['dev', '开发工具 · MyBench', 'DEV'],
      ['life', '生活工具 · MyBench', 'DISCOUNT'],
    ];
    for (const [id, title, prefix] of tabs) {
      await page.click(`.tab[data-id="${id}"]`);
      await page.waitForFunction((t) => document.title === t, title);
      assert.equal(await page.locator('.tab.active').getAttribute('data-id'), id);
      const text = await page.locator('#view').innerText();
      assert.ok(text.includes(prefix), `${id} 视图内容异常：${text.slice(0, 40)}`);
    }
    const views = await loadedViews();
    for (const f of ['currency.js', 'units.js', 'science.js', 'dev.js', 'life.js', 'discount.js', 'loan.js', 'dates.js', 'coords.js']) {
      assert.ok(views.includes(f), `未加载 ${f}`);
    }
  });

  await step('生活容器内切到坐标并加载 3D 模块', async () => {
    await page.locator('#view button', { hasText: '坐标' }).first().click();
    await page.waitForFunction(() => document.querySelector('#view')?.innerText.includes('大地坐标'));
    await page.waitForFunction(() =>
      performance
        .getEntriesByType('resource')
        .some((r) => /\/vendor\/three\.module\.min\.js$/.test(r.name)),
    );
  });

  await step('深链接直接打开贷款计算', async () => {
    await page.goto(`${BASE}/index.html#/loan?principal=1000000&rate=3.1&years=30`, { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('#view')?.innerText.includes('等额本息'));
    assert.equal(await page.locator('.tab.active').getAttribute('data-id'), 'life');
  });

  await step('全局搜索命中公式', async () => {
    await page.click('#search-btn');
    await page.fill('.sheet-input', '欧姆');
    await page.waitForFunction(() => document.querySelector('.sheet')?.innerText.includes('欧姆定律'));
  });

  await step('快速连点 Tab 不出现旧视图覆盖', async () => {
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      document.querySelector('.tab[data-id="currency"]')?.click();
      document.querySelector('.tab[data-id="units"]')?.click();
    });
    await page.waitForFunction(() => document.title === '单位换算 · MyBench');
    await page.waitForTimeout(300);
    assert.equal(await page.title(), '单位换算 · MyBench');
    assert.equal(await page.locator('.tab.active').getAttribute('data-id'), 'units');
    assert.ok((await page.locator('#view').innerText()).includes('UNITS'));
  });

  await step('Service Worker 缓存后断网仍可启动首页', async () => {
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForSelector('#view .card');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // 等待预缓存填充完成（activate 后 controller 接管）
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 10000 });
    await page.waitForTimeout(500);
    await context.setOffline(true);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#view .card', { timeout: 10000 });
    assert.equal(await page.title(), '全部工具 · MyBench');
    await context.setOffline(false);
  });

  await step('全程无控制台错误与未捕获异常', async () => {
    assert.deepEqual(consoleErrors, [], `console.error: ${consoleErrors.join(' | ')}`);
    assert.deepEqual(pageErrors, [], `pageerror: ${pageErrors.join(' | ')}`);
  });

  console.log(`\n  冒烟测试通过：${results.length} 项`);
} catch (err) {
  console.error(`\n  ✗ 冒烟测试失败：${err?.stack || err}`);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  server.kill();
}
