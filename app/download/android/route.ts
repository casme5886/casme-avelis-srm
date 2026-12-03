import { NextResponse } from 'next/server';

/** Merko Android ilovasi (APK) — doim eng oxirgi versiyaga yo'naltiradi. */
export function GET() {
  return NextResponse.redirect('https://github.com/casme5886/casme-avelis-srm/releases/latest/download/merko.apk', 302);
}
