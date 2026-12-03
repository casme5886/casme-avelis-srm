import { closeShiftAction, getOpenShiftForTillAction, openShiftAction } from '@/lib/actions/pos';
import { fail, handle, ok } from '@/lib/kassa/http';

export const dynamic = 'force-dynamic';

/** Smena: { action: 'open', tillId, openingCash } yoki { action: 'close', shiftId, closingCash }. */
export async function POST(req: Request) {
  return handle(async () => {
    const b = (await req.json().catch(() => ({}))) as Record<string, any>;
    if (b.action === 'open') {
      if (!b.tillId) return fail('Kassa tanlanmagan');
      const existing = await getOpenShiftForTillAction(String(b.tillId));
      if (existing) return ok({ id: (existing as any).id, already: true });
      const data = await openShiftAction({ tillId: String(b.tillId), openingCash: Math.max(0, Number(b.openingCash) || 0) });
      const row = Array.isArray(data) ? data[0] : data;
      const id = (row as any)?.out_shift_id ?? (row as any)?.id ?? row;
      return ok({ id });
    }
    if (b.action === 'close') {
      if (!b.shiftId) return fail('Smena topilmadi');
      const r = await closeShiftAction({ shiftId: String(b.shiftId), closingCash: Math.max(0, Number(b.closingCash) || 0) });
      return ok({ expected: Number((r as any)?.out_expected_cash ?? 0), difference: Number((r as any)?.out_difference ?? 0) });
    }
    return fail("Noma'lum amal");
  });
}
