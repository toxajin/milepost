// iOS may resize just the visual viewport when the keyboard opens. The native
// dialog still lays out against the full screen, so constrain its scroll area.
export function fitDialog(dialog: HTMLDialogElement) {
  const viewport = window.visualViewport;
  if (!viewport) return;
  let frame = 0;
  function update() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!dialog.open || !viewport || viewport.scale !== 1) {
        reset();
        return;
      }
      const height = Math.round(viewport.height);
      if (height < window.innerHeight - 80) {
        const top = Math.round(viewport.offsetTop);
        dialog.style.setProperty('--keyboard-top', top + 'px');
        dialog.style.setProperty(
          '--keyboard-bottom',
          Math.max(0, window.innerHeight - height - top) + 'px',
        );
        dialog.style.setProperty('--keyboard-height', Math.max(1, height - 16) + 'px');
      } else {
        reset();
      }
      const field = document.activeElement;
      if (
        !(field instanceof HTMLElement) ||
        !dialog.contains(field) ||
        !field.matches('input, select, textarea')
      )
        return;
      const bounds = dialog.getBoundingClientRect();
      const rect = field.getBoundingClientRect();
      if (rect.bottom > bounds.bottom - 12 || rect.top < bounds.top + 12)
        field.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
  }
  function reset() {
    for (const property of ['--keyboard-top', '--keyboard-bottom', '--keyboard-height'])
      dialog.style.removeProperty(property);
  }
  update();
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  dialog.addEventListener('focusin', update);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener('resize', update);
    viewport.removeEventListener('scroll', update);
    dialog.removeEventListener('focusin', update);
    reset();
  };
}
