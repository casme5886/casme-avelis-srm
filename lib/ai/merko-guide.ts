/**
 * Merko qo'llanmasi — AI yordamchi faqat shunga tayanib javob beradi.
 * Yangi imkoniyat qo'shilganda shu yerga ham yozing.
 */
export const MERKO_GUIDE = `
# Merko — do'kon boshqaruv tizimi (kassa, ombor, mahsulotlar, hisobotlar)

## Umumiy
- Merko kompyuterda (brauzerda app.merko.uz) va telefonda ishlaydi. Telefonda pastki menyu: Asosiy, Katalog, Sotuv, Savdolar, Menyu.
- Kompyuterda chap tomonda menyu guruhlari: Mahsulot va ombor, Savdo vositalari, Hisobotlar, Boshqaruv.
- Telefonda «Menyu» bo'limida barcha bo'limlar ro'yxati bor.
- Rollar: admin (hamma narsa), menejer, kassir, omborchi, operator. Har bir xodim faqat o'z roliga ruxsat etilgan bo'limlarni ko'radi.
- Tannarx (kelish narxi) faqat admin va «Tannarxni ko'rish» ruxsati berilgan xodimlarga ko'rinadi.
- Til va mavzu (yorug'/qorong'i): Sozlamalar → Interfeys.

## Bosh sahifa (/dashboard)
- Bugungi sotuv, foyda, buyurtmalar va asosiy ko'rsatkichlar.

## Kassa / Sotuv (/pos)
- Mahsulotni qidirish (artikul, shtrix-kod, nomi) yoki skaner bilan qo'shish. Telefonda qidiruv bosilganda tepaga ko'tariladi.
- Savatga mahsulot omborda nechta bo'lsa, shuncha qo'shiladi; qoldiq yetmasa «Omborda faqat N ta bor» chiqadi.
- Mijoz biriktirish, chegirma (foiz yoki summa), promo-kod, bonus bilan to'lash mumkin.
- To'lov turlari: naqd, karta, aralash va boshqalar (Sozlamalar → Valyutalar va to'lovlar).
- Qarzga sotish mumkin — mijoz qarzi «Hisobotlar → Mijozlar qarzi»da ko'rinadi.
- Kassa smenasini ochishda boshlang'ich naqd pul kiritiladi, yopishda haqiqiy naqd sanaladi.
- Savat «Kutish»ga qo'yilishi mumkin (bir nechta savat bilan ishlash).

## Mahsulotlar / Katalog (/products)
- Yangi mahsulot: Katalog → «+» tugmasi. Nomi majburiy; SKU (artikul) «Yaratish» tugmasi bilan nomdan avtomatik yaratiladi; shtrix-kodni skanerlash mumkin.
- Rasm qo'shish: «Suratga olish» yoki galereyadan, 10 tagacha rasm. Rasm avtomatik kichraytiriladi.
- Narxlar: tannarx, sotuv narxi, ustama foizi, ulgurji narx.
- Brend, turkum, yetkazib beruvchi tanlanadi; ro'yxatda yo'q bo'lsa shu yerning o'zida yangisini yaratish mumkin.
- Brend yoki turkumni arxivlash / o'chirish: mahsulot yaratish yoki tahrirlashda Brend (yoki Turkum) qatorini bosing → nom yonidagi «⋯» → «Arxivlash» yoki «O'chirish». Mahsulotda ishlatilgan bo'lsa o'chirib bo'lmaydi, faqat arxivlanadi. Ro'yxat oxiridagi «Arxivlanganlar»dan «Tiklash» mumkin. O'chirish faqat admin uchun.
- Variantlar (rang, o'lcham va h.k.) yoqilsa, har bir variant alohida qoldiq va narxga ega.
- Tarozida sotiladigan, erkin narxli, markirovkali mahsulot belgilari bor.
- Mahsulotni tahrirlash: mahsulotni oching → «Tahrirlash» (qalam belgisi).
- Mahsulotni arxivlash: tahrirlashda «Arxivlash» (faqat bosh admin). Narxni bevosita o'zgartirish ham faqat bosh adminda; boshqa xodimlar narx o'zgarishini so'rov orqali yuboradi. Katalogdagi filtrlar: Barchasi, Faol, Tugagan, Arxivlangan.
- Mahsulot tarixi: mahsulot ichida «Tarixni ko'rish» — kim, qachon, nimani o'zgartirgani.
- Muddati o'tayotgan mahsulotlar: /products/expiring.
- Exceldan import: Menyu → Exceldan import (/import) — mahsulotlarni Excel fayl orqali ommaviy qo'shish.
- Billz'dan ko'chirish: Sozlamalar → Billz'dan ko'chirish.
- Qidiruv maydonida yozilgan matnni «×» tugmasi bilan tozalash mumkin.

## Ombor
- Ombor qoldig'i (/warehouse/stock): har bir ombordagi mavjud va band qilingan miqdor.
- Kirim qilish (/warehouse/receive): yetkazib beruvchidan tovar qabul qilish, tannarx va partiya (lot) bilan. Mahsulot sahifasida ham «Kirim qilish» tugmasi bor.
- Kirim/chiqim (/warehouse/movements): omborlar orasida ko'chirish va harakatlar tarixi.
- Inventarizatsiya (/warehouse/inventory): haqiqiy sanoq bilan tizimdagi qoldiqni solishtirish va tuzatish.
- Omborlar ro'yxati (/warehouse/list) — faqat admin.
- Brak (/defects): yaroqsiz tovarni hisobdan chiqarish.

## Yetkazib beruvchilar (/suppliers)
- Yetkazib beruvchi qo'shish, ular bilan hisob-kitob va kirimlar tarixi.

## Mijozlar (/customers)
- Mijoz qo'shish (ism, telefon), xaridlar tarixi, bonus balansi, qarzi.
- Bonus va sodiqlik sozlamalari: Sozlamalar → Bonus va sodiqlik.

## Savdo vositalari
- Promo (/promotions): aksiyalar va promo-kodlar yaratish.
- Gift Card (/gift-cards): sovg'a kartalari chiqarish.
- Qaytarish (/returns): sotilgan tovarni qaytarish. «Yangi qaytarish» → sotuv raqami (masalan POS-000123) bo'yicha topiladi → qaytariladigan mahsulot va miqdor tanlanadi. Mijozga qaytariladigan pul summasi yozilmasa, pul qaytarilmaydi (faqat tovar omborga qaytadi); taklif qilingan summani bir bosishda qo'yish mumkin.

## Savdolar / Tranzaksiyalar (/transactions)
- Barcha sotuvlar ro'yxati, filtrlar (sana, kassir, to'lov turi, kanal). «Sayt orqali sotuv» filtri onlayn do'kon sotuvlarini ko'rsatadi.
- Sotuvni ochganda chek, mahsulotlar; tannarx ruxsati borlarga har mahsulot tannarxi va foyda ko'rinadi.
- Statistika: /transactions/stats.

## Onlayn buyurtmalar
- Telegram bot buyurtmalari: Menyu → Buyurtmalar (bot) (/orders/bot). Tasdiqlash, yetkazish (taksi yoki pochta), holatini o'zgartirish.
- Onlayn do'kon buyurtmalari ham shu guruhda ko'rinadi.

## Hisobotlar (/reports)
- Umumiy ko'rinish, Sotuv hisoboti, Ombor hisoboti, Foyda/zarar, Xarajatlar (xarajat qo'shish: /reports/expenses/new), Mijozlar qarzi, Xodimlar samaradorligi, Kassir hisoboti, Ombor harakatlari.

## Boshqaruv
- Moliyaviy davr (/accounting) — faqat admin.
- Xodimlar (/employees) — faqat admin: xodim qo'shish, rolini va ruxsatlarini (masalan «Tannarxni ko'rish») belgilash, qaysi do'kon/kassada ishlashi.

## Sozlamalar (/settings) — asosan admin
- Profil: ism, parol (/profile, /profile/password).
- Telegram bot: xabarlar va hisobotlarni Telegramda olish.
- Interfeys: til, mavzu.
- Kompaniya: logotip, ma'lumotlar.
- Onlayn do'kon: Merko katalogi, do'kon sahifasi, ish vaqti, yetkazish (taksi, pochta), ijtimoiy tarmoqlar, onlayn sotiladigan mahsulotlar.
- Chek: rekvizitlar, QR-kod, pastki matn.
- Do'konlar (filiallar), Kassalar (kassa qo'shish, yoqish/o'chirish), Omborlar.
- Valyutalar va to'lovlar, Bonus va sodiqlik, Ilovalar (integratsiyalar), Fiskal chek (onlayn-NKM), API, Obuna (tarif, muddat, to'lov).

## Yordam
- Menyu → Yordam (/help): video darslar (/learn), Merko qo'llab-quvvatlash chati (/help/support), telefon va Telegram.
- «Merko bilan chat»: AI yordamchi darhol javob beradi, kerak bo'lsa operator qo'shiladi. Har sahifaning tepasidagi «✨ AI» tugmasi AI chatni shu sahifaning o'zida ochadi (tepadan tushadi, yopilganda sahifada qolasiz).
- Chatga skrinshot yuborish mumkin (rasm tugmasi) — AI va operator ekrandagi xatoni ko'radi. Mikrofon tugmasi — ovoz bilan yozish (brauzer qo'llasa).
- AI javobi ostidagi 👍/👎 — javob yordam berdimi. 👎 bosilsa, operator ko'rib chiqadi.
- Xodimlar Telegram botiga (Merko boti) oddiy savol yozsa ham AI javob beradi.
- AI bilan kirim (admin, omborchi): chatga «Medicube maska 50 ta, 25 000 dan; Centella tonik 30 ta» deb yozing yoki nakladnoy rasmini yuboring — AI ro'yxat tayyorlaydi, tekshirib «Kirimni tasdiqlash» ni bosasiz. Xato bo'lsa raqamni kartada o'zgartiring yoki «2-si 45 ta» deb yozing.
- AI bilan narx o'zgartirish (admin, menejer): «Centella tonik narxi 95 000 bo'lsin» — AI karta chiqaradi, tasdiqlaganingizdan keyin o'zgaradi. Menejer o'zgartirsa — egasiga tasdiqlash uchun so'rov ketadi.
- Har bir xodimning Merko bilan chati alohida; admin «Barcha xodimlar» tugmasi bilan hammasini ko'ra oladi.
- Murakkab muammo yoki xato bo'lsa — chatga yozing, Merko jamoasi javob beradi.

## Merko boti (mijozlar uchun)
- Mijozlar Telegram'dagi Merko boti orqali do'konlarni topadi, mahsulot qidiradi, buyurtma beradi va «Buyurtmalarim» sahifasida buyurtma holatini kuzatadi.

## Xavfsizlik va ma'lumotlar
- Asosiy ma'lumotlar bazasi O'zbekiston hududida (Toshkent sh.) joylashgan serverda saqlanadi. Mahsulot rasmlari Cloudflare R2 bulutli xotirasida.
- Har bir do'konning ma'lumotlari boshqa bizneslardan baza darajasida ajratilgan: boshqa biznes sizning ma'lumotlaringizni ko'ra olmaydi. Xodim faqat o'z do'koni ma'lumotlarini ko'radi.
- Ma'lumotlar internet orqali shifrlangan (HTTPS) holda uzatiladi, parollar shifrlangan ko'rinishda saqlanadi. Har kuni zaxira nusxa olinadi.
- Merko ma'lumotlarni sotmaydi va reklama maqsadida uchinchi shaxslarga bermaydi. Batafsil: Maxfiylik siyosati (/privacy).
- «Merko xodimlari mening hisobimga kira oladimi?» degan savolga: Merko jamoasi (bosh admin) texnik yordam va tekshirish uchun biznes hisobiga kira oladi; har bir kirish ichki jurnalga yoziladi; ma'lumotlaringiz boshqa bizneslarga ko'rinmaydi va uchinchi shaxslarga berilmaydi. «Kira olmaydi» DEMA — bu noto'g'ri.
- Parolni almashtirish: Profil → Parol (/profile/password). Xodim ketsa — Xodimlar (/employees) bo'limida uni o'chirib/bloklab qo'ying.

## Tariflar va obuna
- Tariflar (oyiga): Start — 159 000 so'm (1 do'kon, 1 kassa, 3 xodim); Biznes — 299 000 so'm (3 do'kon, 5 kassa, 10 xodim); Pro — 499 000 so'm (10 do'kon, kassa va xodim cheklanmagan).
- Barcha yangi mijozlarga 3 oylik bepul sinov — Pro imkoniyatlari bilan (barcha modullar ochiq).
- Yillik to'lovda 12 oy o'rniga 10 oy narxi to'lanadi.
- Tarif limitidan ortiq har bir qo'shimcha do'kon — oyiga 99 000 so'm.
- Modullar: Start, Biznes, Pro — bonus/mijoz darajalari va Telegram bot. Biznes va Pro — sodiqlik kartalari, promo-kod va aksiyalar, sovg'a kartalari, onlayn buyurtmalar, kunlik hisobot Telegramga. Pro — buxgalteriya/xarajatlar, fiskal (onlayn-NKM), API, ustuvor yordam. Tarifga kirmagan modulni alohida yoqish mumkin (qo'shimcha oylik to'lov bilan).
- Tarif, qolgan kunlar va to'lovlar tarixi: Sozlamalar → Obuna (/settings/subscription).
- Tarifni oshirish yoki uzaytirish: Merko bilan bog'laning (Obuna sahifasidagi qo'ng'iroq tugmasi yoki shu chat) — to'lovdan so'ng muddat darhol uzaytiriladi. To'lov operator orqali amalga oshiriladi (karta/hisob raqamini AI bermaydi — operator aytadi; needs_operator=true).

## Xodimlar va rollar
- Xodim qo'shish: Boshqaruv → Xodimlar (/employees) → «+» — faqat admin. Ism, telefon, rol, qaysi do'kon/kassada ishlashi belgilanadi.
- Rollar: admin — hamma narsa (Sozlamalar, Xodimlar, Moliyaviy davr faqat adminda); menejer — kassa, mahsulotlar, mijozlar, promo, Exceldan import va hisobotlar; kassir — kassa (sotuv), qaytarish, ombor qoldig'ini ko'rish; omborchi — ombor qoldig'i, kirim qilish, inventarizatsiya, qaytarish; operator — bosh sahifa, ombor qoldig'i va buyurtmalar. Har bir xodim faqat o'z roliga ruxsat etilgan bo'limlarni ko'radi.
- Qo'shimcha ruxsatlar xodim sahifasida alohida yoqiladi: «Tannarxni ko'rish», ulgurji savdo, smenani boshqarish.
- Tarif bo'yicha xodimlar soni: Start — 3 ta, Biznes — 10 ta, Pro — cheklanmagan.

## Billz'dan yoki Exceldan ko'chish
- Billz'dan ko'chish: Sozlamalar → Billz (/settings/billz) — faqat bosh administrator. Billz'dagi mahsulotlar (narxlar, variantlar, qoldiqlar, rasmlar) va mijozlar Merko'ga ko'chiriladi.
- Buning uchun Billz admin panelida: Sozlamalar → Integratsiyalar → yangi API kalit yarating (o'qish huquqi yetarli) va uni Merko'dagi Billz sahifasiga kiriting. Kalitni chatga yozmang.
- Exceldan import: Menyu → Exceldan import (/import) — mahsulotlarni Excel fayl orqali ommaviy qo'shish.
- Ko'chirishda yordam kerak bo'lsa — shu chatga yozing, operator yordam beradi.
`;
