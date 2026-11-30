'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import type { IScannerControls } from '@zxing/browser';
import { playScanBeep } from '@/lib/utils/beep';

type CameraErrorKey = 'permission' | 'unavailable';

/** Bir xil kod kamera oldida turgani uchun qayta-qayta aniqlanib
 * ketmasligi uchun "sovish" oynasi (ms) — uzluksiz rejimda ishlatiladi. */
const CONTINUOUS_DEDUPE_MS = 1800;

/** Pastga surib yopish uchun shu masofadan (piksel) ko'proq surilsa —
 * oyna yopiladi, aks holda joyiga qaytadi. */
const SWIPE_DISMISS_THRESHOLD = 90;

/**
 * Shtrix-kod / QR-kod skaneri — pastdan chiqadigan "bottom sheet" ko'rinishida
 * (Billz uslubidagi), qurilma kamerasidan (`getUserMedia`) jonli video oqimini
 * o'qib, @zxing/browser yordamida uzluksiz dekodlaydi.
 *
 * Yopish faqat ikki yo'l bilan: pastga qo'l bilan surib (drag-to-dismiss,
 * tepadagi tutqich orqali) yoki pastdagi "Bekor qilish" tugmasi bilan —
 * ekranning istalgan joyiga (fon qorong'ilashgan joyga) bosish ham yopadi.
 *
 * ⚠️ Kutubxona faqat kerak bo'lganda (`open === true`) dinamik `import()`
 * bilan yuklanadi — barcha foydalanuvchilar uchun boshlang'ich JS bundle
 * hajmini oshirmasligi uchun.
 *
 * `onDetected` — DIQQAT: bu callback `ref` orqali ushlanadi (pastga
 * qarang), shuning uchun uni har render'da qayta yaratish effektni
 * qayta ishga tushirib, kamerani qayta so'ramaydi.
 *
 * `continuous` — YO'Q (standart) bo'lsa, bitta kod aniqlanishi bilan
 * kamera to'xtaydi (oynani yopish chaqiruvchiga qoldiriladi). HA bo'lsa
 * (masalan kassa/kirim qilishda bir nechta mahsulotni ketma-ket
 * skanerlash uchun), kamera ochiq qolaveradi.
 */
