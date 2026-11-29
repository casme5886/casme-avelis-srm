export const metadata = { title: 'Ommaviy oferta — Merko' };

const v = (x: string | undefined) => x || '[to\'ldiriladi]';

export default function OfertaPage() {
  const entity = v(process.env.LEGAL_ENTITY_NAME);
  const inn = v(process.env.LEGAL_INN);
  const address = v(process.env.LEGAL_ADDRESS);
  const phone = process.env.SUPPORT_PHONE || '+998 97 949 44 99';
  return (
    <>
      <h1>Ommaviy oferta</h1>
      <p className="text-[14px] text-warm-gray">Merko dasturidan foydalanish shartnomasi · Tahrir: 2026-yil 29-noyabr</p>

      <h2>1. Umumiy qoidalar</h2>
      <p>
        Ushbu hujjat {entity} (keyingi o'rinlarda — «Ijrochi») tomonidan Merko savdo va ombor hisobi dasturidan (keyingi o'rinlarda —
        «Xizmat») foydalanish bo'yicha ommaviy taklif (oferta) hisoblanadi. O'zbekiston Respublikasi Fuqarolik kodeksining 367–370-moddalariga
        muvofiq, Xizmat uchun to'lovni amalga oshirish yoki Xizmatdan foydalanishni boshlash ushbu oferta shartlarini to'liq qabul qilish
        (aksept) hisoblanadi.
      </p>

      <h2>2. Shartnoma predmeti</h2>
      <p>
        Ijrochi Buyurtmachiga (yuridik shaxs yoki yakka tartibdagi tadbirkor) internet orqali Xizmatdan foydalanish huquqini beradi: kassa
        (POS), mahsulot va ombor hisobi, mijozlar, hisobotlar va tanlangan tarifga kiritilgan boshqa modullar. Xizmat «boricha» (as is)
        tamoyili asosida taqdim etiladi va doimiy ravishda takomillashtirib boriladi.
      </p>

      <h2>3. Tariflar va to'lov</h2>
      <ol>
        <li>Xizmat narxi tanlangan tarif va do'konlar soniga qarab belgilanadi hamda Buyurtmachi bilan kelishiladi.</li>
        <li>To'lov oldindan, kamida bir oy uchun amalga oshiriladi. To'lov tushgandan so'ng obuna muddati tegishli muddatga uzaytiriladi.</li>
        <li>Obuna muddati tugagach, Xizmatga kirish to'lov amalga oshirilguniga qadar vaqtincha cheklanadi. Ma'lumotlar o'chirilmaydi.</li>
        <li>Ijrochi tariflarni o'zgartirish huquqiga ega; o'zgarishlar keyingi to'lov davridan boshlab, kamida 10 kun oldin xabar qilingan holda kuchga kiradi.</li>
        <li>To'langan, lekin foydalanilmagan davr uchun mablag' qaytarilmaydi, tomonlar boshqacha kelishgan hollar bundan mustasno.</li>
      </ol>

      <h2>4. Tomonlarning majburiyatlari</h2>
      <p>Ijrochi:</p>
      <ul>
        <li>Xizmatning uzluksiz ishlashini ta'minlash uchun oqilona choralarni ko'radi va ma'lumotlarning muntazam zaxira nusxasini oladi;</li>
        <li>rejali texnik ishlar haqida imkon qadar oldindan xabar beradi;</li>
        <li>Buyurtmachi ma'lumotlarini maxfiy saqlaydi va uchinchi shaxslarga qonunda nazarda tutilmagan hollarda bermaydi;</li>
        <li>telefon va Telegram orqali texnik yordam ko'rsatadi.</li>
      </ul>
      <p>Buyurtmachi:</p>
      <ul>
        <li>Xizmatdan qonuniy faoliyat uchun foydalanadi va kiritilgan ma'lumotlarning to'g'riligi uchun javob beradi;</li>
        <li>xodimlarining login va parollarini maxfiy saqlaydi, ularning harakatlari uchun javobgar bo'ladi;</li>
        <li>o'z mijozlarining shaxsga doir ma'lumotlarini qonunchilikka muvofiq (rozilik olgan holda) kiritadi;</li>
        <li>soliq va fiskal majburiyatlarini (onlayn-NKM orqali chek berish va boshqalar) mustaqil bajaradi.</li>
      </ul>

      <h2>5. Javobgarlik</h2>
      <p>
        Ijrochi Buyurtmachining boy berilgan foydasi va bilvosita zararlari uchun javobgar emas. Ijrochining har qanday holatdagi umumiy
        javobgarligi Buyurtmachi tomonidan oxirgi bir oy uchun to'langan summa bilan cheklanadi. Internet provayderlari, elektr ta'minoti va
        boshqa uchinchi shaxslarga bog'liq uzilishlar, shuningdek fors-major holatlari javobgarlikdan ozod qiladi.
      </p>

      <h2>6. Ma'lumotlar</h2>
      <p>
        Buyurtmachi tomonidan kiritilgan barcha ma'lumotlar (mahsulotlar, savdolar, mijozlar) Buyurtmachiga tegishli. Buyurtmachining
        so'roviga ko'ra ma'lumotlar Excel formatida taqdim etiladi. Shartnoma tugagandan so'ng ma'lumotlar 90 kun saqlanadi, so'ngra
        o'chirilishi mumkin. Shaxsga doir ma'lumotlarni qayta ishlash tartibi <a className="text-rose" href="/privacy">Maxfiylik siyosati</a>da
        belgilangan.
      </p>

      <h2>7. Shartnomaning amal qilishi va bekor qilinishi</h2>
      <p>
        Shartnoma aksept qilingan paytdan kuchga kiradi va to'langan muddat davomida amal qiladi. Har bir tomon shartnomani 10 kun oldin
        yozma (shu jumladan Telegram orqali) xabar berib bekor qilishi mumkin. Buyurtmachi shartnoma shartlarini qo'pol buzgan taqdirda
        Ijrochi Xizmatga kirishni to'xtatishga haqli.
      </p>

      <h2>8. Nizolarni hal qilish</h2>
      <p>
        Nizolar muzokaralar yo'li bilan hal qilinadi. Kelishuvga erishilmasa, nizo O'zbekiston Respublikasi qonunchiligiga muvofiq
        Ijrochi joylashgan yerdagi sudda ko'rib chiqiladi.
      </p>

      <h2>9. Ijrochi rekvizitlari</h2>
      <p>
        {entity}
        <br />
        STIR (INN): {inn}
        <br />
        Manzil: {address}
        <br />
        Telefon: {phone}
      </p>
    </>
  );
}
