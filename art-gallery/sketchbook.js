/* ------------------------------------------------------------------
   Sketchbook: a mini closed book sits in the gallery's bottom-right
   corner; clicking it opens a full-screen sketchbook whose pages turn.
   Pages are listed in SPREADS below: edit captions or order freely.
   A page is { img, tape?, tilt?, note? } or { title, sub } for text.
   tape: true = a print with its own coloured background, taped in.
   ------------------------------------------------------------------ */
const SPREADS = [
  { caption: 'Contents, of a sort',
    left:  { title: 'Sketchbook', sub: 'drawings, studies & loose ends' },
    right: { img: '06-space-buns', note: 'warm-up' } },
  { caption: 'Buckle · two studies',
    left:  { img: '01-buckle-blue' },
    right: { img: '02-buckle-pink', tape: true, tilt: 1.5 } },
  { caption: 'Sideways glance',
    left:  { img: '05-glance-pencil' },
    right: { img: '04-glance-ink' } },
  { caption: 'Reach · Over the shoulder',
    left:  { img: '03-reach' },
    right: { img: '07-over-the-shoulder' } },
  { caption: 'Gust · Afternoon',
    left:  { img: '08-gust' },
    right: { img: '09-afternoon', tape: true, tilt: -1.2 } },
  { caption: 'Rose · Blue hour',
    left:  { img: '14-rose', tape: true, tilt: 1 },
    right: { img: '15-blue-hour', tape: true, tilt: -1.6 } },
  { caption: 'Off the hook · Coral rider',
    left:  { img: '11-tea', tape: true, tilt: -1 },
    right: { img: '13-coral-rider', tape: true, tilt: 1.4 } },
  { caption: 'In bloom · Unplugged',
    left:  { img: '10-in-bloom', tape: true, tilt: 1.2 },
    right: { img: '12-unplugged' } },
];

