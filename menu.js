(() => {
  const menu = document.getElementById('ia-menu');
  const button = menu.querySelector('button');
  const toggle = open => {
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Kapat ×' : 'Menü ☰';
  };
  button.addEventListener('click', () => toggle(button.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('keydown', e => {
    if (e.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
      toggle(false);
      button.focus();
    }
  });
  menu.querySelector('nav').addEventListener('click', () => toggle(false));
  // il sayfaları menüyü işaretsiz kopyalar; gece yayınında /guncel/ da öyle
  if (!menu.querySelector('[aria-current]')) {
    const yol = location.pathname, ust = yol.startsWith('/il/') ? '/il/' : /^\/guncel\/(index\.html)?$/.test(yol) ? '/' : '';
    if (ust) menu.querySelector('nav a[href="' + ust + '"]').setAttribute('aria-current', yol === ust ? 'page' : 'true');
  }
  button.hidden = false;
})();
