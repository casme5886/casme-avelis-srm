'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, Download, Upload, CheckCircle2, AlertTriangle, Package, Users } from 'lucide-react';
import { importProductsAction, importCustomersAction, type ImportProductRow, type ImportCustomerRow } from '@/lib/actions/import';
import { SubpageHeader } from '@/components/settings/ios-list';

type Kind = 'products' | 'customers';

// Ustun nomlari (o'zbek / rus / ingliz) → maydon
const PRODUCT_COLS: Record<keyof ImportProductRow, string[]> = {
  name: ['nomi', 'nom', 'mahsulot', 'mahsulot nomi', 'наименование', 'название', 'товар', 'name', 'product'],
  sku: ['sku', 'artikul', 'артикул', 'kod'],
  barcode: ['shtrix-kod', 'shtrix kod', 'shtrixkod', 'barcode', 'штрих-код', 'штрихкод', 'ean'],
  salePrice: ['sotuv narxi', 'narx', 'narxi', 'sotish narxi', 'цена', 'цена продажи', 'price', 'sale price'],
  costPrice: ['tannarx', 'kirim narxi', 'xarid narxi', 'себестоимость', 'закупочная цена', 'cost', 'cost price'],
  wholesalePrice: ['ulgurji narx', 'ulgurji', 'оптовая цена', 'опт', 'wholesale'],
  quantity: ['qoldiq', 'miqdor', 'soni', 'количество', 'остаток', 'qty', 'quantity', 'stock'],
  minQuantity: ['min qoldiq', 'minimal qoldiq', 'минимальный остаток', 'min'],
  category: ['kategoriya', 'категория', 'category'],
  brand: ['brend', 'бренд', 'brand'],
  unit: ['birlik', 'ед', 'ед. изм', 'unit'],
};
const CUSTOMER_COLS: Record<keyof ImportCustomerRow, string[]> = {
  name: ['ism', 'mijoz', 'fio', 'f.i.o', 'ism familiya', 'имя', 'клиент', 'фио', 'name'],
  phone: ['telefon', 'tel', 'raqam', 'телефон', 'phone'],
  address: ['manzil', 'адрес', 'address'],
};

const TEMPLATES: Record<'uz' | 'ru' | 'en', Record<Kind, string[][]>> = {
  uz: {
    products: [
      ['Nomi', 'SKU', 'Shtrix-kod', 'Sotuv narxi', 'Tannarx', 'Ulgurji narx', 'Qoldiq', 'Min qoldiq', 'Kategoriya', 'Brend', 'Birlik'],
      ['Namlovchi krem 50ml', 'KR-001', '8809647393214', '180000', '120000', '160000', '12', '3', 'Yuz parvarishi', 'SOME BY MI', 'dona'],
    ],
    customers: [
      ['Ism', 'Telefon', 'Manzil'],
      ['Malika Karimova', '+998901234567', 'Toshkent, Chilonzor'],
    ],
  },
  ru: {
    products: [
      ['Наименование', 'Артикул', 'Штрихкод', 'Цена продажи', 'Себестоимость', 'Оптовая цена', 'Остаток', 'Минимальный остаток', 'Категория', 'Бренд', 'Ед. изм'],
      ['Увлажняющий крем 50 мл', 'KR-001', '8809647393214', '180000', '120000', '160000', '12', '3', 'Уход за лицом', 'SOME BY MI', 'шт'],
    ],
    customers: [
      ['Имя', 'Телефон', 'Адрес'],
      ['Малика Каримова', '+998901234567', 'Ташкент, Чиланзар'],
    ],
  },
  en: {
    products: [
      ['Name', 'SKU', 'Barcode', 'Sale price', 'Cost price', 'Wholesale', 'Stock', 'Min', 'Category', 'Brand', 'Unit'],
      ['Moisturizing cream 50ml', 'KR-001', '8809647393214', '180000', '120000', '160000', '12', '3', 'Face care', 'SOME BY MI', 'pcs'],
    ],
    customers: [
      ['Name', 'Phone', 'Address'],
      ['Malika Karimova', '+998901234567', 'Tashkent, Chilanzar'],
    ],
  },
};

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const num = (v: unknown) => {
  if (v === null || v === undefined || v === '') return undefined;
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
};
const str = (v: unknown) => {
  const s = String(v ?? '').trim();
  return s ? s : undefined;
};
function phone(v: unknown) {
  const d = String(v ?? '').replace(/\D/g, '');
  if (d.length === 9) return '+998' + d;
  if (d.length >= 11) return '+' + d;
  return d ? '+' + d : '';
}

