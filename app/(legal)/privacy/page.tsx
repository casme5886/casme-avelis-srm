export const metadata = { title: 'Maxfiylik siyosati — Merko' };

const v = (x: string | undefined) => x || '[to\'ldiriladi]';

export default function PrivacyPage() {
  const entity = v(process.env.LEGAL_ENTITY_NAME);
  const phone = process.env.SUPPORT_PHONE || '+998 97 949 44 99';
  return (
    <>
      <h1>Maxfiylik siyosati</h1>
      <p className="text-[14px] text-warm-gray">Tahrir: 2026-yil 29-noyabr</p>

      <p>
        Ushbu siyosat {entity} (keyingi o'rinlarda — «Merko») Merko dasturidan foydalanish jarayonida shaxsga doir ma'lumotlarni qanday
        to'plashi, saqlashi va himoya qilishini tushuntiradi. Siyosat O'zbekiston Respublikasining «Shaxsga doir ma'lumotlar to'g'risida»gi
        Qonuniga muvofiq tuzilgan.
      </p>

      <h2>1. Qanday ma'lumotlar qayta ishlanadi</h2>
      <ul>
        <li><b>Foydalanuvchi (xodim) ma'lumotlari:</b> ism, telefon raqami, lavozimi, tizimga kirish vaqtlari.</li>
        <li><b>Biznes ma'lumotlari:</b> mahsulotlar, narxlar, qoldiqlar, savdolar, to'lovlar, hisobotlar.</li>
        <li>
          <b>Buyurtmachining mijozlari haqidagi ma'lumotlar:</b> ism, telefon, manzil, xaridlar tarixi, bonus va qarzlar. Bu ma'lumotlar
          bo'yicha Buyurtmachi (do'kon) ma'lumotlar egasi va operatori hisoblanadi, Merko esa ularni faqat Buyurtmachi nomidan va
          topshirig'iga ko'ra qayta ishlaydi.
        </li>
        <li><b>Texnik ma'lumotlar:</b> IP-manzil, brauzer turi, xatolar jurnali — xavfsizlik va nosozliklarni tuzatish uchun.</li>
      </ul>

      <h2>2. Maqsadlar</h2>
      <ul>
        <li>Xizmatni ko'rsatish: kassa, ombor, hisobotlar va bildirishnomalar ishlashi;</li>
        <li>hisobni himoya qilish va ruxsatsiz kirishning oldini olish;</li>
        <li>texnik yordam ko'rsatish va Xizmatni yaxshilash;</li>
        <li>obuna va to'lovlar haqida xabar berish.</li>
      </ul>
      <p>Merko ma'lumotlarni sotmaydi va reklama maqsadida uchinchi shaxslarga bermaydi.</p>

      <h2>3. Saqlash joyi va himoya</h2>
      <ul>
        <li>Asosiy ma'lumotlar bazasi O'zbekiston Respublikasi hududida (Toshkent sh.) joylashgan serverda saqlanadi.</li>
        <li>Har bir do'konning ma'lumotlari boshqalaridan baza darajasida ajratilgan; xodim faqat o'z do'koni ma'lumotlarini ko'radi.</li>
        <li>Ma'lumotlar internet orqali shifrlangan (HTTPS) holda uzatiladi, parollar shifrlangan ko'rinishda saqlanadi.</li>
        <li>Har kuni zaxira nusxa olinadi.</li>
        <li>Mahsulot rasmlari Cloudflare R2 bulutli xotirasida saqlanadi; ularda shaxsga doir ma'lumot bo'lmasligi kerak.</li>
      </ul>

      <h2>4. Uchinchi tomon xizmatlari</h2>
      <p>
        Xizmat ishlashi uchun quyidagilardan foydalaniladi: Cloudflare (tarmoq himoyasi va rasmlar), Telegram (do'kon xodimlariga
        bildirishnomalar — faqat xodim o'zi botga ulansa). Bu xizmatlarga faqat ish uchun zarur minimal ma'lumot uzatiladi.
      </p>

      <h2>5. Saqlash muddati</h2>
      <p>
        Ma'lumotlar shartnoma amal qilgan davr mobaynida saqlanadi. Shartnoma tugagach — 90 kun, so'ngra Buyurtmachi so'rovi yoki
        muddat tugashi bilan o'chiriladi (qonun bo'yicha saqlanishi shart bo'lgan ma'lumotlardan tashqari).
      </p>

      <h2>6. Huquqlaringiz</h2>
      <p>
        Siz o'zingiz haqingizdagi ma'lumotlarni olish, tuzatish, o'chirish yoki qayta ishlashga rozilikni qaytarib olish huquqiga egasiz.
        Do'kon mijozlari bunday so'rovlar bilan avvalo tegishli do'konga murojaat qiladi. Merko so'rovlarga 10 ish kuni ichida javob beradi.
      </p>

      <h2>7. Bog'lanish</h2>
      <p>
        {entity}
        <br />
        Telefon: {phone}
      </p>
    </>
  );
}
