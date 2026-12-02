#!/usr/bin/env node
/**
 * 把各实验页共用的配色变量换成新外壳的石墨灰 + 钠黄。
 *   node scripts/retheme-units.mjs            # 只列出会改哪些文件
 *   node scripts/retheme-units.mjs --write    # 写入
 * 只替换下面列出的变量定义整行，不碰仪器画面里的颜色；重复运行不会再改动。
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const unitsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'units');
const write = process.argv.includes('--write');
const pairs = [
  ['--lab-control-line: light-dark(#a3b6c2, #516977);', '--lab-control-line: light-dark(#a9b3bc, #4a5661);'],
  ['--lab-ink: light-dark(#182832, #e7eef3);', '--lab-ink: light-dark(#141b21, #e8edf1);'],
  ['--lab-line: light-dark(#c8d5de, #334957);', '--lab-line: light-dark(#d6dce1, #29333c);'],
  ['--lab-muted: light-dark(#415563, #a9bac7);', '--lab-muted: light-dark(#46525d, #a4b0ba);'],
  ['--lab-page: light-dark(#f1f5f7, #111820);', '--lab-page: light-dark(#f3f5f6, #0f1418);'],
  ['--lab-panel: light-dark(#fff, #18232d);', '--lab-panel: light-dark(#fff, #171e24);'],
  ['--lab-signal-ink: light-dark(#fff, #132822);', '--lab-signal-ink: light-dark(#fff, #1c1300);'],
  ['--lab-signal-soft: light-dark(#e1f1eb, #223d3a);', '--lab-signal-soft: light-dark(#f8eed8, #2e2614);'],
  ['--lab-signal: light-dark(#17634c, #a9efce);', '--lab-signal: light-dark(#875200, #ffc45e);'],
  ['--lab-stage: light-dark(#e9f0f4, #111b24);', '--lab-stage: light-dark(#e9edf0, #0b1014);'],
  ['--accent: light-dark(#1a614b,#a3e3c5);', '--accent: light-dark(#875200,#ffc45e);'],
  ["const accent = dark ? '#a3e3c5' : '#1a614b';", "const accent = dark ? '#ffc45e' : '#875200';"],
];

let files = 0, hits = 0;
for (const unit of await readdir(unitsDir, { withFileTypes: true })) {
  if (!unit.isDirectory()) continue;
  for (const name of await readdir(path.join(unitsDir, unit.name))) {
    if (!name.endsWith('.html')) continue;
    const file = path.join(unitsDir, unit.name, name);
    const before = await readFile(file, 'utf8');
    let after = before, count = 0;
    for (const [from, to] of pairs) {
      const parts = after.split(from);
      count += parts.length - 1;
      after = parts.join(to);
    }
    if (!count) continue;
    files++; hits += count;
    console.log(`${write ? '已改' : '将改'}  units/${unit.name}/${name}  （${count} 处）`);
    if (write) await writeFile(file, after, 'utf8');
  }
}
console.log(`${files} 个文件，${hits} 处${write ? '' : '。加 --write 才会写入'}`);
