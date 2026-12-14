'use client';

/**
 * Skaner "bip" ovozi (Web Audio, fayl kerak emas).
 *
 * iPhone (Safari) ovozni faqat foydalanuvchi ekranga tegingandan keyin
 * ruxsat beradi — shuning uchun bitta umumiy AudioContext birinchi
 * teginishda "ochiladi" va keyingi barcha bip'lar shundan foydalanadi.
 * (Telefon ovozsiz rejimda bo'lsa, iPhone bu ovozni ham o'chiradi.)
 */
let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

function unlock() {
  const c = getCtx();
  if (!c) return;
  if (c.state === 'suspended') void c.resume();
  // iOS: jim, juda qisqa tovush bilan kanalni ochib qo'yamiz
  try {
    const b = c.createBuffer(1, 1, 22050);
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(c.destination);
    s.start(0);
  } catch {
    /* e'tibor bermaymiz */
  }
}

if (typeof window !== 'undefined') {
  const once = () => unlock();
  window.addEventListener('pointerdown', once, { passive: true });
  window.addEventListener('touchstart', once, { passive: true });
  window.addEventListener('keydown', once);
}

/** Qisqa skaner ovozi + (Android'da) yengil titrash. */
export function playScanBeep() {
  try {
    const c = getCtx();
    if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2600, t);
    gain.gain.setValueAtTime(0.0001, t);
    // avvalgidan balandroq (0.18 → 0.32) va sal uzunroq — do'kon shovqinida ham eshitilsin
    gain.gain.exponentialRampToValueAtTime(0.32, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  } catch {
    /* ovoz bo'lmasa ham ish davom etadi */
  }
  try {
    navigator.vibrate?.(40);
  } catch {
    /* e'tibor bermaymiz */
  }
}

/** Bitta ohang (asosiy + 2-garmonika — namunadagi kassa ovoziga o'xshash yumshoq «tulung») */
function tone(c: AudioContext, at: number, dur: number, f: number, vol: number) {
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(vol, at + 0.01);
  gain.gain.setValueAtTime(vol, at + dur - 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  gain.connect(c.destination);
  for (const [mul, amp] of [[1, 1], [2, 0.44], [3, 0.08]] as const) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f * mul, at);
    g.gain.value = amp;
    osc.connect(g);
    g.connect(gain);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }
}

/**
 * «Tit… tulung» — skanerlangan tovar topilmadi yoki omborda qolmagan.
 * Namuna (Billz kassasi) o'lchovi: «tit» ~2670 Hz 80 ms, ~0.5 s pauza,
 * keyin «tu» 392 Hz (G4) ~95 ms va «lung» 262 Hz (C4) ~340 ms — pasayuvchi kvinta.
 */
export function playScanError() {
  try {
    const c = getCtx();
    if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const t = c.currentTime;
    // tit
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2670, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.008);
    g.gain.setValueAtTime(0.32, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.1);
    // tu-lung
    tone(c, t + 0.55, 0.095, 392, 0.3);
    tone(c, t + 0.645, 0.34, 261.6, 0.3);
  } catch {
    /* ovoz bo'lmasa ham ish davom etadi */
  }
  try {
    navigator.vibrate?.([40, 480, 300]);
  } catch {
    /* e'tibor bermaymiz */
  }
}
