import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { Draggable } from 'gsap/Draggable';
import { InertiaPlugin } from 'gsap/InertiaPlugin';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, SplitText, Draggable, InertiaPlugin);

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const EASE = 'expo.out';

const $$ = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll<T>(selector));
const rand = gsap.utils.random;

let lenis: Lenis | undefined;
let raf: ((time: number) => void) | undefined;
let page: AbortController | undefined;
let clock: number | undefined;
let draggables: Draggable[] = [];
let closeMenu: (() => void) | undefined;

/* =====================================================================
   Always-on behaviour: works with reduced motion too.
   ===================================================================== */

function startClock() {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const tick = () => $$('[data-clock]').forEach((el) => (el.textContent = format.format(new Date())));
  tick();
  clock = window.setInterval(tick, 1000);
}

function bindMenu(signal: AbortSignal) {
  const toggle = document.querySelector<HTMLElement>('[data-menu-toggle]');
  const menu = document.querySelector<HTMLElement>('[data-menu]');
  if (!toggle || !menu) return;
  const set = (open: boolean) => {
    menu.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Close' : 'Menu';
    if (open) lenis?.stop();
    else lenis?.start();
  };
  closeMenu = () => set(false);
  toggle.addEventListener('click', () => set(!menu.classList.contains('is-open')), { signal });
  $$('[data-menu-link]').forEach((a) => a.addEventListener('click', () => set(false), { signal }));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && set(false), { signal });
}

function bindCopy(signal: AbortSignal) {
  const lines = ['Copied! Talk soon.', 'Got it, in your clipboard.', 'Copied. Paste away.'];
  let n = 0;
  $$('[data-copy]').forEach((button) =>
    button.addEventListener('click', async () => {
      const value = button.dataset.copy ?? '';
      const note = document.querySelector<HTMLElement>('[data-copied]');
      try {
        await navigator.clipboard.writeText(value);
        if (note) note.textContent = lines[n++ % lines.length];
        if (!reduced) confetti(button);
      } catch {
        location.href = `mailto:${value}`;
      }
      window.setTimeout(() => note && (note.textContent = ''), 2600);
    }, { signal }),
  );
}

/** A burst of small paper shapes from an element. */
function confetti(from: HTMLElement) {
  const box = from.getBoundingClientRect();
  const colours = ['var(--mustard)', 'var(--cream)', 'var(--navy)', 'var(--maroon)'];
  for (let i = 0; i < 18; i++) {
    const bit = document.createElement('span');
    bit.className = 'confetti';
    bit.style.cssText = `position:fixed;z-index:120;pointer-events:none;left:${box.left + box.width / 2}px;top:${box.top + box.height / 2}px;width:${rand(8, 16, 1)}px;height:${rand(8, 16, 1)}px;background:${colours[i % colours.length]};border-radius:${i % 3 ? '50%' : '2px'};border:1.5px solid var(--ink)`;
    document.body.append(bit);
    gsap.to(bit, {
      x: rand(-220, 220), y: rand(-200, 40), rotation: rand(-360, 360), duration: rand(0.7, 1.2), ease: 'power3.out',
      onComplete: () => { gsap.to(bit, { y: '+=120', opacity: 0, duration: 0.6, ease: 'power1.in', onComplete: () => bit.remove() }); },
    });
  }
}

function bindTabs(signal: AbortSignal) {
  $$('[data-tabs]').forEach((root) => {
    const tabs = $$<HTMLButtonElement>('[data-tab]', root);
    const panels = $$('[data-panel]', root);
    const select = (index: number, focus = false) => {
      tabs.forEach((tab, i) => {
        const on = i === index;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        if (on && focus) tab.focus();
      });
      panels.forEach((panel, i) => {
        panel.hidden = i !== index;
        if (i === index && !reduced) {
          gsap.fromTo(panel.children, { opacity: 0, y: 20, scale: 0.7 }, { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: 'back.out(2)', stagger: 0.035, clearProps: 'transform' });
        }
      });
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(i), { signal });
      tab.addEventListener('keydown', (e) => {
        const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        select((i + step + tabs.length) % tabs.length, true);
      }, { signal });
    });
  });
}

