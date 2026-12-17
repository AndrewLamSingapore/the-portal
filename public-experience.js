/* Mark active public navigation; all destinations remain available without JavaScript. */
(() => {
  document.querySelectorAll('.public-links a, .public-more-links a').forEach(link => {
    const target = new URL(link.href);
    if (target.origin === location.origin && target.pathname === location.pathname && !target.hash) link.setAttribute('aria-current', 'page');
  });
  // Retain dismissal behavior for any legacy pages still using a native menu.
  const menu = document.querySelector('.public-more');
  if (!menu) return;
  const summary = menu.querySelector('summary');
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      summary.focus();
    }
  });
  document.addEventListener('click', event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => { menu.open = false; }));
})();
