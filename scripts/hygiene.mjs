import { readFile, readdir } from 'node:fs/promises';
import { join, extname } from 'node:path';
const failures = [];
async function visit(root) {
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const path = join(root, entry.name); if (entry.isDirectory()) { await visit(path); continue; }
    if (!['.ts', '.vue', '.mjs', '.js', '.css', '.html', '.json', '.md', '.txt', '.py', '.ps1', '.yml'].includes(extname(path))) continue;
    const text = await readFile(path, 'utf8');
    if (/\p{Extended_Pictographic}/u.test(text)) failures.push(`${path}: emoji`);
    if (root.startsWith('app') && /[\u3400-\u9fff]/u.test(text)) failures.push(`${path}: CJK authored source`);
  }
}
for (const root of ['app', 'scripts', 'docs/audit', '.github']) await visit(root);
if (failures.length) throw new Error(failures.join('\n'));
console.log('PASS source hygiene: no emoji or CJK runtime strings');
