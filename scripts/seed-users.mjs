/**
 * Boshlang'ich 4 ta xodimni yaratadi: admin, menejer, kassir, operator.
 * Har biri uchun Supabase Auth foydalanuvchisi VA tegishli `profiles`
 * qatori yaratiladi (createEmployeeAction bilan bir xil mantiq, lekin
 * ilova hali ishga tushmagan bosqichda ham ishlatish uchun mustaqil
 * skript sifatida).
 *
 * ISHGA TUSHIRISH:
 *   1) .env.local faylida SUPABASE_SERVICE_ROLE_KEY to'ldirilgan bo'lsin
 *   2) node scripts/seed-users.mjs
 *
 * ⚠️ XAVFSIZLIK: bu skript SERVICE ROLE kalitidan foydalanadi — faqat
 * mahalliy/ishonchli muhitda, birinchi marta sozlashda ishga tushiring.
 * Production'da qayta ishga tushirilsa, "allaqachon mavjud" xatosini
 * xavfsiz e'tiborsiz qoldiradi (idempotent — pastga qarang).
 *
 * ⚠️ BU YERDAGI PAROLLAR FAQAT BOSHLANG'ICH — birinchi kirishdan so'ng
 * albatta Xodimlar sahifasi orqali ("Parolni tiklash") almashtiring.
 */
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// .env.local'ni qo'lda o'qish (bu skript Next.js tashqarisida ishlaydi,
// shuning uchun Next.js'ning avtomatik env yuklashi ishlamaydi)
function loadEnvLocal() {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const envPath = join(__dirname, '..', '.env.local');
  const content = readFileSync(envPath, 'utf-8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [key, ...rest] = trimmed.split('=');
    if (key) process.env[key.trim()] = rest.join('=').trim();
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('❌ .env.local faylida NEXT_PUBLIC_SUPABASE_URL va SUPABASE_SERVICE_ROLE_KEY to\'ldirilgan bo\'lishi shart');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const EMPLOYEES = [
  { email: 'admin@casme.uz', password: 'ChangeMe123!', fullName: 'Bosh Administrator', role: 'admin' },
  { email: 'menejer@casme.uz', password: 'ChangeMe123!', fullName: 'Savdo Menejeri', role: 'menejer' },
  { email: 'kassir@casme.uz', password: 'ChangeMe123!', fullName: 'Birinchi Kassir', role: 'kassir' },
  { email: 'operator@casme.uz', password: 'ChangeMe123!', fullName: 'Onlayn Operator', role: 'operator' },
];

async function main() {
  console.log('🌱 Xodimlarni yaratish boshlandi...\n');

  // Kassir uchun filial/kassa biriktirish (talab #2: "har bir kassir
  // faqat o'z till_id va branch_id ga biriktirilgan")
  const { data: branch } = await supabase.from('branches').select('id').limit(1).single();
  const { data: till } = await supabase
    .from('tills')
    .select('id')
    .eq('branch_id', branch?.id)
    .order('name')
    .limit(1)
    .single();

  if (!branch || !till) {
    console.error('❌ Avval 017_seed_data.sql orqali branch/till seed qilingan bo\'lishi kerak');
    process.exit(1);
  }

  for (const emp of EMPLOYEES) {
    // Idempotentlik: agar email bilan foydalanuvchi allaqachon bo'lsa, o'tkazib yuboramiz
    const { data: existingList } = await supabase.auth.admin.listUsers();
    const existing = existingList?.users.find((u) => u.email === emp.email);

    if (existing) {
      console.log(`⏭️  ${emp.email} — allaqachon mavjud, o'tkazib yuborildi`);
      continue;
    }

    const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
      email: emp.email,
      password: emp.password,
      email_confirm: true,
    });

    if (authError || !authUser.user) {
      console.error(`❌ ${emp.email} — Auth yaratishda xato:`, authError?.message);
      continue;
    }

    const isKassir = emp.role === 'kassir';

    const { error: profileError } = await supabase.from('profiles').insert({
      id: authUser.user.id,
      full_name: emp.fullName,
      role: emp.role,
      branch_id: isKassir ? branch.id : null,
      till_id: isKassir ? till.id : null,
      is_active: true,
    });

    if (profileError) {
      console.error(`❌ ${emp.email} — profil yaratishda xato:`, profileError.message);
      // Compensating action
      await supabase.auth.admin.deleteUser(authUser.user.id);
      continue;
    }

    console.log(`✅ ${emp.email} (${emp.role}) yaratildi — vaqtinchalik parol: ${emp.password}`);
  }

  console.log('\n🌱 Tugadi. ⚠️  Barcha vaqtinchalik parollarni birinchi kirishdan keyin almashtiring!');
}

main();