export function ImportWizard({ warehouses }: { warehouses: { id: string; name: string }[] }) {
  const { t, language } = useTranslation();
  const [kind, setKind] = useState<Kind>('products');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [headers, setHeaders] = useState<string[]>([]);
  const [fileName, setFileName] = useState('');
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? '');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ created: number; skipped: number; errors: { row: number; message: string }[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const cols = kind === 'products' ? PRODUCT_COLS : CUSTOMER_COLS;
  const required = kind === 'products' ? ['name', 'salePrice'] : ['name', 'phone'];
  const missing = required.filter((k) => mapping[k] === undefined);

  async function downloadTemplate() {
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.aoa_to_sheet(TEMPLATES[language][kind]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, kind === 'products' ? 'Mahsulotlar' : 'Mijozlar');
    XLSX.writeFile(wb, kind === 'products' ? 'merko-mahsulotlar-namuna.xlsx' : 'merko-mijozlar-namuna.xlsx');
  }

  async function onFile(file: File) {
    setError(null);
    setResult(null);
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false, raw: true });
      if (aoa.length < 2) {
        setError(t('imp_empty'));
        return;
      }
      const head = (aoa[0] as unknown[]).map((h) => String(h ?? ''));
      const map: Record<string, number> = {};
      head.forEach((h, i) => {
        const n = norm(h);
        for (const [field, names] of Object.entries(cols)) {
          if (map[field] === undefined && names.includes(n)) map[field] = i;
        }
      });
      setHeaders(head);
      setMapping(map);
      setRows(
        (aoa.slice(1) as unknown[][]).map((r) => Object.fromEntries(head.map((_, i) => [String(i), r[i]])))
      );
      setFileName(file.name);
    } catch {
      setError(t('imp_unreadable'));
    }
  }

  const prepared = useMemo(() => {
    const get = (r: Record<string, unknown>, f: string) => (mapping[f] === undefined ? undefined : r[String(mapping[f])]);
    if (kind === 'products') {
      return rows.map(
        (r): ImportProductRow => ({
          name: str(get(r, 'name')) ?? '',
          sku: str(get(r, 'sku')),
          barcode: str(get(r, 'barcode')),
          salePrice: num(get(r, 'salePrice')) ?? -1,
          costPrice: num(get(r, 'costPrice')),
          wholesalePrice: num(get(r, 'wholesalePrice')),
          quantity: num(get(r, 'quantity')),
          minQuantity: num(get(r, 'minQuantity')),
          category: str(get(r, 'category')),
          brand: str(get(r, 'brand')),
          unit: str(get(r, 'unit')),
        })
      );
    }
    return rows.map((r): ImportCustomerRow => ({ name: str(get(r, 'name')) ?? '', phone: phone(get(r, 'phone')), address: str(get(r, 'address')) }));
  }, [rows, mapping, kind]);

  async function run() {
    setError(null);
    setResult(null);
    const total = prepared.length;
    const agg = { created: 0, skipped: 0, errors: [] as { row: number; message: string }[] };
    setProgress({ done: 0, total });
    try {
      for (let i = 0; i < total; i += 50) {
        const chunk = prepared.slice(i, i + 50);
        const r =
          kind === 'products'
            ? await importProductsAction({ rows: chunk as ImportProductRow[], warehouseId, offset: i })
            : await importCustomersAction({ rows: chunk as ImportCustomerRow[], offset: i });
        if ('error' in r && typeof r.error === 'string' && r.error) throw new Error(r.error);
        agg.created += r.created;
        agg.skipped += r.skipped;
        agg.errors.push(...r.errors);
        setProgress({ done: Math.min(i + 50, total), total });
      }
      setResult(agg);
      setRows([]);
    } catch (e) {
      setError(e instanceof Error && !/Server Components/.test(e.message) ? e.message : t('imp_failed'));
    } finally {
      setProgress(null);
    }
  }

  const fieldLabel: Record<string, string> = {
    name: kind === 'products' ? t('f_name') : t('f_person'),
    sku: 'SKU',
    barcode: t('f_barcode'),
    salePrice: t('f_sale'),
    costPrice: t('f_cost'),
    wholesalePrice: t('f_wholesale'),
    quantity: t('f_qty'),
    minQuantity: t('f_min'),
    category: t('f_category'),
    brand: t('f_brand'),
    unit: t('f_unit'),
    phone: t('f_phone'),
    address: t('f_address'),
  };

  return (
    <div className="mx-auto max-w-2xl space-y-3 pb-10 animate-fade-in">
      <SubpageHeader title={t('imp_title')} backHref="/menu" />

      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-ink/[0.06] p-1">
        {([
          ['products', 'imp_products', Package],
          ['customers', 'imp_customers', Users],
        ] as const).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setKind(k);
              setRows([]);
              setResult(null);
              setMapping({});
            }}
            className={`flex h-11 items-center justify-center gap-2 rounded-xl text-[15px] font-medium ${
              kind === k ? 'bg-surface text-ink shadow-[0_2px_8px_rgba(0,0,0,0.08)]' : 'text-ink/60'
            }`}
          >
            <Icon size={18} /> {t(label)}
          </button>
        ))}
      </div>

      <section className="rounded-3xl bg-surface p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sage/[0.12] text-sage">
            <FileSpreadsheet size={24} />
          </span>
          <div className="min-w-0">
            <p className="text-[17px] font-semibold text-ink">{t('imp_step1')}</p>
            <p className="text-[14px] text-warm-gray">
              {kind === 'products' ? t('imp_req_products') : t('imp_req_customers')} {t('imp_langs')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={downloadTemplate}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink/[0.06] text-[16px] font-semibold text-ink/80"
        >
          <Download size={19} /> {t('imp_template')}
        </button>
      </section>

      <section className="rounded-3xl bg-surface p-5">
        <p className="text-[17px] font-semibold text-ink">{t('imp_step2')}</p>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onFile(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-3 flex h-28 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-rose/30 bg-rose/[0.04] text-rose"
        >
          <Upload size={26} />
          <span className="text-[15px] font-medium">{fileName || t('imp_choose')}</span>
        </button>

        {kind === 'products' && warehouses.length > 1 && (
          <label className="mt-3 block">
            <span className="mb-1.5 block px-1 text-[13px] font-medium uppercase tracking-wide text-warm-gray">{t('imp_wh')}</span>
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="h-12 w-full rounded-xl bg-ink/[0.06] px-3 text-[16px] text-ink outline-none"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </section>

      {rows.length > 0 && (
        <section className="space-y-3 rounded-3xl bg-surface p-5">
          <p className="text-[17px] font-semibold text-ink">{t('imp_step3').replace('{n}', String(rows.length))}</p>
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(cols).map((f) => (
              <span
                key={f}
                className={`rounded-full px-2.5 py-1 text-[13px] ${
                  mapping[f] !== undefined ? 'bg-sage/[0.12] text-sage' : required.includes(f) ? 'bg-danger/[0.1] text-danger' : 'bg-ink/[0.05] text-warm-gray'
                }`}
                title={mapping[f] !== undefined ? `${t('imp_col')}: ${headers[mapping[f]]}` : t('imp_notfound')}
              >
                {fieldLabel[f]}
                {mapping[f] !== undefined ? ' ✓' : ''}
              </span>
            ))}
          </div>
          {missing.length > 0 && (
            <p className="text-[14px] text-danger">{t('imp_missing').replace('{cols}', missing.map((m) => fieldLabel[m]).join(', '))}</p>
          )}
          <div className="overflow-x-auto rounded-xl border border-ink/[0.06]">
            <table className="w-full text-left text-[13px]">
              <tbody>
                {prepared.slice(0, 6).map((r, i) => (
                  <tr key={i} className={i ? 'border-t border-ink/[0.06]' : ''}>
                    {Object.values(r)
                      .slice(0, 5)
                      .map((v, j) => (
                        <td key={j} className="max-w-[160px] truncate px-3 py-2 text-ink/80">
                          {v === undefined || v === -1 ? '—' : String(v)}
                        </td>
                      ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            onClick={run}
            disabled={missing.length > 0 || !!progress || (kind === 'products' && !warehouseId)}
            className="h-[54px] w-full rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-40"
          >
            {progress ? t('imp_loading').replace('{d}', String(progress.done)).replace('{t}', String(progress.total)) : t('imp_run').replace('{n}', String(rows.length))}
          </button>
        </section>
      )}

      {error && <p className="rounded-2xl bg-danger/[0.08] px-4 py-3 text-[15px] text-danger">{error}</p>}

      {result && (
        <section className="rounded-3xl bg-surface p-5">
          <div className="flex items-center gap-3">
            <CheckCircle2 size={28} className="text-sage" />
            <p className="text-[18px] font-semibold text-ink">{t('imp_done')}</p>
          </div>
          <p className="mt-2 text-[15px] text-ink/75">
            {t('imp_added')}: <b>{result.created}</b> · {t('imp_skipped')}: <b>{result.skipped}</b> · {t('imp_errors')}: <b>{result.errors.length}</b>
          </p>
          {result.errors.length > 0 && (
            <div className="mt-3 max-h-52 space-y-1 overflow-y-auto rounded-xl bg-danger/[0.05] p-3">
              {result.errors.slice(0, 50).map((e, i) => (
                <p key={i} className="flex gap-2 text-[13px] text-danger">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {t('imp_row').replace('{n}', String(e.row))}: {e.message}
                </p>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