export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
  continuous = false,
  title,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
  continuous?: boolean;
  /** Sheet sarlavhasi — berilmasa "Skaner" ishlatiladi. */
  title?: string;
}) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const onDetectedRef = useRef(onDetected);
  const continuousRef = useRef(continuous);
  const lastDetectionRef = useRef<{ code: string; time: number } | null>(null);
  const [isStarting, setIsStarting] = useState(true);
  const [errorKey, setErrorKey] = useState<CameraErrorKey | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);

  // ✅ Pastga surib yopish (drag-to-dismiss) — faqat tepadagi tutqichdan.
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartYRef = useRef<number | null>(null);

  function handleHandleTouchStart(e: React.TouchEvent) {
    dragStartYRef.current = e.touches[0].clientY;
    setIsDragging(true);
  }
  function handleHandleTouchMove(e: React.TouchEvent) {
    if (dragStartYRef.current === null) return;
    const delta = e.touches[0].clientY - dragStartYRef.current;
    if (delta > 0) setDragY(delta);
  }
  function handleHandleTouchEnd() {
    setIsDragging(false);
    if (dragY > SWIPE_DISMISS_THRESHOLD) {
      onClose();
    }
    setDragY(0);
    dragStartYRef.current = null;
  }

  // Kamera tasvirini ramkani TO'LIQ to'ldiradigan qilib o'lchaymiz (object-fit: cover
  // o'rniga qo'lda) — iPhone Safari'da birinchi kadrlarda ikki chetda qora yo'l
  // qolib ketmasligi uchun. Video o'lchami o'zgarganda (kamera aylansa) qayta hisoblanadi.
  useEffect(() => {
    if (!open) return;
    const video = videoRef.current;
    const box = boxRef.current;
    if (!video || !box) return;
    const fit = () => {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const bw = box.clientWidth;
      const bh = box.clientHeight;
      if (!vw || !vh || !bw || !bh) return;
      const scale = Math.max(bw / vw, bh / vh);
      video.style.width = `${Math.ceil(vw * scale)}px`;
      video.style.height = `${Math.ceil(vh * scale)}px`;
    };
    const events = ['loadedmetadata', 'loadeddata', 'playing', 'resize'];
    events.forEach((e) => video.addEventListener(e, fit));
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(box);
    const timer = window.setInterval(fit, 500);
    fit();
    return () => {
      events.forEach((e) => video.removeEventListener(e, fit));
      ro?.disconnect();
      window.clearInterval(timer);
    };
  }, [open]);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    continuousRef.current = continuous;
  }, [continuous]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setErrorKey(null);
    setIsStarting(true);
    lastDetectionRef.current = null;

    async function start() {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const codeReader = new BrowserMultiFormatReader();

        const controls = await codeReader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } } },
          videoRef.current!,
          (result) => {
            if (cancelled || !result) return;
            const text = result.getText();

            if (continuousRef.current) {
              const now = Date.now();
              const last = lastDetectionRef.current;
              if (last && last.code === text && now - last.time < CONTINUOUS_DEDUPE_MS) {
                return;
              }
              lastDetectionRef.current = { code: text, time: now };
            } else {
              controlsRef.current?.stop();
            }

            playScanBeep();
            setIsFlashing(true);
            setTimeout(() => setIsFlashing(false), 220);
            onDetectedRef.current(text);
          }
        );

        if (cancelled) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
        setIsStarting(false);
      } catch (e) {
        if (cancelled) return;
        setIsStarting(false);
        setErrorKey(e instanceof Error && e.name === 'NotAllowedError' ? 'permission' : 'unavailable');
      }
    }

    start();

    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: `translateY(${dragY}px)`,
          transition: isDragging ? 'none' : 'transform 200ms ease-out',
        }}
        className="w-full max-w-lg rounded-t-[36px] bg-surface pb-[calc(2rem+env(safe-area-inset-bottom))] shadow-xl sm:rounded-[36px] sm:pb-8"
        role="dialog"
        aria-modal="true"
        aria-label={title ?? t('pos_scan_button')}
      >
        <div
          onTouchStart={handleHandleTouchStart}
          onTouchMove={handleHandleTouchMove}
          onTouchEnd={handleHandleTouchEnd}
          className="cursor-grab px-6 pb-8 pt-9 text-center active:cursor-grabbing"
        >
          <h2 className="font-display text-[26px] font-bold leading-tight text-ink">{title ?? t('pos_scan_button')}</h2>
          <p className="mt-2 text-[17px] text-warm-gray">{t('scan_barcode_hint')}</p>
        </div>

        <div className="px-4">
          <div
            ref={boxRef}
            className={`relative aspect-[9/7] w-full overflow-hidden rounded-[32px] bg-black ring-4 transition-shadow duration-150 ${
              isFlashing ? 'ring-sage' : 'ring-transparent'
            }`}
          >
            <video
              ref={videoRef}
              muted
              playsInline
              autoPlay
              className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 object-cover"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />

            {isStarting && !errorKey && (
              <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
                <span className="rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white">{t('loading')}</span>
              </div>
            )}

            {continuous && !isStarting && !errorKey && (
              <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
                <span className="rounded-full bg-black/35 px-4 py-2 text-sm font-medium text-white backdrop-blur">{t('continuous_scan_hint')}</span>
              </div>
            )}

            {errorKey && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black px-6 text-center">
                <AlertCircle size={32} className="text-amber" />
                <p className="text-[15px] text-white/90">{t(errorKey === 'permission' ? 'camera_permission_denied' : 'camera_not_available')}</p>
              </div>
            )}
          </div>
        </div>

        <div className="px-4 pt-8">
          <button
            onClick={onClose}
            className="h-16 w-full rounded-[22px] bg-ink/[0.05] text-[18px] font-semibold text-ink/80 transition-colors hover:bg-ink/10 active:scale-[0.99]"
          >
            {t('back')}
          </button>
        </div>
      </div>
    </div>
  );
}
