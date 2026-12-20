#!/usr/bin/env node
/* ============================================================
 * check-docs.mjs — Markdown 链接与路径门禁
 * ------------------------------------------------------------
 * 1. 相对链接必须指向存在的文件；
 * 2. 文档中不得出现本机绝对路径；
 * 3. 文档中不得残留 <项目名> 这类占位符。
 * ============================================================ */

import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.gradle']);
const SKIP_FILES = new Set(['package-lock.json']);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(join(ROOT, dir), { withFileTypes: true })) {
    if (entry.name.startsWith('.') && entry.name !== '.github') continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      out.push(...(await walk(rel)));
    } else if (extname(entry.name).toLowerCase() === '.md' && !SKIP_FILES.has(entry.name)) {
      out.push(rel);
    }
  }
  return out;
}

const files = await walk('');
const failures = [];
const linkPattern = /\]\(([^)\s]+)\)/g;
const absolutePathPattern = /(?:^|[\s(`"'])(?:[A-Za-z]:[\\/]|%LOCALAPPDATA%[\\/]|Temp[\\/]opencode)/;
const placeholderPattern = /(?<!<!--[^>]*)\b(?:<项目名>|<包名>|<模块>|<领域>|<service>|<name>|<py版本>|<version>)/;

for (const file of files) {
  const text = await readFile(join(ROOT, file), 'utf8');
  const dir = dirname(join(ROOT, file));

  for (const match of text.matchAll(linkPattern)) {
    const raw = match[1];
    if (/^(?:https?:|mailto:|tel:|data:|#|\/)/i.test(raw)) continue;
    const target = raw.split('#')[0].split('?')[0];
    if (!target) continue;
    const resolved = resolve(dir, target);
    const info = await stat(resolved).catch(() => null);
    if (!info) failures.push(`${file}: 链接目标不存在 ${raw}`);
  }

  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    if (absolutePathPattern.test(line)) {
      failures.push(`${file}:${i + 1}: 出现本机绝对路径`);
    }
    if (placeholderPattern.test(line)) {
      failures.push(`${file}:${i + 1}: 残留规范占位符`);
    }
  });
}

if (failures.length) {
  console.error(`✗ 文档门禁失败：${failures.length} 项`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`✓ 文档门禁通过（${files.length} 个 Markdown，链接与路径一致）`);
