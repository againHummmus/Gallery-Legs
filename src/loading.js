const TIMEOUT = 20000; // ms: past this the museum opens with whatever has arrived
const TICK = 100;

/**
 * Tears the ticket in the middle of the screen as the parts load, then opens the museum.
 * parts: [{ weight, loaded }], loaded() being the share loaded so far, 0..1.
 * Resolves once the stub is off.
 */
export function showLoading(parts) {
  const screen = document.querySelector('#loading');
  const ticket = screen.querySelector('ticket-loader');
  const total = parts.reduce((sum, { weight }) => sum + weight, 0);
  const started = performance.now();
  let progress = 0;

  const timer = setInterval(() => {
    const late = performance.now() - started > TIMEOUT;
    const loaded = parts.reduce((sum, part) => sum + part.weight * part.loaded(), 0) / total;
    progress = late || loaded > 0.999 ? 1 : Math.max(progress, loaded); // never sewn back together
    ticket.progress = progress;
    if (progress === 1) clearInterval(timer);
  }, TICK);

  return new Promise((resolve) => {
    ticket.addEventListener('torn', () => {
      screen.classList.add('open');
      setTimeout(() => screen.remove(), 600); // after the fade in style.css
      resolve();
    }, { once: true });
  });
}

/** The share of promises settled so far. A failed one counts too: it is not worth waiting for. */
export function shareOf(promises) {
  let settled = 0;
  for (const promise of promises) promise.catch(() => {}).then(() => settled++);
  return () => settled / promises.length;
}
