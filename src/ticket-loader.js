// A ticket whose stub tears off as far as loading has come:
// <ticket-loader progress="0.4"></ticket-loader>, progress from 0 to 1.
// Fires "torn" once the stub has come off and fallen.

const TOP = 110, BOTTOM = 230, SEAM = 300, HEIGHT = BOTTOM - TOP;

const GAP = 0.36;     // how wide the tear opens
const TILT = 0.0036;  // how far the stub leans to the right
const MIN_TEAR_TIME = 900; // ms, however fast everything loads

const seam = (side) => {
  const p = [];
  for (let y = TOP; y < BOTTOM; y += 15) p.push([SEAM, y], [SEAM, y + 2], [SEAM + side * 5, y + 7.5], [SEAM, y + 13]);
  return [...p, [SEAM, BOTTOM]];
};
const path = (pts) => 'M' + pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L') + 'Z';

// Splits long sides into short ones, so that they can bend.
const split = (pts, step = 8) => pts.flatMap((a, i) => {
  const b = pts[(i + 1) % pts.length];
  const n = Math.max(1, Math.ceil(Math.abs(b[1] - a[1]) / step));
  return Array.from({ length: n }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
});

// Points below the end of the tear stay put, those above it bend away.
const bend = (front) => ([x, y]) => {
  const d = front - y;
  if (d <= 0) return [x, y];
  const u = x - SEAM, a = d * TILT;
  return [SEAM + GAP * d * d / (d + 14) + u * Math.cos(a), y + u * Math.sin(a)];
};

// A stretch of an edge between two heights: the shadow follows every tooth and notch.
const LEFT = seam(1);
const RIGHT = [[388, 110], [400, 122], [400, 152], [390, 162], [390, 178], [400, 188], [400, 218], [388, 230]];
const slice = (edge, from, to) => {
  const at = (y) => {
    const i = Math.max(1, edge.findIndex((p) => p[1] >= y)), [a, b] = [edge[i - 1], edge[i]];
    return [b[1] === a[1] ? b[0] : a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y];
  };
  return [at(from), ...edge.filter(([, y]) => y > from && y < to), at(to)];
};

const STUB = split([...seam(1), [388, 230], [400, 218], [400, 188], [390, 178], [390, 162], [400, 152], [400, 122], [388, 110]]);
const BASE = split([[350, 208], [400, 214], [400, 218], [388, 230], ...slice(LEFT, 215, 230).reverse()]);
const BARS = [[324, 6], [335, 3], [343, 8], [356, 3], [364, 4], [373, 3]]
  .map(([x, w]) => split([[x, 132], [x + w, 132], [x + w, 200], [x, 200]]));
const MAIN = [[82, 110], ...seam(-1), [82, 230], [70, 218], [70, 188], [80, 178], [80, 162], [70, 152], [70, 122]];

const MAIN_BASE = [[70, 206], [130, 214], [210, 203], [295, 212], ...slice(seam(-1), 215, 230), [82, 230], [70, 218]];

// "LOADING" in tall cut-out letters, drawn so as not to wait for a font.
const LOADING = 'M185 126L189.3 126L189.3 166.5L196.4 166.5L196.4 172L185 172ZM203.5 126L209.5 126L212.7 129.2L212.7 168.8L209.5 172L203.5 172L200.3 168.8L200.3 129.2ZM204.6 131.5L208.4 131.5L208.4 166.5L204.6 166.5ZM216.6 172L216.6 129.2L219.8 126L225.8 126L229 129.2L229 172L224.7 172L224.7 157L220.9 157L220.9 172ZM220.9 131.5L224.7 131.5L224.7 151.5L220.9 151.5ZM232.8 126L241 126L245.2 130.2L245.2 167.8L241 172L232.8 172ZM237.2 131.5L240.9 131.5L240.9 166.5L237.2 166.5ZM249.1 126L253.4 126L253.4 172L249.1 172ZM257.3 126L261.6 126L265.4 151L265.4 126L269.7 126L269.7 172L265.4 172L261.6 147L261.6 172L257.3 172ZM276.8 126L282.8 126L286 129.2L286 141L281.7 141L281.7 131.5L277.9 131.5L277.9 166.5L281.7 166.5L281.7 154L279.9 154L279.9 148.5L286 148.5L286 168.8L282.8 172L276.8 172L273.6 168.8L273.6 129.2Z';

const HTML = `
  <style>
    :host { display: inline-block; width: 240px;
      --ticket: #b7d68c; --ticket-shade: #a2c376; --stub: #c5e19d; --fold: #0f1f17; --fold-opacity: .3; --ink: #34463a; --light: #f4f2e8 }
    svg { display: block; width: 100%; height: auto; overflow: visible } /* the stub falls out of it */
  </style>
  <svg viewBox="55 95 360 150" aria-hidden="true">
    <path fill="var(--ticket)" d="${path(MAIN)}"/>
    <path fill="var(--ticket-shade)" d="${path(MAIN_BASE)}"/>
    <path fill="var(--ink)" d="M98 148L131 127L164 148V154H98ZM104 159H112V187H104ZM120 159H128V187H120ZM136 159H144V187H136ZM151 159H159V187H151ZM98 192H164V199H98Z"/>
    <path fill="var(--ink)" fill-rule="evenodd" d="${LOADING}"/>
    <path fill="var(--light)" d="M185 181H226L232 187V193L226 199H185Z"/>
    <path fill="var(--ink)" d="M241 187H286V193H241Z"/>
    <g id="stub">
      <path id="paper" fill="var(--stub)"/>
      <path id="base" fill="var(--ticket-shade)"/>
      <path id="bars" fill="var(--ink)"/>
      <path id="fold" fill="var(--fold)" fill-opacity="var(--fold-opacity)"/>
    </g>
  </svg>`;

class TicketLoader extends HTMLElement {
  static observedAttributes = ['progress'];
  #shown = 0; #target = 0; #fall = 0; #last = 0; #raf = 0; #el = null;

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = HTML;
    this.#el = Object.fromEntries(['stub', 'paper', 'base', 'fold', 'bars'].map((id) => [id, root.getElementById(id)]));
    this.#draw();
  }
  connectedCallback() {
    this.setAttribute('role', 'progressbar');
    if (!this.hasAttribute('aria-label')) this.setAttribute('aria-label', 'Loading');
    this.setAttribute('aria-valuemin', 0);
    this.setAttribute('aria-valuemax', 100);
    this.setAttribute('aria-valuenow', Math.round(this.#target * 100));
    this.#start();
  }
  disconnectedCallback() { cancelAnimationFrame(this.#raf); this.#raf = 0; }

  get progress() { return this.#target; }
  set progress(v) { this.setAttribute('progress', v); }

  attributeChangedCallback(_, __, v) {
    this.#target = Math.min(1, Math.max(0, Number(v) || 0));
    if (this.#target < 1) this.#fall = 0;
    if (this.isConnected) { this.setAttribute('aria-valuenow', Math.round(this.#target * 100)); this.#start(); }
  }

  #start() { if (!this.#raf) { this.#last = performance.now(); this.#raf = requestAnimationFrame(this.#tick); } }

  #tick = (now) => {
    const dt = Math.min(50, Math.max(0, now - this.#last)); this.#last = now; this.#raf = 0;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Follow the real progress smoothly, even when it comes in jumps.
    const left = this.#target - this.#shown;
    this.#shown = calm || Math.abs(left) < 0.002 ? this.#target : this.#shown + Math.min(left * (1 - Math.exp(-dt / 140)), dt / MIN_TEAR_TIME);
    let torn = false;
    if (this.#shown === 1 && this.#fall < 1) {
      this.#fall = calm ? 1 : Math.min(1, this.#fall + dt / 750);
      torn = this.#fall === 1;
    }
    this.#draw();
    if (this.#shown !== this.#target || (this.#shown === 1 && this.#fall < 1)) this.#raf = requestAnimationFrame(this.#tick);
    if (torn) this.dispatchEvent(new CustomEvent('torn', { bubbles: true }));
  };

  #draw() {
    const e = this.#el, front = TOP + HEIGHT * this.#shown, b = bend(front);
    const put = (el, shapes) => el.setAttribute('d', shapes.map((s) => path(s.map(b))).join(''));
    put(e.paper, [STUB]);
    put(e.base, [BASE]);
    put(e.bars, BARS);
    // Shadow of the fold: a translucent facet right above the end of the tear.
    const up = (k) => Math.max(TOP, front - k);
    if (this.#shown > 0 && this.#shown < 1) {
      put(e.fold, [split([...slice(LEFT, up(9), front), ...slice(RIGHT, up(26), front).reverse()], 4)]);
      e.fold.setAttribute('opacity', Math.min(1, this.#shown / 0.06, (1 - this.#shown) / 0.1));
    } else e.fold.setAttribute('d', '');
    const f = this.#fall;
    e.stub.setAttribute('transform', f ? `translate(${10 * f} ${-28 * f + 78 * f * f}) rotate(${26 * f} 350 190)` : '');
    e.stub.setAttribute('opacity', f < 0.55 ? 1 : (1 - f) / 0.45);
  }
}
if (!customElements.get('ticket-loader')) customElements.define('ticket-loader', TicketLoader);
