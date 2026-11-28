/** Do'kon vaqti (Asia/Tashkent, UTC+5) bo'yicha bugungi sana "YYYY-MM-DD". Serverda ham to'g'ri ishlaydi. */
export function storeTodayKey(): string {
  return new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

export function isDateKey(v: string | undefined): v is string {
  return !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
}
