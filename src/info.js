// The information page, written on the wall above the paintings, with the buttons
// leading up there and back.

// The arrow of the design's Back sign.
const ARROW_LEFT = `<svg viewBox="0 0 16.822 9.466" aria-hidden="true"><path d="M4.733 0L5.528 0.796L2.154 4.170H16.822V5.295H2.154L5.528 8.670L4.733 9.466L0 4.733L4.733 0Z"/></svg>`;

// Where the text hangs: one screen up, the top of its "i" this far over the paintings.
export const INFO_TOP = 751; // units
const INFO_WIDTH = 630;
const FONT = 16; // its text, in units on a large screen
const MIN_FONT = 15; // screen pixels: on a small screen it is drawn larger than the wall around it
const MARGIN = 16; // screen pixels kept free at the sides and the bottom
const UNDER_BACK = 60; // screen pixels: no higher than this, clear of the Back sign

function element(tag, className, html = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.innerHTML = html;
  return node;
}

/** onOpen / onClose: called when the visitor asks to go up to the text or back down. */
export function createInfo({ onOpen, onClose }) {
  // The text itself is in index.html, where search engines read it without running scripts.
  const text = document.querySelector('.info-text');
  const open = element('button', 'info-open', 'i');
  open.setAttribute('aria-label', 'About this site');
  const back = element('button', 'info-back', `${ARROW_LEFT}<span>Back</span>`);
  open.addEventListener('click', onOpen);
  back.addEventListener('click', onClose);
  document.body.append(open, back);

  let shown = null;
  let width = 0;
  return {
    /** Shows the up or the back button; the text stays hung on the wall either way. */
    setOpen(isOpen) {
      if (shown === isOpen) return;
      shown = isOpen;
      document.body.classList.toggle('info-shown', isOpen);
      text.inert = !isOpen;
    },
    /**
     * centreX: the wall point the text is centred on; toScreenX/Y: as for the plaques;
     * scale: screen pixels per unit at rest; restingTop: the text's screen top once up there.
     */
    update(centreX, toScreenX, toScreenY, scale, restingTop) {
      // Readable, and no wider than the screen.
      const zoom = Math.max(scale, MIN_FONT / FONT);
      const fitted = Math.min(INFO_WIDTH, (innerWidth - MARGIN * 2) / zoom);
      if (fitted !== width) {
        width = fitted;
        text.style.width = `${width}px`;
      }
      // Too tall to hang where it should: it hangs higher, and what still does not fit scrolls.
      const bottom = innerHeight - MARGIN;
      const top = Math.max(UNDER_BACK, Math.min(restingTop, bottom - text.scrollHeight * zoom));
      text.style.maxHeight = `${(bottom - top) / zoom}px`;
      const screenTop = toScreenY(INFO_TOP) + top - restingTop; // moves with the wall
      const left = toScreenX(centreX) - (width * zoom) / 2;
      const visible = screenTop < innerHeight && screenTop + text.offsetHeight * zoom > 0;
      text.style.visibility = visible ? 'visible' : 'hidden';
      if (visible) text.style.transform = `translate(${left}px, ${screenTop}px) scale(${zoom})`;
    },
  };
}
