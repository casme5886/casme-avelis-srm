/* eslint-disable @next/next/no-img-element */

/**
 * Ilova ochilishidagi animatsiya (Billz uslubida): belgi paydo bo'ladi,
 * chapga surilib yonidan "merko" yozuvi chiqadi, so'ng ekran so'nadi.
 * Server HTML'ida bor — JS yuklanishini kutmaydi. DOM'dan o'chirilmaydi
 * (React hydratsiyasi buzilmasin), faqat yashiriladi. Sessiyada bir marta,
 * faqat telefonda yoki o'rnatilgan ilovada; sayt, kabinet va Mini App'da yo'q.
 */
const SCRIPT = `(function(){try{
var el=document.getElementById('mk-splash');if(!el)return;
var p=location.pathname, standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
var skip=sessionStorage.getItem('mk-splash')||p==='/'||p.indexOf('/c')===0||p.indexOf('/tg')===0||p.indexOf('/oferta')===0||p.indexOf('/privacy')===0||(!standalone&&innerWidth>=768)||matchMedia('(prefers-reduced-motion: reduce)').matches;
if(skip)return;
sessionStorage.setItem('mk-splash','1');el.style.display='flex';
setTimeout(function(){el.classList.add('mk-out');setTimeout(function(){el.style.display='none'},380)},1650);
}catch(e){var x=document.getElementById('mk-splash');if(x)x.style.display='none';}})();`;

const CSS = `
#mk-splash{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483000;display:none;align-items:center;justify-content:center;background:#fff;transition:opacity .35s ease}
.dark #mk-splash{background:#000}
#mk-splash.mk-out{opacity:0;pointer-events:none}
#mk-splash .mk-row{display:flex;align-items:center}
#mk-splash .mk-mark{height:58px;width:auto;animation:mk-pop .45s cubic-bezier(.2,.9,.3,1.25) both}
#mk-splash .mk-wrap{display:block;overflow:hidden;max-width:0;animation:mk-reveal .6s cubic-bezier(.65,0,.35,1) .55s forwards}
#mk-splash .mk-word{display:block;height:42px;width:auto;margin-left:12px;transform:translateX(-24px);opacity:0;animation:mk-word .6s cubic-bezier(.2,.8,.2,1) .62s forwards}
#mk-splash .mk-word-d{display:none}
.dark #mk-splash .mk-word-l{display:none}
.dark #mk-splash .mk-word-d{display:block}
@keyframes mk-pop{0%{transform:scale(.55);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes mk-reveal{to{max-width:220px}}
@keyframes mk-word{to{transform:none;opacity:1}}
`;

export function Splash() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div id="mk-splash" aria-hidden="true" suppressHydrationWarning>
        <div className="mk-row">
          <img className="mk-mark" src="/brand/merko-mark.png" alt="" />
          <span className="mk-wrap">
            <img className="mk-word mk-word-l" src="/brand/merko-word.png" alt="" />
            <img className="mk-word mk-word-d" src="/brand/merko-word-light.png" alt="" />
          </span>
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
    </>
  );
}
