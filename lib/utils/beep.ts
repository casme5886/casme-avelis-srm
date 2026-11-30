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
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  } catch {
    /* ovoz bo'lmasa ham ish davom etadi */
  }
  try {
    navigator.vibrate?.(40);
  } catch {
    /* e'tibor bermaymiz */
  }
}
