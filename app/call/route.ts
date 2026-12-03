import { NextResponse } from 'next/server';

/**
 * Telegram Mini App ichida `tel:` havolasi ishlamaydi. Mini App bu sahifani
 * Telegram.WebApp.openLink orqali tashqi brauzerda ochadi, sahifa esa darhol
 * qo'ng'iroq oynasini chaqiradi.
 */
export function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('p') ?? '';
  const digits = raw.replace(/\D/g, '').slice(0, 15);
  if (digits.length < 7) return new NextResponse('Bad number', { status: 400 });
  const tel = `tel:+${digits}`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=${tel}"><title>+${digits}</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#F2F2F7}
a{display:inline-flex;align-items:center;gap:10px;padding:16px 28px;border-radius:999px;background:#4745DB;color:#fff;font-size:18px;font-weight:600;text-decoration:none}</style>
</head><body><a href="${tel}">📞 +${digits}</a><script>location.href=${JSON.stringify(tel)}</script></body></html>`;
  return new NextResponse(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
