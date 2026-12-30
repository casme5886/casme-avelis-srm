// Build'dan keyin: .next/static ichidagi *.map fayllarni yashirin .next/sourcemaps ga ko'chiradi
// va JS fayllardagi "sourceMappingURL" izohini olib tashlaydi — brauzer source map'ni so'ramaydi va ko'ra olmaydi.
// Merko IT agenti xato stack'ini server tomonda shu map'lar orqali asl fayl/qatorga aylantiradi.
import { promises as fs } from 'node:fs';
import path from 'node:path';

const root = path.join(process.cwd(), '.next');
const src = path.join(root, 'static');
const dst = path.join(root, 'sourcemaps');

async function walk(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

await fs.mkdir(dst, { recursive: true });
let moved = 0;
for (const f of await walk(src)) {
  if (f.endsWith('.map')) {
    const rel = path.relative(src, f);
    const to = path.join(dst, rel);
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.rename(f, to);
    moved++;
  } else if (f.endsWith('.js') || f.endsWith('.css')) {
    const t = await fs.readFile(f, 'utf8');
    const c = t.replace(/\n?\/\/# sourceMappingURL=\S+\s*$/, '').replace(/\n?\/\*# sourceMappingURL=\S+ \*\/\s*$/, '');
    if (c !== t) await fs.writeFile(f, c);
  }
}
console.log(`[sourcemaps] ${moved} ta map yashirin papkaga ko'chirildi`);
