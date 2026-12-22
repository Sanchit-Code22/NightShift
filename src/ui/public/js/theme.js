// Loaded before the page is drawn, so a stored theme does not flash.
(() => {
  try {
    const stored = localStorage.getItem('theme');
    if (stored === 'light' || stored === 'dark') document.documentElement.dataset.theme = stored;
  } catch {
    // Storage is blocked: the system's theme applies.
  }
})();
