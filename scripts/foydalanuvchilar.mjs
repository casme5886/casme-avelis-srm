/**
 * SRM foydalanuvchilari: ro'yxat va parolni tiklash (faqat egasi uchun, kompyuterda ishga tushiriladi).
 *
 *   node scripts/foydalanuvchilar.mjs                      → hamma foydalanuvchilar (login, ism, rol)
 *   node scripts/foydalanuvchilar.mjs <login> <yangi_parol> → shu foydalanuvchiga yangi parol
 *
 * <login> — telefon raqami (masalan 901234567) yoki email (eski hisoblar uchun).
 */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(
  readFileSync(join(root, '.env.local'), 'utf-8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim().replace(/^"|"$/g, '')]),
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL, KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !KEY) throw new Error('.env.local da NEXT_PUBLIC_SUPABASE_URL va SUPABASE_SERVICE_ROLE_KEY bo\'lishi kerak');
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'content-type': 'application/json' };

const loginOf = (email) => {
  const m = /^tel(\d+)@ichki\.avelis-srm\.local$/.exec(email || '');
  return m ? m[1] : email;
};
const toEmail = (input) => (input.includes('@') ? input.trim() : `tel${input.replace(/\D/g, '')}@ichki.avelis-srm.local`);

const users = (await (await fetch(`${URL_}/auth/v1/admin/users?per_page=500`, { headers: H })).json()).users ?? [];
const profiles = await (await fetch(`${URL_}/rest/v1/profiles?select=id,full_name,role,is_active`, { headers: H })).json();
const pm = new Map((Array.isArray(profiles) ? profiles : []).map((p) => [p.id, p]));

const [login, pass] = process.argv.slice(2);
if (!login) {
  console.log('\nSRM foydalanuvchilari:\n');
  for (const u of users) {
    const p = pm.get(u.id);
    console.log(`  ${String(loginOf(u.email)).padEnd(34)} ${String(p?.role ?? '-').padEnd(9)} ${p?.full_name ?? ''}${p && !p.is_active ? '  (o\'chirilgan)' : ''}`);
  }
  console.log('\nParolni tiklash:  node scripts/foydalanuvchilar.mjs <login> <yangi_parol>\n');
  process.exit(0);
}
if (!pass || pass.length < 6) throw new Error('Yangi parol kamida 6 belgi bo\'lsin');
const email = toEmail(login).toLowerCase();
const u = users.find((x) => (x.email || '').toLowerCase() === email);
if (!u) throw new Error(`Bunday login topilmadi: ${login}`);
const r = await fetch(`${URL_}/auth/v1/admin/users/${u.id}`, { method: 'PUT', headers: H, body: JSON.stringify({ password: pass }) });
if (!r.ok) throw new Error(`Xato: ${r.status} ${await r.text()}`);
console.log(`✅ ${loginOf(u.email)} uchun parol yangilandi. Endi srm.casme.uz ga shu parol bilan kiring.`);
