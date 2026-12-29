// PcCode tooltips on the test-analysis pages (elements with class "pc-tooltip" and a
// data-tooltip attribute; the rows are built with innerHTML, so this listens on the document).
// The tooltip is one fixed-position box on <body>, so it is never clipped by a scrolling table
// container or hidden under a sticky table header (the old CSS ::after tooltip was). Text only.
(function () {
  let box = null;

  function ensureBox() {
    if (box) return box;
    box = document.createElement('div');
    box.className = 'pc-tooltip-box';
    box.setAttribute('role', 'tooltip');
    box.hidden = true;
    document.body.appendChild(box);
    return box;
  }

  function show(target) {
    const text = (target.getAttribute('data-tooltip') || '').trim() || 'No PC details recorded';
    const el = ensureBox();
    el.textContent = text;
    el.hidden = false;
    const r = target.getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight, gap = 6;
    let top = r.top - h - gap;
    if (top < 4) top = r.bottom + gap; // no room above: show below
    let left = Math.min(r.left, window.innerWidth - w - 4);
    el.style.top = `${Math.max(4, top)}px`;
    el.style.left = `${Math.max(4, left)}px`;
  }

  function hide() { if (box) box.hidden = true; }

  const tipOf = (event) => event.target && event.target.closest ? event.target.closest('.pc-tooltip') : null;
  document.addEventListener('mouseover', (event) => { const t = tipOf(event); if (t) show(t); });
  document.addEventListener('mouseout', (event) => {
    const t = tipOf(event);
    if (t && !t.contains(event.relatedTarget)) hide();
  });
  document.addEventListener('focusin', (event) => { const t = tipOf(event); if (t) show(t); });
  document.addEventListener('focusout', (event) => { if (tipOf(event)) hide(); });
  window.addEventListener('scroll', hide, true);
})();
