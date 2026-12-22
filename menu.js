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
  // /guncel/ (ay ay) atlasın alt görünümüdür; gece yayını menüyü işaretsiz kopyalar
  if (!menu.querySelector('[aria-current]') && /^\/guncel\/(index\.html)?$/.test(location.pathname))
    menu.querySelector('nav a[href="/"]').setAttribute('aria-current', 'true');
  button.hidden = false;
})();
