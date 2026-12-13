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
- Murakkab muammo yoki xato bo'lsa — qo'llab-quvvatlash chatiga yozing, Merko jamoasi javob beradi.

## Merko boti (mijozlar uchun)
- Mijozlar Telegram'dagi Merko boti orqali do'konlarni topadi, mahsulot qidiradi, buyurtma beradi va «Buyurtmalarim» sahifasida buyurtma holatini kuzatadi.
`;
