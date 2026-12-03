import { NextResponse } from 'next/server';

/** "Merko Kassa" Windows o'rnatuvchisi — doim eng oxirgi versiya. */
export function GET() {
  return NextResponse.redirect('https://github.com/casme5886/casme-avelis-srm/releases/download/kassa-win-latest/MerkoKassa-Setup.exe', 302);
}