function bindFlips(signal: AbortSignal) {
  $$('[data-flip]').forEach((card) => {
    const [front, back] = $$('.face', card);
    if (!front || !back) return;
    card.addEventListener('click', (e) => {
      if ((e.target as Element).closest('a')) return;
      const flipped = card.classList.toggle('is-flipped');
      front.inert = flipped;
      back.inert = !flipped;
      // Keep keyboard users on the face they just turned to.
      if ((e.target as Element).closest('[data-flip-toggle]')) {
        (flipped ? back : front).querySelector<HTMLElement>('[data-flip-toggle]')?.focus({ preventScroll: true });
      }
    }, { signal });
  });
}

function bindPeeks(signal: AbortSignal) {
  $$<HTMLButtonElement>('[data-peek-load]').forEach((button) =>
    button.addEventListener('click', () => {
      const url = button.dataset.peekLoad;
      if (!url) return;
      const frame = document.createElement('iframe');
      frame.src = url;
      frame.title = `${button.querySelector('.peek-name')?.textContent ?? 'Live'} preview`;
      frame.loading = 'eager';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      button.replaceWith(frame);
      frame.focus();
    }, { signal, once: true }),
  );
}

/** Stickers in the hero: drag them and toss them. */
function bindStickers() {
  const board = document.querySelector<HTMLElement>('[data-board]');
  if (!board) return;

  const makeDraggable = (el: HTMLElement) => {
    const [d] = Draggable.create(el, {
      type: 'x,y',
      bounds: board,
      inertia: !reduced,
      edgeResistance: 0.65,
      onPress() { if (!reduced) gsap.to(el, { scale: 1.12, duration: 0.25, ease: 'back.out(3)' }); },
      onDrag() { if (!reduced) gsap.to(el, { rotation: gsap.utils.clamp(-28, 28, this.deltaX * 2.4), duration: 0.4, overwrite: 'auto' }); },
      onRelease() { if (!reduced) gsap.to(el, { scale: 1, rotation: rand(-12, 12), duration: 0.9, ease: 'elastic.out(1, 0.4)' }); },
    });
    draggables.push(d);
  };

  $$('[data-drag]', board).forEach(makeDraggable);
}

/** Links to a section on this page scroll there and leave room for the fixed nav. */
const NAV_OFFSET = -100;
function bindAnchors(signal: AbortSignal) {
  document.addEventListener('click', (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href*="#"]');
    if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const url = new URL(link.href, location.href);
    if (url.pathname !== location.pathname || !url.hash) return;
    const target = url.hash === '#top' ? document.body : document.querySelector<HTMLElement>(url.hash);
    if (!target) return;
    e.preventDefault();
    // The open menu pauses scrolling, so close it before moving.
    closeMenu?.();
    history.replaceState(history.state, '', url.hash);
    if (lenis) lenis.scrollTo(target, { offset: url.hash === '#top' ? 0 : NAV_OFFSET, duration: 1.2, force: true });
    else window.scrollTo({ top: target.getBoundingClientRect().top + scrollY + (url.hash === '#top' ? 0 : NAV_OFFSET) });
  }, { signal, capture: true });
}

/** Arriving from another page with a #section: land below the nav, not under it. */
function jumpToHash() {
  const target = location.hash.length > 1 ? document.querySelector<HTMLElement>(location.hash) : null;
  if (!target) return;
  requestAnimationFrame(() => {
    const top = target.getBoundingClientRect().top + scrollY + NAV_OFFSET;
    if (lenis) lenis.scrollTo(top, { immediate: true, force: true });
    else window.scrollTo({ top });
  });
}

/* =====================================================================
   Motion
   ===================================================================== */

