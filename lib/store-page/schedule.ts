// Ish vaqti jadvali: haftaning har kuni uchun ochilish/yopilish vaqti.
export type DaySchedule = { open: boolean; from: string; to: string };
export type WeekSchedule = DaySchedule[]; // 0 = Dushanba ... 6 = Yakshanba

export const DAY_SHORT = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
export const DAY_FULL = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];

export function defaultSchedule(): WeekSchedule {
  return DAY_SHORT.map(() => ({ open: true, from: '09:00', to: '21:00' }));
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseSchedule(v: unknown): WeekSchedule | null {
  if (!Array.isArray(v) || v.length !== 7) return null;
  const out = v.map((d: any) => ({
    open: !!d?.open,
    from: TIME.test(d?.from) ? d.from : '09:00',
    to: TIME.test(d?.to) || d?.to === '24:00' ? d.to : '21:00',
  }));
  return out;
}

/** "Du–Ju 09:00–21:00, Sh–Ya dam olish" kabi qisqa matn. */
export function scheduleSummary(s: WeekSchedule): string {
  const label = (d: DaySchedule) => (d.open ? (d.from === '00:00' && (d.to === '23:59' || d.to === '24:00') ? '24 soat' : `${d.from}–${d.to}`) : 'dam olish');
  if (s.every((d) => label(d) === label(s[0]))) return s[0].open ? `Har kuni ${label(s[0])}` : 'Yopiq';
  const parts: string[] = [];
  let i = 0;
  while (i < 7) {
    let j = i;
    while (j + 1 < 7 && label(s[j + 1]) === label(s[i])) j++;
    parts.push(`${i === j ? DAY_SHORT[i] : `${DAY_SHORT[i]}–${DAY_SHORT[j]}`} ${label(s[i])}`);
    i = j + 1;
  }
  return parts.join(', ');
}

/** Hozir (Toshkent vaqti) ochiqmi va qachon yopiladi/ochiladi. */
export function openNow(s: WeekSchedule, now = new Date()): { open: boolean; note: string } {
  const tk = new Date(now.getTime() + (5 * 60 + now.getTimezoneOffset()) * 60000);
  const day = (tk.getDay() + 6) % 7; // 0 = Du
  const mins = tk.getHours() * 60 + tk.getMinutes();
  const toMin = (t: string) => (t === '24:00' ? 1440 : Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)));
  const d = s[day];
  if (d.open) {
    const a = toMin(d.from);
    const b = toMin(d.to);
    const inside = b > a ? mins >= a && mins < b : mins >= a || mins < b; // tungi ish vaqti
    if (inside) return { open: true, note: `${d.to} gacha ochiq` };
    if (mins < a) return { open: false, note: `Bugun ${d.from} da ochiladi` };
  }
  for (let k = 1; k <= 7; k++) {
    const n = s[(day + k) % 7];
    if (n.open) return { open: false, note: `${k === 1 ? 'Ertaga' : DAY_FULL[(day + k) % 7]} ${n.from} da ochiladi` };
  }
  return { open: false, note: 'Yopiq' };
}
