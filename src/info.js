// The information page, written on the wall above the paintings, with the buttons
// leading up there and back.

// The arrow of the design's Back sign.
const ARROW_LEFT = `<svg viewBox="0 0 16.822 9.466" aria-hidden="true"><path d="M4.733 0L5.528 0.796L2.154 4.170H16.822V5.295H2.154L5.528 8.670L4.733 9.466L0 4.733L4.733 0Z"/></svg>`;

// Where the text hangs: one screen up, the top of its "i" this far over the paintings.
export const INFO_TOP = 751; // units
const INFO_WIDTH = 630;

const TEXT = `
  <div class="info-mark" aria-hidden="true">i</div>
  <h1>Museum walk</h1>
  <p>Welcome! This is an endless wall of a museum you can stroll along. The works are public domain pieces from the collection of the Art Institute of Chicago.</p>
  <h2>How to walk</h2>
  <p>A / D, the arrow keys or the mouse wheel. On a phone, hold the left or right side of the screen. Click a painting to step closer, then scroll to look at the details. Click again to step back. Click the small label next to a work to read it.</p>
  <h2>The collection</h2>
  <p>Images and data come from the <a href="https://api.artic.edu/docs/" target="_blank" rel="noopener">Art Institute of Chicago API</a>. All works shown are in the public domain. This is an independent project, not affiliated with the museum.</p>
  <h2>Your visit</h2>
  <p>The site remembers where you stopped (in a cookie on your device), so next time you continue from the same painting. Nothing else is stored or tracked.</p>
  <p class="info-credits">Made by Yana Pridannikova · contact <a href="mailto:ahhummmus@gmail.com">ahhummmus@gmail.com</a></p>`;


function element(tag, className, html = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.innerHTML = html;
  return node;
}

/** onOpen / onClose: called when the visitor asks to go up to the text or back down. */
export function createInfo({ onOpen, onClose }) {
  const text = element('article', 'info-text', TEXT);
  text.setAttribute('aria-label', 'About this site');
  const open = element('button', 'info-open', 'i');
  open.setAttribute('aria-label', 'About this site');
  const back = element('button', 'info-back', `${ARROW_LEFT}<span>Back</span>`);
  open.addEventListener('click', onOpen);
  back.addEventListener('click', onClose);
  document.body.append(text, open, back);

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
      text.style.visibility = visible ? '' : 'hidden';
      if (visible) text.style.transform = `translate(${left}px, ${top}px) scale(${pixelsPerUnit})`;
    },
  };
}
