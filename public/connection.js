(function (global) {
  const configured = global.SIERRA_CONFIG?.apiBaseUrl || '';
  const origin = configured ? new URL(configured).origin : global.location.origin;
  if (configured && !configured.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(configured)) {
    throw new Error('El servidor publicado debe usar HTTPS.');
  }
  global.SierraConnection = {
    origin,
    configured: Boolean(configured) || !global.location.hostname.endsWith('.github.io'),
    url: (pathname) => new URL(pathname, origin).href,
    async json(pathname, options = {}) {
      const response = await fetch(new URL(pathname, origin), { ...options, signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`El servicio respondió ${response.status}.`);
      return response.json();
    }
  };
})(globalThis);
