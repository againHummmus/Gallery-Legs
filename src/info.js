// The information page, written on the wall above the paintings, with the buttons
// leading up there and back.

// The arrow of the design's Back sign.
const ARROW_LEFT = `<svg viewBox="0 0 16.822 9.466" aria-hidden="true"><path d="M4.733 0L5.528 0.796L2.154 4.170H16.822V5.295H2.154L5.528 8.670L4.733 9.466L0 4.733L4.733 0Z"/></svg>`;

// Where the text hangs: one screen up, the top of its "i" this far over the paintings.
export const INFO_TOP = 751; // units
const INFO_WIDTH = 630;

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
  return {
    /** Shows the up or the back button; the text stays hung on the wall either way. */
    setOpen(isOpen) {
      if (shown === isOpen) return;
      shown = isOpen;
      document.body.classList.toggle('info-shown', isOpen);
      text.inert = !isOpen;
    },
    /** centreX: the wall point the text is centred on; screen mapping as for the plaques. */
    update(centreX, toScreenX, toScreenY, pixelsPerUnit) {
      const left = toScreenX(centreX - INFO_WIDTH / 2);
      const top = toScreenY(INFO_TOP);
      const visible = top < innerHeight && top + text.offsetHeight * pixelsPerUnit > 0;
      text.style.visibility = visible ? 'visible' : 'hidden';
      if (visible) text.style.transform = `translate(${left}px, ${top}px) scale(${pixelsPerUnit})`;
    },
  };
}