const CSS = `
#sb-mini {
  position: fixed; right: 26px; bottom: 26px; z-index: 7; width: 62px; height: 82px; padding: 0; border: 0;
  background: none; cursor: pointer; perspective: 500px; transition: opacity .3s, transform .3s;
}
#sb-mini .sb-m-book { position: absolute; inset: 0; transform-style: preserve-3d; transform: rotateY(-18deg) rotateX(6deg); transition: transform .4s cubic-bezier(.2,.8,.2,1); }
#sb-mini:hover .sb-m-book, #sb-mini:focus-visible .sb-m-book { transform: rotateY(-8deg) rotateX(4deg) translateY(-3px); }
#sb-mini .sb-m-pages { position: absolute; inset: 3px 0 3px 4px; background: repeating-linear-gradient(90deg, #f6f1e6 0 2px, #e4dccb 2px 3px); border-radius: 2px 4px 4px 2px; transform: translateZ(-6px); box-shadow: 0 16px 22px -10px rgba(40,40,60,.45); }
#sb-mini .sb-m-cover {
  position: absolute; inset: 0; border-radius: 3px 6px 6px 3px; transform-origin: left center; transition: transform .45s cubic-bezier(.2,.8,.2,1);
  background: linear-gradient(90deg, rgba(0,0,0,.28) 0 5px, transparent 7px), #2f4bc4;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.08), 0 2px 4px rgba(0,0,0,.2);
  display: grid; place-items: center;
}
#sb-mini:hover .sb-m-cover, #sb-mini:focus-visible .sb-m-cover { transform: rotateY(-28deg); }
#sb-mini .sb-m-cover i { position: absolute; top: 0; bottom: 0; right: 10px; width: 3px; background: #1b2a73; }
#sb-mini .sb-m-cover b { font: italic 400 10px/1 var(--serif, Georgia, serif); color: #f3efe6; background: rgba(255,255,255,.12); padding: 3px 5px; border-radius: 2px; transform: translateX(-3px); }
#sb-mini .sb-m-label { position: absolute; right: 0; bottom: -20px; white-space: nowrap; font: 11px/1 var(--sans, sans-serif); letter-spacing: .14em; text-transform: uppercase; color: #6f685f; opacity: 0; transform: translateY(-4px); transition: opacity .25s, transform .25s; pointer-events: none; }
#sb-mini:hover .sb-m-label, #sb-mini:focus-visible .sb-m-label { opacity: 1; transform: none; }
body.inspecting #sb-mini, body:not(.entered) #sb-mini { opacity: 0; pointer-events: none; transform: translateY(10px); }

#sb {
  position: fixed; inset: 0; z-index: 30; background: #e7eaee; overflow: hidden; touch-action: pan-y;
  display: grid; grid-template-rows: auto 1fr auto; justify-items: center;
  opacity: 0; visibility: hidden; transition: opacity .45s ease, visibility .45s;
  --blue: #2f55d4; --pw: min(41vw, 400px, calc((100vh - 230px) * .75)); --ph: calc(var(--pw) * 4 / 3);
}
#sb.open { opacity: 1; visibility: visible; }
#sb .sb-top { padding-top: clamp(18px, 4vh, 40px); text-align: center; position: relative; z-index: 1; }
#sb .sb-eyebrow { font: 500 11px/1 var(--sans, sans-serif); letter-spacing: .32em; text-transform: uppercase; color: #8d939c; }
#sb .sb-word {
  position: absolute; left: 50%; top: clamp(36px, 7vh, 70px); transform: translateX(-50%); white-space: nowrap; pointer-events: none;
  font: 600 clamp(64px, 13vw, 168px)/1 var(--sans, sans-serif); letter-spacing: -.035em; color: var(--blue); filter: blur(7px); opacity: .78;
}
#sb .sb-stage { position: relative; width: 100%; display: grid; place-items: center; perspective: 2200px; z-index: 2; }
#sb .sb-book {
  position: relative; width: calc(var(--pw) * 2); height: var(--ph); transform-style: preserve-3d;
  transform: rotateX(var(--rx, 10deg)) rotateY(var(--ry, 0deg)) translateY(var(--lift, 26px)) scale(var(--sc, .94));
  transition: transform .7s cubic-bezier(.2,.8,.2,1);
}
#sb.open .sb-book { --lift: 0px; --sc: 1; }
#sb .sb-shadow { position: absolute; left: 4%; right: 4%; bottom: -4%; height: 16%; background: radial-gradient(closest-side, rgba(45,55,80,.32), transparent); filter: blur(8px); transform: translateZ(-30px); }
#sb .sb-page, #sb .sb-leaf > div {
  position: absolute; top: 0; width: var(--pw); height: var(--ph); overflow: hidden;
  background-color: #f7f2e7;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .45 0 0 0 0 .4 0 0 0 0 .3 0 0 0 .07 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E");
}
#sb .sb-left  { left: 0; border-radius: 6px 0 0 6px; box-shadow: -1px 2px 0 #ddd4c2, -2px 4px 0 #e9e2d4, 0 1px 3px rgba(0,0,0,.08); }
#sb .sb-right { left: var(--pw); border-radius: 0 6px 6px 0; box-shadow: 1px 2px 0 #ddd4c2, 2px 4px 0 #e9e2d4, 0 1px 3px rgba(0,0,0,.08); }
#sb .sb-page::after, #sb .sb-leaf > div::after { content: ''; position: absolute; inset: 0; pointer-events: none; }
#sb .sb-left::after, #sb .sb-leaf .sb-back::after { background: linear-gradient(90deg, rgba(255,255,255,.12), transparent 30%, transparent 82%, rgba(90,70,40,.10) 94%, rgba(60,45,25,.28)); }
#sb .sb-right::after, #sb .sb-leaf .sb-front::after { background: linear-gradient(270deg, rgba(255,255,255,.12), transparent 30%, transparent 82%, rgba(90,70,40,.10) 94%, rgba(60,45,25,.28)); }
#sb .sb-leaf { position: absolute; top: 0; width: var(--pw); height: var(--ph); transform-style: preserve-3d; z-index: 3; }
#sb .sb-leaf > div { left: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
#sb .sb-leaf .sb-front { border-radius: 0 6px 6px 0; }
#sb .sb-leaf .sb-back { transform: rotateY(180deg); border-radius: 6px 0 0 6px; }
#sb .sb-leaf.prev .sb-front { border-radius: 6px 0 0 6px; }
#sb .sb-leaf.prev .sb-back { border-radius: 0 6px 6px 0; }
#sb .sb-leaf.prev .sb-front::after { background: linear-gradient(90deg, rgba(255,255,255,.12), transparent 30%, transparent 82%, rgba(90,70,40,.10) 94%, rgba(60,45,25,.28)); }
#sb .sb-leaf.prev .sb-back::after { background: linear-gradient(270deg, rgba(255,255,255,.12), transparent 30%, transparent 82%, rgba(90,70,40,.10) 94%, rgba(60,45,25,.28)); }
#sb .sb-dim { position: absolute; inset: 0; background: rgba(40,35,25,.22); opacity: 0; pointer-events: none; z-index: 2; }

#sb .sb-fill { position: absolute; inset: 7% 8%; display: grid; place-items: center; }
#sb .sb-fill img { max-width: 100%; max-height: 100%; display: block; mix-blend-mode: multiply; user-select: none; -webkit-user-drag: none; }
#sb .sb-print { position: relative; transform: rotate(var(--tilt, 0deg)); box-shadow: 0 1px 2px rgba(60,45,25,.25), 0 6px 14px -6px rgba(60,45,25,.3); }
#sb .sb-print img { mix-blend-mode: normal; max-height: calc(var(--ph) * .78); }
#sb .sb-tape { position: absolute; width: 34%; height: 9%; min-height: 16px; background: rgba(233, 219, 170, .72); box-shadow: 0 1px 1px rgba(0,0,0,.05); mix-blend-mode: multiply; }
#sb .sb-tape.t1 { top: -4%; left: 50%; transform: translateX(-50%) rotate(-3deg); }
#sb .sb-tape.t2 { bottom: -3%; right: -6%; width: 26%; transform: rotate(-38deg); background: rgba(196, 214, 236, .7); }
#sb .sb-note { position: absolute; bottom: 4.5%; right: 9%; font: italic 400 clamp(12px, 1.5vw, 15px)/1 var(--serif, Georgia, serif); color: #8a7f70; }
#sb .sb-date { position: absolute; top: 5%; right: 7%; text-align: center; color: #c33b2c; font: 600 9px/1.15 var(--sans, sans-serif); letter-spacing: .08em; }
#sb .sb-date b { display: block; width: 26px; height: 26px; margin: 0 auto 3px; border: 2px solid #c33b2c; border-radius: 3px; font: 600 13px/22px var(--serif, Georgia, serif); opacity: .85; }
#sb .sb-titlepage { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; gap: 10px; text-align: center; padding: 12%; }
#sb .sb-titlepage h2 { margin: 0; font: italic 400 clamp(30px, 4.4vw, 48px)/1 var(--serif, Georgia, serif); color: var(--blue); }
#sb .sb-titlepage p { margin: 0; font: 400 clamp(12px, 1.4vw, 14px)/1.4 var(--serif, Georgia, serif); color: #8a7f70; }
#sb .sb-titlepage hr { width: 40px; border: 0; border-top: 1.5px solid var(--blue); opacity: .5; margin: 6px 0 0; }

#sb .sb-bottom { padding-bottom: clamp(16px, 4vh, 36px); text-align: center; z-index: 2; }
#sb .sb-caption { font: 500 11px/1 var(--sans, sans-serif); letter-spacing: .3em; text-transform: uppercase; color: #6d7480; min-height: 11px; transition: opacity .3s; }
#sb .sb-count { margin-top: 10px; font: 11px/1 var(--sans, sans-serif); letter-spacing: .2em; color: #a3a9b2; }
#sb .sb-arrow {
  position: absolute; top: 50%; z-index: 4; width: 54px; height: 80px; margin-top: -40px; border: 0; background: none; cursor: pointer; color: #5a6270;
  display: grid; place-items: center; transition: transform .2s, opacity .2s;
}
#sb .sb-arrow svg { width: 18px; height: 40px; }
#sb .sb-arrow:hover { transform: scale(1.12); color: var(--blue); }
#sb .sb-arrow:focus-visible { outline: 1.5px solid var(--blue); outline-offset: -6px; border-radius: 10px; }
#sb .sb-arrow:disabled { opacity: .2; cursor: default; transform: none; }
#sb .sb-arrow.l { left: clamp(4px, 2vw, 28px); }
#sb .sb-arrow.r { right: clamp(4px, 2vw, 28px); }
#sb .sb-close {
  position: absolute; top: 16px; right: 18px; z-index: 5; border: 1px solid rgba(40,50,70,.14); background: rgba(255,255,255,.7); border-radius: 999px;
  padding: 8px 14px; font: 13px/1 var(--sans, sans-serif); color: #333a45; cursor: pointer;
}
#sb .sb-close:hover { background: #fff; }
@media (max-width: 640px) {
  #sb .sb-arrow { top: auto; bottom: 18px; margin: 0; }
  #sb { --pw: min(48vw, calc((100vh - 260px) * .75)); }
  #sb .sb-eyebrow { visibility: hidden; }
  #sb .sb-date { font-size: 7px; }
  #sb .sb-date b { width: 18px; height: 18px; font-size: 10px; line-height: 15px; border-width: 1.5px; }
  #sb-mini { right: 18px; bottom: 22px; }
}
@media (prefers-reduced-motion: reduce) { #sb .sb-book { transition: none; } }
`;

