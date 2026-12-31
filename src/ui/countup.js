// Numbers that count up from 0 when a screen opens (PER-358): <b data-n="12"> or <b data-n="95" data-fmt="time">. Ease-out, 700 ms, staggered; none with reduced motion.
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function countUp(box, ms = 700) {
  const els = [...box.querySelectorAll('[data-n]')];
  const show = (e, v) => { e.textContent = e.dataset.fmt === 'time' ? time(v) : String(Math.round(v)); };
  if (calm() || typeof requestAnimationFrame !== 'function') { for (const e of els) show(e, +e.dataset.n); return; }
  const t0 = performance.now();
  els.forEach((e) => show(e, 0));
  const tick = (now) => {
    let more = false;
    els.forEach((e, i) => {
      const k = Math.min(1, Math.max(0, (now - t0 - i * 120) / ms)), n = +e.dataset.n;
      show(e, n * (1 - (1 - k) ** 3)); if (k < 1) more = true;
    });
    if (more) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
