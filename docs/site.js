// Theme toggle shared by every page. The stored choice ('mpb-theme', the same key
// the old site used) wins; otherwise the OS setting. The inline snippet in each
// page's <head> applies it before first paint; this wires up the button.
(function () {
  const root = document.documentElement;
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;

  function label() {
    const dark = root.classList.contains('dark');
    btn.textContent = dark ? 'Light' : 'Dark';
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