const chevron = d => `<svg viewBox="0 0 18 40" fill="none" stroke="currentColor" stroke-width="1.4"><path d="${d}"/></svg>`;

export function initSketchbook({ onOpen, onClose } = {}) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);

  const mini = document.createElement('button');
  mini.id = 'sb-mini'; mini.setAttribute('aria-label', 'Open the sketchbook');
  mini.innerHTML = `<div class="sb-m-book"><div class="sb-m-pages"></div><div class="sb-m-cover"><i></i><b>sketches</b></div></div><span class="sb-m-label">Sketchbook</span>`;

  const sb = document.createElement('div');
  sb.id = 'sb'; sb.setAttribute('role', 'dialog'); sb.setAttribute('aria-label', 'Sketchbook'); sb.setAttribute('aria-hidden', 'true');
  sb.innerHTML = `
    <div class="sb-top"><div class="sb-eyebrow">Drawings · studies · loose ends</div></div>
    <div class="sb-word" aria-hidden="true">Sketchbook</div>
    <div class="sb-stage">
      <div class="sb-book">
        <div class="sb-shadow"></div>
        <div class="sb-page sb-left"></div>
        <div class="sb-page sb-right"></div>
      </div>
    </div>
    <div class="sb-bottom"><div class="sb-caption"></div><div class="sb-count"></div></div>
    <button class="sb-arrow l" aria-label="Previous pages">${chevron('M16 2 L3 20 L16 38')}</button>
    <button class="sb-arrow r" aria-label="Next pages">${chevron('M2 2 L15 20 L2 38')}</button>
    <button class="sb-close">Back to gallery ✕</button>`;
  document.body.append(mini, sb);

  const book = sb.querySelector('.sb-book');
  const left = sb.querySelector('.sb-left'), right = sb.querySelector('.sb-right');
  const caption = sb.querySelector('.sb-caption'), count = sb.querySelector('.sb-count');
  const prevBtn = sb.querySelector('.sb-arrow.l'), nextBtn = sb.querySelector('.sb-arrow.r');
  let at = 0, busy = false, isOpen = false;

  // preload every page image once
  for (const s of SPREADS) for (const p of [s.left, s.right]) if (p.img) new Image().src = `art/${p.img}.jpg`;

  function fill(el, page, i, side) {
    el.innerHTML = '';
    if (page.title) {
      el.innerHTML = `<div class="sb-titlepage"><h2>${page.title}</h2><hr><p>${page.sub ?? ''}</p></div>`;
    } else {
      const f = document.createElement('div'); f.className = 'sb-fill';
      const img = `<img src="art/${page.img}.jpg" alt="" draggable="false">`;
      f.innerHTML = page.tape
        ? `<div class="sb-print" style="--tilt:${page.tilt ?? 0}deg">${img}<span class="sb-tape t1"></span><span class="sb-tape t2"></span></div>`
        : img;
      el.append(f);
      if (page.note) el.insertAdjacentHTML('beforeend', `<div class="sb-note">${page.note}</div>`);
    }
    if (side === 'right') el.insertAdjacentHTML('beforeend', `<div class="sb-date"><b>${i + 1}</b>no. ${String(i + 1).padStart(2, '0')}</div>`);
    el.insertAdjacentHTML('beforeend', '<div class="sb-dim"></div>');
  }

  function label() {
    caption.textContent = SPREADS[at].caption;
    count.textContent = `${String(at + 1).padStart(2, '0')} / ${String(SPREADS.length).padStart(2, '0')}`;
    prevBtn.disabled = at === 0; nextBtn.disabled = at === SPREADS.length - 1;
  }
  function show(i) { at = i; fill(left, SPREADS[i].left, i, 'left'); fill(right, SPREADS[i].right, i, 'right'); label(); }

  function turn(dir) {
    const to = at + dir;
    if (busy || to < 0 || to >= SPREADS.length) return;
    busy = true;
    const fwd = dir > 0;
    const leaf = document.createElement('div');
    leaf.className = 'sb-leaf' + (fwd ? '' : ' prev');
    leaf.style.left = fwd ? 'var(--pw)' : '0';
    leaf.style.transformOrigin = fwd ? 'left center' : 'right center';
    const front = document.createElement('div'); front.className = 'sb-front';
    const back = document.createElement('div'); back.className = 'sb-back';
    if (fwd) { fill(front, SPREADS[at].right, at, 'right'); fill(back, SPREADS[to].left, to, 'left'); }
    else     { fill(front, SPREADS[at].left, at, 'left');   fill(back, SPREADS[to].right, to, 'right'); }
    leaf.append(front, back);
    book.append(leaf);

    // the page revealed underneath, and the page the leaf lands on
    const under = fwd ? right : left, land = fwd ? left : right;
    fill(under, fwd ? SPREADS[to].right : SPREADS[to].left, to, fwd ? 'right' : 'left');
    caption.style.opacity = 0;

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dur = reduce ? 1 : 900, sign = fwd ? -1 : 1;
    const anim = leaf.animate([
      { transform: 'rotateY(0deg) translateZ(1px)' },
      { transform: `rotateY(${sign * 90}deg) translateZ(1px) scaleX(1.02) skewY(${sign * -1.5}deg)`, offset: .5 },
      { transform: `rotateY(${sign * 180}deg) translateZ(1px)` },
    ], { duration: dur, easing: 'cubic-bezier(.45,.05,.25,1)' });
    // shade the pages the leaf passes over
    under.querySelector('.sb-dim').animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur * .75, easing: 'ease-out' });
    land.querySelector('.sb-dim').animate([{ opacity: 0 }, { opacity: 0 }, { opacity: .9 }], { duration: dur, easing: 'ease-in' });
    front.querySelector('.sb-dim').animate([{ opacity: 0 }, { opacity: .55 }], { duration: dur / 2, fill: 'forwards' });
    back.querySelector('.sb-dim').animate([{ opacity: .55 }, { opacity: .55 }, { opacity: 0 }], { duration: dur });

    anim.onfinish = () => {
      fill(land, fwd ? SPREADS[to].left : SPREADS[to].right, to, fwd ? 'left' : 'right');
      leaf.remove();
      at = to; label(); caption.style.opacity = 1;
      busy = false;
    };
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    onOpen?.();
    show(at);
    sb.setAttribute('aria-hidden', 'false');
    document.body.classList.add('book-open');
    requestAnimationFrame(() => sb.classList.add('open'));
    sb.querySelector('.sb-close').focus({ preventScroll: true });
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    sb.classList.remove('open');
    sb.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('book-open');
    onClose?.();
    mini.focus({ preventScroll: true });
  }

  mini.addEventListener('click', e => { e.stopPropagation(); open(); });
  sb.querySelector('.sb-close').onclick = close;
  prevBtn.onclick = () => turn(-1);
  nextBtn.onclick = () => turn(1);
  // click the right page to go on, the left page to go back
  left.addEventListener('click', () => turn(-1));
  right.addEventListener('click', () => turn(1));

  addEventListener('keydown', e => {
    if (!isOpen) return;
    if (e.key === 'ArrowRight' || e.key === ' ') turn(1);
    else if (e.key === 'ArrowLeft') turn(-1);
    else if (e.key === 'Escape') close();
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  // swipe on touch
  let sx = null;
  sb.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') sx = e.clientX; });
  sb.addEventListener('pointerup', e => {
    if (sx == null) return;
    const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 40) turn(dx < 0 ? 1 : -1);
  });

  // the book leans gently toward the pointer
  sb.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
    book.style.setProperty('--ry', `${(x * 7).toFixed(2)}deg`);
    book.style.setProperty('--rx', `${(10 - y * 6).toFixed(2)}deg`);
  });

  return { open, close };
}
