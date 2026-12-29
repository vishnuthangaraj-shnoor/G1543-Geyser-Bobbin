/**
 * Geyser Bobbin (G1543) — Non-Blocking Step-by-Step Level Hints
 */

export function createHints() {
  const banner = typeof document !== 'undefined' ? document.getElementById('hint-banner') : null;
  const stepEl = typeof document !== 'undefined' ? document.getElementById('hint-step') : null;
  const textEl = typeof document !== 'undefined' ? document.getElementById('hint-text') : null;

  let hints = [];
  let index = 0;
  let dismissed = false;

  function render() {
    if (!banner) return;
    if (dismissed || hints.length === 0 || index >= hints.length) {
      banner.hidden = true;
      return;
    }
    if (stepEl) stepEl.textContent = `Hint ${index + 1}/${hints.length}`;
    if (textEl) textEl.textContent = hints[index].text || '';
    banner.hidden = false;
  }

  function loadLevel(level) {
    hints = Array.isArray(level?.hints) ? level.hints : [];
    index = 0;
    dismissed = false;
    render();
  }

  function advance() {
    if (dismissed || hints.length === 0) return;
    if (index < hints.length - 1) {
      index += 1;
      render();
    } else {
      dismiss();
    }
  }

  function dismiss() {
    dismissed = true;
    render();
  }

  function hide() {
    if (banner) banner.hidden = true;
  }

  function showIfActive() {
    render();
  }

  return Object.freeze({
    loadLevel,
    advance,
    dismiss,
    hide,
    showIfActive,
  });
}
