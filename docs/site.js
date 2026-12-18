// Theme toggle shared by every page. The stored choice ('mpb-theme', the same key
// the old site used) wins; otherwise the OS setting. The inline snippet in each
// page's <head> applies it before first paint; this wires up the button.
(function () {
  const root = document.documentElement;
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;

  // Moon offers dark mode, sun offers light. The word hides on phones (site.css)
  // so the nav fits; the icon and aria-label stay.
  const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>';

  function label() {
    const dark = root.classList.contains('dark');
    btn.innerHTML = (dark ? SUN : MOON) + '<span class="theme-word">' + (dark ? 'Light' : 'Dark') + '</span>';
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  }

  btn.addEventListener('click', function () {
    const dark = root.classList.toggle('dark');
    try { localStorage.setItem('mpb-theme', dark ? 'dark' : 'light'); } catch { /* storage blocked: session only */ }
    label();
    document.dispatchEvent(new CustomEvent('mpb-theme'));
  });
  label();
})();
