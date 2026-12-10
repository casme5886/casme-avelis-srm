import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendTelegramMessage, callTelegramApi } from './client';
import { notifySuperadmins } from './notify-super';
import { provisionTenant } from '@/lib/tenant/provision';
import { PLANS } from '@/lib/tenant/plans';
import { slugify } from '@/lib/utils/slug';
import { appUrl as baseAppUrl } from '@/lib/config/app-url';

const RESERVED = ['admin', 'www', 'api', 'app', 'merko', 'mail', 'support', 'help', 'static', 'demo', 'srm', 'system'];
const esc = (s: string) => s.replace(/[<>&]/g, '');

function appUrl() {
  return baseAppUrl();
}

/** /start su_<token> — saytdagi ro'yxatdan o'tishni davom ettirish. */
export async function startSignupFlow(chatId: number, token: string) {
  const db = createAdminClient();
  const { data: s } = await db.from('signups').select('*').eq('token', token).maybeSingle();
  const row = s as any;
  if (!row || Date.now() - Date.parse(row.created_at) > 24 * 3600000) {
    await sendTelegramMessage(chatId, "Havola eskirgan yoki noto'g'ri. merko.uz saytida qaytadan «Bepul sinash» tugmasini bosing.");
    return;
  }
  if (row.status === 'done') {
    await sendTelegramMessage(chatId, `Hisobingiz allaqachon ochilgan. Kirish: ${appUrl()}/login`);
    return;
  }
  await db.from('signups').update({ chat_id: chatId }).eq('id', row.id);
  await sendTelegramMessage(
    chatId,
    `Assalomu alaykum, ${esc(row.name)}! 👋\n\n«${esc(row.business)}» uchun Merko hisobini ochamiz — 3 oy bepul (Pro tarifi).\n\nOxirgi qadam: pastdagi tugma orqali telefon raqamingizni tasdiqlang.`,
    {
      replyMarkup: {
        keyboard: [[{ text: '📱 Raqamni tasdiqlash', request_contact: true, style: 'primary' }]],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    }
  );
}

/** Kontakt kelganda: kutilayotgan ro'yxatdan o'tish bo'lsa — hisobni ochadi. true — shu yerda qayta ishlandi. */
export async function handleSignupContact(
  chatId: number,
  contact: { phone_number: string; user_id?: number },
  fromId?: number,
  username?: string
): Promise<boolean> {
  const db = createAdminClient();
  const { data } = await db
    .from('signups')
    .select('*')
    .eq('chat_id', chatId)
    .eq('status', 'pending')
    .gte('created_at', new Date(Date.now() - 24 * 3600000).toISOString())
    .order('created_at', { ascending: false })
    .limit(1);
  const row = (data as any[] | null)?.[0];
  if (!row) return false;

  if (!contact.user_id || contact.user_id !== fromId) {
    await sendTelegramMessage(chatId, "Iltimos, aynan o'zingizning raqamingizni tugma orqali yuboring.");
    return true;
  }
  const digits = contact.phone_number.replace(/\D/g, '');
  const phone = '+' + (digits.length === 9 ? '998' + digits : digits);

  await sendTelegramMessage(chatId, '⏳ Hisobingiz ochilmoqda…', { replyMarkup: { remove_keyboard: true } });

  // Bo'sh subdomen topamiz
  const base = slugify(row.business) || 'dokon';
  let slug = RESERVED.includes(base) || base.length < 2 ? `${base || 'dokon'}-1` : base;
  for (let i = 0; i < 20; i++) {
    const { data: ex } = await db.from('tenants').select('id').eq('slug', slug).maybeSingle();
    if (!ex) break;
    slug = `${base.slice(0, 25)}-${Math.floor(100 + Math.random() * 900)}`;
  }

  const plan = PLANS.find((p) => p.name === row.plan) ?? PLANS[1];
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const password = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => abc[b % abc.length]).join('');

  const res = await provisionTenant({
    name: row.business,
    slug,
    plan: plan.name,
    maxStores: plan.maxStores,
    monthlyPrice: plan.price,
    months: 0,
    trial: true,
    adminName: row.name,
    adminPhone: phone,
    adminPassword: password,
    contactPhone: phone,
  });

  if ('error' in res) {
    await db.from('signups').update({ status: 'failed', error: res.error }).eq('id', row.id);
    if (res.code === 'phone') {
      await sendTelegramMessage(
        chatId,
        `Bu raqam (${phone}) bilan Merko'da allaqachon hisob bor.\n\nKirish: ${appUrl()}/login\nParolni unutgan bo'lsangiz, biz bilan bog'laning.`
      );
    } else {
      await sendTelegramMessage(chatId, "Kechirasiz, hisobni ochishda xatolik bo'ldi. Mutaxassisimiz tez orada siz bilan bog'lanadi.");
      await notifySuperadmins(`⚠️ Ro'yxatdan o'tishda xato: ${esc(row.business)}, ${phone}\n${esc(res.error)}`);
    }
    return true;
  }

  await db.from('signups').update({ status: 'done', tenant_id: res.id, phone }).eq('id', row.id);
  await db.from('leads').update({ status: 'won', note: `O'zi ro'yxatdan o'tdi: ${slug}` }).eq('phone', row.phone).eq('source', 'signup');

  // Shu Telegram'ni yangi adminga bog'laymiz (agar chat boshqa xodimga bog'lanmagan bo'lsa) —
  // shunda "Merko" tugmasi orqali parolsiz kiradi.
  const { data: linked } = await db.from('telegram_users').select('id').eq('chat_id', chatId).maybeSingle();
  let miniApp = false;
  if (!linked) {
    const ins = await db.from('telegram_users').insert({
      tenant_id: res.id,
      employee_id: res.userId,
      chat_id: chatId,
      username: username ?? null,
      is_active: true,
    });
    miniApp = !ins.error;
    if (miniApp) {
      await callTelegramApi('setChatMenuButton', {
        chat_id: chatId,
        menu_button: { type: 'web_app', text: 'Merko', web_app: { url: `${appUrl()}/tg` } },
      });
    }
  }

  await sendTelegramMessage(
    chatId,
    `🎉 <b>Hisobingiz tayyor!</b>\n\n🏪 ${esc(row.business)}\n🎁 3 oylik bepul sinov — Pro tarifining barcha imkoniyatlari ochiq\n\n` +
      `<b>Kirish ma'lumotlari</b>\nManzil: ${appUrl()}/login\nTelefon: <code>${phone}</code>\nParol: <code>${password}</code>\n\n` +
      `Parolni Sozlamalar → Profil bo'limida o'zgartirishingiz mumkin.` +
      (miniApp ? `\n\nTelegramning o'zida ochish uchun pastdagi tugmani bosing.` : ''),
    {
      replyMarkup: {
        inline_keyboard: [
          miniApp
            ? [{ text: "🚀 Merko'ni ochish", web_app: { url: `${appUrl()}/tg` }, style: 'primary' }]
            : [{ text: "🚀 Merko'ni ochish", url: `${appUrl()}/login`, style: 'primary' }],
        ],
      },
    }
  );

  await notifySuperadmins(
    `🆕 <b>Yangi biznes o'zi ro'yxatdan o'tdi</b>\n\n🏪 ${esc(row.business)} (${slug})\n👤 ${esc(row.name)}\n📞 ${phone}` +
      (row.business_type ? `\n🏷 ${esc(row.business_type)}` : '') +
      `\n💳 ${plan.name} — 3 oylik sinov`
  );
  return true;
}
