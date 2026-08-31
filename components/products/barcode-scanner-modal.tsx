'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import type { IScannerControls } from '@zxing/browser';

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
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: `translateY(${dragY}px)`,
          transition: isDragging ? 'none' : 'transform 200ms ease-out',
        }}
        className="w-full max-w-md rounded-t-3xl bg-surface pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-label={title ?? t('pos_scan_button')}
      >
        <div
          onTouchStart={handleHandleTouchStart}
          onTouchMove={handleHandleTouchMove}
          onTouchEnd={handleHandleTouchEnd}
          className="flex cursor-grab justify-center py-2 active:cursor-grabbing"
        >
          <div className="h-1.5 w-10 rounded-full bg-ink/15" />
        </div>

        <div className="px-5 pb-3 text-center">
          <h2 className="font-display text-lg font-semibold text-ink">{title ?? t('pos_scan_button')}</h2>
          <p className="mt-1 text-sm text-warm-gray">{t('scan_barcode_hint')}</p>
        </div>

        <div className="px-5">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-black">
            <video ref={videoRef} muted playsInline className="h-full w-full object-cover" />

            {!errorKey && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`h-2/3 w-2/3 rounded-2xl border-2 transition-colors duration-150 ${
                    isFlashing ? 'border-sage' : 'border-white/85'
                  }`}
                />
              </div>
            )}

            {isStarting && !errorKey && (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
                <span className="rounded-full bg-white/10 px-4 py-2 text-xs font-medium text-white">
                  {t('loading')}
                </span>
              </div>
            )}

            {continuous && !isStarting && !errorKey && (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
                <span className="rounded-full bg-white/10 px-4 py-2 text-xs font-medium text-white">
                  {t('continuous_scan_hint')}
                </span>
              </div>
            )}

            {errorKey && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black px-6 text-center">
                <AlertCircle size={28} className="text-amber" />
                <p className="text-sm text-white/90">
                  {t(errorKey === 'permission' ? 'camera_permission_denied' : 'camera_not_available')}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 pt-4">
          <button
            onClick={onClose}
            className="w-full rounded-xl bg-ink/5 py-3 text-sm font-medium text-ink transition-colors hover:bg-ink/10"
          >
            {t('cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}
