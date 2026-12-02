'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import type { IScannerControls } from '@zxing/browser';
import { playScanBeep } from '@/lib/utils/beep';

type CameraErrorKey = 'permission' | 'unavailable';

/** Bir xil kod kamera oldida turgani uchun qayta-qayta aniqlanib
 * ketmasligi uchun "sovish" oynasi (ms) — uzluksiz rejimda ishlatiladi. */
// Ketma-ket skanerlashda: bir xil shtrix-kod kamerada TURGAN paytda qayta qo'shilmaydi.
// Kod kameradan kamida shuncha vaqt yo'qolib, keyin yana ko'rsatilsagina qayta qo'shiladi.
const CONTINUOUS_DEDUPE_MS = 1200;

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
const ULTRA_WIDE_RE = /ultra\s*-?\s*wide|сверхшир|ультрашир|ultra\s*grand/i;
const FRONT_RE = /front|передн|фронт|selfie|user|true\s*depth|old kamera/i;

/** Faqat ORQA kamerani ochadi (old kamera ochilib qolsa — qayta urinadi). */
async function openRearCamera(size: MediaTrackConstraints): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { exact: 'environment' }, ...size } });
  } catch {
    // Kompyuter (bitta kamera) — "exact" ishlamaydi.
    return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, ...size } });
  }
}

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
  continuous = false,
  beep = false,
  topSlot,
  title,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
  continuous?: boolean;
  /** Skaner ustida (ekran tepasida) ko'rsatiladigan karta — masalan, oxirgi qo'shilgan mahsulot. */
  topSlot?: React.ReactNode;
  /** "Tit" ovozi — faqat sotuvda (savatga qo'shilganda) yoqiladi. */
  beep?: boolean;
  /** Sheet sarlavhasi — berilmasa "Skaner" ishlatiladi. */
  title?: string;
}) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const onDetectedRef = useRef(onDetected);
  const continuousRef = useRef(continuous);
  const beepRef = useRef(beep);
  beepRef.current = beep;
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
    // Kamera dastlab o'lchamini bir-ikki marta o'zgartiradi (kichik → katta).
    // Tasvir o'lchami 2 marta ketma-ket bir xil chiqmaguncha videoni ko'rsatmaymiz.
    let last = '';
    let stableHits = 0;
    video.style.opacity = '0';
    const fit = () => {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const bw = box.clientWidth;
      const bh = box.clientHeight;
      if (!vw || !vh || !bw || !bh) return;
      const scale = Math.max(bw / vw, bh / vh);
      video.style.width = `${Math.ceil(vw * scale)}px`;
      video.style.height = `${Math.ceil(vh * scale)}px`;
      const key = `${vw}x${vh}x${bw}x${bh}`;
      if (key === last && video.readyState >= 3) stableHits++;
      else stableHits = 0;
      last = key;
      if (stableHits >= 2) video.style.opacity = '1';
    };
    const events = ['loadedmetadata', 'loadeddata', 'playing', 'resize'];
    events.forEach((e) => video.addEventListener(e, fit));
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(box);
    const timer = window.setInterval(fit, 120);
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

    // Topilgan kodni qayta ishlash (ikkala o'quvchi uchun umumiy).
    const handleCode = (text: string) => {
      if (cancelled || !text) return;
      if (continuousRef.current) {
        const now = Date.now();
        const last = lastDetectionRef.current;
        if (last && last.code === text && now - last.time < CONTINUOUS_DEDUPE_MS) {
          // Hali ham kamerada turibdi — "oxirgi ko'rilgan" vaqtni yangilaymiz, qo'shmaymiz.
          last.time = now;
          return;
        }
        lastDetectionRef.current = { code: text, time: now };
      } else {
        controlsRef.current?.stop();
      }
      if (beepRef.current) playScanBeep();
      setIsFlashing(true);
      setTimeout(() => setIsFlashing(false), 220);
      onDetectedRef.current(text);
    };

    // 1-yo'l (asosiy, tez): zxing-cpp (WebAssembly) yoki brauzerning o'z BarcodeDetector'i.
    // Yuqori aniqlikdagi kamera + uzluksiz fokus + har kadrni kutmasdan tekshirish —
    // teskari, qiyshiq yoki uzoqroq tutilgan shtrix-kodni ham bir zumda o'qiydi.
    async function startFast(): Promise<boolean> {
      const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'codabar', 'qr_code', 'data_matrix'];
      let detector: { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> } | null = null;
      const Native = (globalThis as any).BarcodeDetector;
      try {
        if (Native?.getSupportedFormats) {
          const sup: string[] = await Native.getSupportedFormats();
          const f = FORMATS.filter((x) => sup.includes(x));
          if (f.includes('ean_13') && f.includes('qr_code')) detector = new Native({ formats: f });
        }
      } catch {
        /* tabiiy detektor yo'q */
      }
      if (!detector) {
        const mod = await import('barcode-detector/ponyfill');
        mod.prepareZXingModule({
          overrides: {
            locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? '/zxing/zxing_reader.wasm' : prefix + path),
          },
          fireImmediately: true,
        } as any);
        detector = new mod.BarcodeDetector({ formats: FORMATS as any }) as any;
      }
      if (cancelled) return true;

      const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
      let stream = await openRearCamera(size);
      // 0.5× (orqa keng burchakli) kamera — faqat ORQA kameralar orasidan.
      // Old kamera hech qachon tanlanmaydi: nomida "old/front" bo'lsa o'tkazamiz va
      // ochilgandan keyin ham facingMode tekshiriladi.
      try {
        const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
        const ultra = devs.find((d) => ULTRA_WIDE_RE.test(d.label) && !FRONT_RE.test(d.label));
        const currentId = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
        if (ultra && currentId !== ultra.deviceId && !cancelled) {
          const alt = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: ultra.deviceId }, ...size } });
          const facing = alt.getVideoTracks()[0]?.getSettings?.().facingMode;
          if (facing === 'user') {
            alt.getTracks().forEach((tr) => tr.stop());
            // iPhone ikkinchi kamerani ochganda birinchisini to'xtatib qo'yishi mumkin.
            if (stream.getVideoTracks()[0]?.readyState === 'ended') stream = await openRearCamera(size);
          } else {
            stream.getTracks().forEach((tr) => tr.stop());
            stream = alt;
          }
        }
      } catch {
        /* keng kamera ochilmadi — oddiy orqa kamera bilan davom etamiz */
      }
      if (cancelled) {
        stream.getTracks().forEach((tr) => tr.stop());
        return true;
      }
      const track = stream.getVideoTracks()[0];
      try {
        const caps: any = (track as any).getCapabilities?.() ?? {};
        const adv: any = {};
        if (caps.focusMode?.includes?.('continuous')) adv.focusMode = 'continuous';
        if (Object.keys(adv).length) await track.applyConstraints({ advanced: [adv] } as any);
      } catch {
        /* fokus sozlab bo'lmadi — muhim emas */
      }

      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play().catch(() => {});

      let active = true;
      controlsRef.current = {
        stop: () => {
          active = false;
          stream.getTracks().forEach((tr) => tr.stop());
          video.srcObject = null;
        },
      } as IScannerControls;
      setIsStarting(false);

      const loop = async () => {
        if (!active || cancelled) return;
        if (video.readyState >= 2 && video.videoWidth) {
          try {
            const found = await detector!.detect(video);
            if (active && found[0]?.rawValue) handleCode(found[0].rawValue);
          } catch {
            /* bitta kadr o'qilmadi — keyingisi */
          }
        }
        if (active && !cancelled) setTimeout(loop, 40);
      };
      loop();
      return true;
    }

    // 2-yo'l (zaxira): eski @zxing/browser — WASM yuklanmasa.
    async function startLegacy() {
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const codeReader = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 60, delayBetweenScanSuccess: 300 });
      const controls = await codeReader.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
        videoRef.current!,
        (result) => {
          if (result) handleCode(result.getText());
        }
      );
      if (cancelled) {
        controls.stop();
        return;
      }
      controlsRef.current = controls;
      setIsStarting(false);
    }

    async function start() {
      try {
        try {
          await startFast();
        } catch (e) {
          if (e instanceof Error && e.name === 'NotAllowedError') throw e;
          if (cancelled) return;
          controlsRef.current?.stop();
          await startLegacy();
        }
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
      {topSlot && (
        <div
          className="absolute inset-x-0 top-0 z-10 mx-auto max-w-lg px-3"
          style={{ paddingTop: 'max(env(safe-area-inset-top), 0.75rem)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {topSlot}
        </div>
      )}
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
              className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 object-cover transition-opacity duration-150"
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
