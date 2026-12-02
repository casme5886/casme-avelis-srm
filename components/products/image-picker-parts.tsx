'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ImagePlus, Plus, X } from 'lucide-react';

const ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml';

/** Rasm hali yo'q paytdagi katta "tashlang yoki bosing" maydoni. */
export function ImageDropzone({
  onFiles,
  title,
  hint,
  cameraLabel = 'Suratga olish',
}: {
  onFiles: (files: FileList) => void;
  title: string;
  hint?: string;
  cameraLabel?: string;
}) {
  const [over, setOver] = useState(false);
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) onFiles(e.target.files);
    e.target.value = '';
  };
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => galleryRef.current?.click()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && galleryRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (e.dataTransfer.files?.length) onFiles(e.dataTransfer.files);
      }}
      className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
        over ? 'border-rose bg-rose-soft/40' : 'border-ink/15 bg-porcelain/40 hover:border-rose/60 hover:bg-rose-soft/20'
      }`}
    >
      <ImagePlus size={22} className="text-warm-gray" />
      <span className="text-sm font-medium text-ink">{title}</span>
      {hint && <span className="text-xs text-warm-gray">{hint}</span>}
      {/* Telefonda: to'g'ridan-to'g'ri kamerani ochib suratga olish (iPhone'da 0.5× ham tanlanadi) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          cameraRef.current?.click();
        }}
        className="mt-2 inline-flex h-11 items-center gap-2 rounded-full bg-rose px-5 text-sm font-semibold text-white active:scale-[0.98] md:hidden"
      >
        <Camera size={18} />
        {cameraLabel}
      </button>
      <input ref={galleryRef} type="file" accept={ACCEPT} multiple className="hidden" onClick={(e) => e.stopPropagation()} onChange={pick} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onClick={(e) => e.stopPropagation()} onChange={pick} />
    </div>
  );
}

/** Rasmlar qatoridan keyingi "+" katagi — yana rasm qo'shish uchun. */
export function AddImageTile({ onFiles, label, className = '' }: { onFiles: (files: FileList) => void; label: string; className?: string }) {
  return (
    <label
      aria-label={label}
      title={label}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.length) onFiles(e.dataTransfer.files);
      }}
      className={`flex aspect-square cursor-pointer items-center justify-center rounded-2xl border-2 border-dashed border-ink/15 bg-porcelain/40 text-rose transition-colors hover:border-rose/60 hover:bg-rose-soft/20 ${className}`}
    >
      <Plus size={34} strokeWidth={2.2} />
      <input
        type="file"
        accept={ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </label>
  );
}

/** Hali yuklanmagan (tanlangan) fayllarning ko'rinishi: rasm + o'chirish tugmasi, oxirida "+". */
export function SelectedImagesGrid({
  files,
  onRemove,
  onAdd,
  removeLabel,
  addLabel,
}: {
  files: File[];
  onRemove: (index: number) => void;
  onAdd: (files: FileList) => void;
  removeLabel: string;
  addLabel: string;
}) {
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
      {files.map((f, i) => (
        <div key={`${f.name}-${f.size}`} className="relative aspect-square overflow-hidden rounded-2xl border border-ink/10 bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={urls[i]} alt={f.name} className="h-full w-full object-cover" />
          {i === 0 && <span className="absolute bottom-1.5 left-1.5 rounded-full bg-rose px-2 py-0.5 text-[11px] font-semibold text-white">1</span>}
          <button
            type="button"
            onClick={() => onRemove(i)}
            aria-label={removeLabel}
            className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white"
          >
            <X size={16} />
          </button>
        </div>
      ))}
      {files.length < 10 && <AddImageTile onFiles={onAdd} label={addLabel} />}
    </div>
  );
}
