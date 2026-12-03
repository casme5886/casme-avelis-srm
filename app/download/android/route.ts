import { NextResponse } from 'next/server';

/** Android ilova — endi bitta: Merko (sayt + internetsiz kassa). */
export function GET() {
  return NextResponse.redirect('https://github.com/casme5886/casme-avelis-srm/releases/download/kassa-latest/merko-kassa.apk', 302);
}
