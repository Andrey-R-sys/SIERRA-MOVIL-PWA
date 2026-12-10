(() => {
  const storageKey = 'sierra_theme';
  const root = document.documentElement;
  let initialTheme = 'light';

  try {
    if (localStorage.getItem(storageKey) === 'dark') initialTheme = 'dark';
  } catch {
    // La apariencia sigue disponible si el navegador deshabilita el almacenamiento.
  }

  // Aplicar antes de cargar el CSS conserva la preferencia desde la primera pintura.
  root.dataset.theme = initialTheme;

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('btn-theme');
    const status = document.getElementById('theme-status');
    const paint = (theme) => {
      root.dataset.theme = theme;
      button.setAttribute('aria-pressed', String(theme === 'dark'));
    };

    paint(initialTheme);
    button.addEventListener('click', () => {
      const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      paint(theme);
      status.hidden = false;
      try {
        localStorage.setItem(storageKey, theme);
        status.textContent = 'Preferencia guardada en este navegador.';
      } catch {
        status.textContent = 'El navegador no permite guardar esta preferencia entre sesiones.';
      }
    });
  }, { once: true });
})();
