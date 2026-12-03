import { NextResponse } from 'next/server';

/** "Merko Kassa" (internetsiz kassa) APK — doim eng oxirgi versiya. */
export function GET() {
  return NextResponse.redirect('https://github.com/casme5886/casme-avelis-srm/releases/download/kassa-latest/merko-kassa.apk', 302);
}