function smoothScroll() {
  lenis = new Lenis({ lerp: 0.11 });
  lenis.on('scroll', ScrollTrigger.update);
  raf = (time) => lenis?.raf(time * 1000);
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(0);
}

function preloader(): Promise<void> {
  const root = document.documentElement;
  if (!root.classList.contains('loading')) return Promise.resolve();
  const panel = document.querySelector<HTMLElement>('.preloader');
  const count = document.querySelector<HTMLElement>('[data-preload-count]');
  const bar = document.querySelector<HTMLElement>('[data-preload-bar]');
  try { sessionStorage.setItem('tiz-seen', '1'); } catch { /* private mode */ }
  if (!panel || !count || !bar) {
    root.classList.remove('loading');
    return Promise.resolve();
  }
  lenis?.stop();
  const state = { n: 0 };
  return new Promise((resolve) => {
    gsap
      .timeline({
        onComplete: () => {
          root.classList.remove('loading');
          gsap.set(panel, { clearProps: 'all' });
          lenis?.start();
        },
      })
      .to(state, {
        n: 100, duration: 1.3, ease: 'power2.inOut',
        onUpdate: () => (count.textContent = String(Math.round(state.n)).padStart(3, '0')),
      })
      .to(bar, { scaleX: 1, duration: 1.3, ease: 'power2.inOut' }, 0)
      .add(resolve)
      .to(panel, { clipPath: 'circle(0% at 50% 50%)', duration: 0.9, ease: 'expo.inOut' });
  });
}

function reveals() {
  // Lines that rise out of a mask.
  $$('[data-lines]').forEach((group) => {
    const lines = $$('.mask > *', group);
    gsap.to(lines, {
      y: 0, rotation: 0, duration: 1.1, ease: EASE, stagger: 0.09,
      delay: group.hasAttribute('data-hero') ? 0.1 : 0,
      scrollTrigger: { trigger: group, start: 'top 88%', once: true },
    });
  });

  // The red block behind the first name.
  const block = document.querySelector<HTMLElement>('[data-block]');
  if (block) gsap.from(block, { scaleX: 0, duration: 1.2, ease: 'expo.inOut', delay: 0.35 });

  // Fade and rise is CSS (so hover transforms keep working); this only adds the class, staggered.
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 94%', once: true,
    onEnter: (els) => els.forEach((el, i) => {
      (el as HTMLElement).style.setProperty('--d', `${i * 0.09}s`);
      el.classList.add('is-in');
    }),
  });

  // Hand-drawn strokes draw themselves.
  ScrollTrigger.batch('[data-draw]', {
    start: 'top 90%', once: true,
    onEnter: (els) => els.forEach((el) => el.classList.add('is-drawn')),
  });

  // Stickers and notes pop in with a wobble, landing on their own rotation.
  $$('[data-pop]').forEach((el, i) => {
    gsap.from(el, {
      scale: 0.3, rotation: '-=30', duration: 1.1, ease: 'elastic.out(1, 0.5)',
      delay: el.closest('[data-board]') ? 0.5 + i * 0.07 : 0,
      onStart: () => { el.style.opacity = '1'; },
      scrollTrigger: { trigger: el, start: 'top 92%', once: true },
    });
  });

  // Paragraph whose words light up as it is scrolled through.
  $$('[data-scrub]').forEach((el) => {
    const split = SplitText.create(el, { type: 'words', aria: 'none' });
    gsap.fromTo(split.words, { opacity: 0.15 }, {
      opacity: 1, ease: 'none', stagger: 0.05,
      scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 55%', scrub: 0.6 },
    });
  });

  // Counters.
  $$('[data-count]').forEach((el) => {
    const target = Number(el.dataset.count);
    if (!Number.isFinite(target)) return;
    const state = { n: 0 };
    el.textContent = '0';
    gsap.to(state, {
      n: target, duration: 1.8, ease: 'power3.out',
      onUpdate: () => (el.textContent = String(Math.round(state.n))),
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
    });
  });

  // Decorations that turn as you scroll past.
  $$('[data-spin]').forEach((el, i) => {
    gsap.to(el, {
      rotation: i % 2 ? -300 : 300, ease: 'none',
      scrollTrigger: { trigger: el.closest('section, footer') ?? el, start: 'top bottom', end: 'bottom top', scrub: 1 },
    });
  });

  // The hero spiral turns as the page leaves.
  const spiral = document.querySelector('.s-spiral svg');
  if (spiral) gsap.to(spiral, { rotation: 540, ease: 'none', scrollTrigger: { trigger: '[data-board]', start: 'top top', end: 'bottom top', scrub: 1 } });
}

