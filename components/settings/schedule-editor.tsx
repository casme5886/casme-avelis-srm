'use client';

import { DAY_FULL, type WeekSchedule } from '@/lib/store-page/schedule';

const timeInput =
  'h-11 w-[92px] rounded-xl bg-ink/[0.05] px-2 text-center font-data text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/30 disabled:opacity-40';

function Switch({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-rose' : 'bg-ink/15'}`}>
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

/** Haftalik ish vaqti: "har kuni bir xil" yoki har bir kun alohida. */
export function ScheduleEditor({
  value,
  onChange,
  same,
  onSameChange,
  labels,
}: {
  value: WeekSchedule;
  onChange: (v: WeekSchedule) => void;
  same: boolean;
  onSameChange: (v: boolean) => void;
  labels: { same: string; dayOff: string; allDay: string; everyDay: string };
}) {
  const setDay = (i: number, patch: Partial<WeekSchedule[number]>) =>
    onChange(value.map((d, j) => (same || j === i ? { ...d, ...patch } : d)));

  const row = (i: number, title: string) => {
    const d = value[i];
    const allDay = d.from === '00:00' && (d.to === '23:59' || d.to === '24:00');
    return (
      <div key={title} className="rounded-2xl bg-ink/[0.03] p-3">
        <div className="flex items-center justify-between gap-3">
          <span className={`text-[16px] font-semibold ${d.open ? 'text-ink' : 'text-ink/40'}`}>{title}</span>
          <div className="flex items-center gap-2">
            {!d.open && <span className="text-[13px] text-warm-gray">{labels.dayOff}</span>}
            <Switch on={d.open} onClick={() => setDay(i, { open: !d.open })} />
          </div>
        </div>
        {d.open && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <input type="time" value={d.from} disabled={allDay} onChange={(e) => setDay(i, { from: e.target.value || '09:00' })} className={timeInput} />
            <span className="text-warm-gray">—</span>
            <input type="time" value={d.to === '24:00' ? '23:59' : d.to} disabled={allDay} onChange={(e) => setDay(i, { to: e.target.value || '21:00' })} className={timeInput} />
            <button
              type="button"
              onClick={() => setDay(i, allDay ? { from: '09:00', to: '21:00' } : { from: '00:00', to: '23:59' })}
              className={`ml-auto h-9 rounded-full px-3 text-[13px] font-semibold ${allDay ? 'bg-rose text-white' : 'bg-ink/[0.05] text-ink/70'}`}
            >
              {labels.allDay}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2">
      <label className="flex items-center justify-between gap-3 px-1 py-1">
        <span className="text-[15px] font-medium text-ink">{labels.same}</span>
        <Switch
          on={same}
          onClick={() => {
            const next = !same;
            onSameChange(next);
            if (next) onChange(value.map(() => ({ ...value[0] })));
          }}
        />
      </label>
      {same ? row(0, labels.everyDay) : DAY_FULL.map((name, i) => row(i, name))}
    </div>
  );
}
