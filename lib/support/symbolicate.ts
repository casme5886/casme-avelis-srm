import 'server-only';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { SourceMapConsumer } from 'source-map-js';

// Brauzer xatosidagi siqilgan joyni (…/_next/static/chunks/x.js:1:23456) asl faylga (components/x.tsx:42) aylantiradi.
// Map'lar yashirin .next/sourcemaps papkasida (ochiq emas). Faqat joriy build chunk'lari uchun ishlaydi.
const DIR = path.join(process.cwd(), '.next', 'sourcemaps');
const cache = new Map<string, SourceMapConsumer | null>();

async function consumer(rel: string): Promise<SourceMapConsumer | null> {
  if (cache.has(rel)) return cache.get(rel)!;
  let c: SourceMapConsumer | null = null;
  try {
    const raw = await fs.readFile(path.join(DIR, `${rel}.map`), 'utf8');
    c = new SourceMapConsumer(JSON.parse(raw));
  } catch { c = null; }
  if (cache.size > 200) cache.clear();
  cache.set(rel, c);
  return c;
}

const clean = (s: string) => s.replace(/^webpack:\/\/[^/]*\//, '').replace(/^\.\//, '').replace(/\?.*$/, '');

/** Stack matnidagi chunk manzillarini asl fayl:qator bilan almashtiradi (birinchi 12 ta qator). */
export async function symbolicateStack(stack: string): Promise<string> {
  if (!stack) return stack;
  const lines = stack.split('\n');
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const m = i < 12 ? ln.match(/\/_next\/static\/(.+?\.js):(\d+):(\d+)/) : null;
    if (!m) { out.push(ln); continue; }
    const c = await consumer(decodeURIComponent(m[1]));
    const pos = c?.originalPositionFor({ line: Number(m[2]), column: Math.max(0, Number(m[3]) - 1) });
    if (pos?.source) out.push(`${ln.replace(m[0], `${clean(pos.source)}:${pos.line}:${pos.column}`)}${pos.name ? ` (${pos.name})` : ''}`);
    else out.push(ln);
  }
  return out.join('\n');
}