/** Off-duty cards can be picked up and tossed around (desktop only, so phones can still scroll). */
function dragCards() {
  if (!finePointer) return;
  $$('[data-drag-card]').forEach((card) => {
    const [d] = Draggable.create(card, {
      type: 'x,y',
      inertia: true,
      bounds: card.closest('section') ?? undefined,
      edgeResistance: 0.8,
      onPress() { gsap.to(card, { scale: 1.04, duration: 0.25 }); },
      onDrag() { gsap.to(card, { rotation: gsap.utils.clamp(-14, 14, this.deltaX * 1.5), duration: 0.4, overwrite: 'auto' }); },
      onRelease() { gsap.to(card, { scale: 1, rotation: rand(-6, 6), duration: 0.9, ease: 'elastic.out(1, 0.45)' }); },
    });
    draggables.push(d);
  });
}

function pointerEffects(signal: AbortSignal) {
  if (!finePointer) return;

  // Magnetic elements drift toward the pointer.
  $$('[data-magnetic]').forEach((el) => {
    const x = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' });
    const y = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
    el.addEventListener('pointermove', (e) => {
      const box = el.getBoundingClientRect();
      x((e.clientX - box.left - box.width / 2) * 0.35);
      y((e.clientY - box.top - box.height / 2) * 0.35);
    }, { signal });
    el.addEventListener('pointerleave', () => { x(0); y(0); }, { signal });
  });

  // Cards tilt toward the pointer.
  $$('[data-tilt]').forEach((el) => {
    gsap.set(el, { transformPerspective: 1200 });
    const rx = gsap.quickTo(el, 'rotationX', { duration: 0.6, ease: 'power3' });
    const ry = gsap.quickTo(el, 'rotationY', { duration: 0.6, ease: 'power3' });
    el.addEventListener('pointermove', (e) => {
      const box = el.getBoundingClientRect();
      rx(((e.clientY - box.top) / box.height - 0.5) * -6);
      ry(((e.clientX - box.left) / box.width - 0.5) * 7);
    }, { signal });
    el.addEventListener('pointerleave', () => { rx(0); ry(0); }, { signal });
  });
}

/* =====================================================================
   Lifecycle (Astro swaps the page on navigation)
   ===================================================================== */

function init() {
  (window as unknown as { __tiz: boolean }).__tiz = true;
  page = new AbortController();
  startClock();
  bindMenu(page.signal);
  bindCopy(page.signal);
  bindTabs(page.signal);
  bindFlips(page.signal);
  bindPeeks(page.signal);
  bindStickers();
  bindAnchors(page.signal);
  if (reduced) { jumpToHash(); return; }

  smoothScroll();
  dragCards();
  pointerEffects(page.signal);
  jumpToHash();
  preloader().then(reveals);
}

function destroy() {
  page?.abort();
  window.clearInterval(clock);
  draggables.forEach((d) => d.kill());
  draggables = [];
  ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
  if (raf) gsap.ticker.remove(raf);
  lenis?.destroy();
  lenis = undefined;
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', destroy);
// The swap replaces <html> attributes, so restore the flag the hidden initial states depend on.
document.addEventListener('astro:after-swap', () => {
  if (!reduced) document.documentElement.classList.add('js');
});
