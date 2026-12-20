#!/usr/bin/env node
/* ============================================================
 * sync-version.mjs — 版本号单一来源同步
 * ------------------------------------------------------------
 * 唯一来源：package.json 的 version。
 * 生成/更新：app/js/version.js、app/sw.js、android Gradle、package-lock。
 * 用法：node tools/sync-version.mjs [--check]
 * ============================================================ */

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHECK = process.argv.includes('--check');

const read = (rel) => readFile(join(ROOT, rel), 'utf8');
const write = (rel, text) => writeFile(join(ROOT, rel), text, 'utf8');

const pkg = JSON.parse(await read('package.json'));
const version = String(pkg.version || '');
const match = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/.exec(version);
if (!match) {
  console.error(`[version] package.json 的 version 不是语义化版本：${version}`);
  process.exit(1);
}
const [, major, minor, patch] = match.map(Number);
if (minor > 999 || patch > 999) {
  console.error('[version] MINOR / PATCH 不能超过 999，否则 Android versionCode 会冲突');
  process.exit(1);
}
const versionCode = major * 1000000 + minor * 1000 + patch;

const versionJs = `/* 由 tools/sync-version.mjs 从 package.json 生成，请勿手改。 */\nexport const APP_VERSION = '${version}';\n`;

const swOld = await read('app/sw.js');
const swNext = swOld.replace(/const VERSION = '[^']*';/, `const VERSION = 'mybench-v${version}';`);

const gradleRel = 'android/app/build.gradle';
const gradleOld = await read(gradleRel);
const gradleNext = gradleOld
  .replace(/versionCode \d+/, `versionCode ${versionCode}`)
  .replace(/versionName "[^"]+"/, `versionName "${version}"`);

const lockRel = 'package-lock.json';
const lock = JSON.parse(await read(lockRel));
lock.version = version;
if (lock.packages?.['']) lock.packages[''].version = version;
const lockNext = `${JSON.stringify(lock, null, 2)}\n`;

const outputs = [
  ['app/js/version.js', versionJs],
  ['app/sw.js', swNext],
  [gradleRel, gradleNext],
  [lockRel, lockNext],
];

let changed = 0;
let failed = 0;

for (const [rel, next] of outputs) {
  let current = '';
  try {
    current = await read(rel);
  } catch {
    current = '';
  }
  if (current === next) continue;

  if (CHECK) {
    failed++;
    console.error(`✗ ${rel} 与 package.json 的 ${version} 不一致`);
    continue;
  }

  await write(rel, next);
  changed++;
  console.log(`✓ ${rel}`);
}

if (CHECK) {
  if (failed) {
    console.error(`\n版本号不一致 ${failed} 处，请运行：npm run version:sync`);
    process.exit(1);
  }
  console.log(`✓ 版本号一致：${version}`);
} else {
  console.log(changed ? `版本号已同步到 ${version}` : `版本号已是 ${version}，无需修改`);
}
