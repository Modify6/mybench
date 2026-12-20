#!/usr/bin/env node
/* ============================================================
 * check-syntax.mjs — 静态语法与 JSON 门禁
 * ------------------------------------------------------------
 * 对 app/js、tools、tests、sw.js 执行 node --check，
 * 并解析项目内的 JSON / Web App Manifest。
 * ============================================================ */

import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const JS_DIRS = ['app/js', 'tools', 'tests'];
const JS_FILES = ['app/sw.js'];
const JSON_FILES = [
  'package.json',
  'package-lock.json',
  'capacitor.config.json',
  'app/manifest.webmanifest',
];

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...(await walk(rel)));
    else if (extname(entry.name) === '.js' || extname(entry.name) === '.mjs') out.push(rel);
  }
  return out;
}

const jsFiles = [...JS_FILES];
for (const dir of JS_DIRS) jsFiles.push(...(await walk(dir)));

let failed = 0;
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', join(ROOT, file)], { stdio: 'pipe' });
  } catch (err) {
    failed++;
    console.error(`✗ 语法错误：${file}`);
    console.error(String(err.stderr || err.message).trim());
  }
}

for (const file of JSON_FILES) {
  try {
    JSON.parse(await readFile(join(ROOT, file), 'utf8'));
  } catch (err) {
    failed++;
    console.error(`✗ JSON 无法解析：${file} — ${err.message}`);
  }
}

const rel = (p) => relative(ROOT, p).replace(/\\/g, '/');
if (failed) {
  console.error(`\n语法门禁失败：${failed} 项`);
  process.exit(1);
}
console.log(`✓ 语法与 JSON 门禁通过（${jsFiles.length} 个脚本、${JSON_FILES.length} 个 JSON）`);
