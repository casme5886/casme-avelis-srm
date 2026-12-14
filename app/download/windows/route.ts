import { NextResponse } from 'next/server';

/** Windows dasturi hozircha to'xtatilgan — sayt bosh sahifasidagi ilovalar bo'limiga qaytaramiz. */
export function GET(req: Request) {
  return NextResponse.redirect(new URL('/#ilovalar', req.url), 302);
}
