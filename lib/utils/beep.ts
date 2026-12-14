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

/** Bitta ohang: chastota f1 dan f2 ga sirpanadi */
function tone(c: AudioContext, at: number, dur: number, f1: number, f2: number, vol: number, type: OscillatorType) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f1, at);
  if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(f2, at + dur);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(vol, at + 0.015);
  gain.gain.setValueAtTime(vol, at + dur * 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

/**
 * «Tit… tulung» — skanerlangan tovar topilmadi yoki omborda qolmagan.
 * Avval odatiy qisqa «tit», keyin past, pasayib boruvchi ikki ohang («tu-lung»), uzunroq titrash.
 */
export function playScanError() {
  try {
    const c = getCtx();
    if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const t = c.currentTime;
    tone(c, t, 0.12, 2600, 2600, 0.32, 'square'); // tit
    tone(c, t + 0.2, 0.16, 660, 620, 0.38, 'triangle'); // tu-
    tone(c, t + 0.36, 0.34, 440, 300, 0.4, 'triangle'); // -lung
  } catch {
    /* ovoz bo'lmasa ham ish davom etadi */
  }
  try {
    navigator.vibrate?.([40, 120, 220]);
  } catch {
    /* e'tibor bermaymiz */
  }
}
