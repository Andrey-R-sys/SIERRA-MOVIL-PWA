// Sierra Móvil PWA — Cliente principal (C1 a C11)
(() => {
  const PREF_MUNICIPALITY_KEY = 'sierra_municipality_filter';
  const PREF_TAB_KEY = 'sierra_last_tab';

  let catalog = { stands: [], routes: [], drivers: [] };
  let userCoords = null; // { latitude, longitude, source }
  let deferredInstallPrompt = null;
  let waitingWorker = null;
  let swRegistration = null;

  const $ = (id) => document.getElementById(id);
  const api = window.SierraConnection;
  if (!api.configured) {
    $('btn-push').disabled = true;
    $('service-status').textContent = 'Consultas disponibles. Las fichas de ruta, los envíos y las alertas se habilitarán al conectar el servicio.';
  }
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

  // --- C6: Splash ---
  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => $('splash-screen')?.classList.add('hidden'), 650);
  });

  // --- C1 & C5: Navegación CSR ---
  function switchView(viewName) {
    document.querySelectorAll('.view').forEach((el) => el.classList.remove('active'));
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    const target = $(`view-${viewName}`);
    if (target) target.classList.add('active');
    document.body.dataset.view = viewName;
    if (viewName === 'unidades') window.SierraMap.show();
    window.scrollTo(0, 0);
    localStorage.setItem(PREF_TAB_KEY, viewName);
  }

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  document.querySelectorAll('[data-open-view]').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.openView)));

  // --- C3: Estado de red ---
  function updateNetworkUI() {
    const online = navigator.onLine;
    const pill = $('net-status');
    pill.textContent = online ? 'En línea' : 'Sin conexión';
    pill.classList.toggle('offline', !online);
    $('offline-banner').classList.toggle('hidden', online);
  }
  window.addEventListener('online', () => {
    updateNetworkUI();
    syncPendingRequests();
  });
  window.addEventListener('offline', updateNetworkUI);
  updateNetworkUI();

  // --- C6: Instalación PWA ---
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    $('btn-install').classList.remove('hidden');
  });

  $('btn-install').addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    $('btn-install').classList.add('hidden');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    $('btn-install').classList.add('hidden');
  });

  $('btn-install-help').addEventListener('click', () => {
    alert('Para instalar Sierra Móvil:\n• Android/Chrome/Edge: usa el botón "Instalar Sierra Móvil" o el menú del navegador -> Instalar aplicación.\n• iPhone/iPad (Safari): toca Compartir y luego "Agregar a pantalla de inicio".');
  });

  // --- C7: Preferencias en localStorage ---
  const prefSelect = $('pref-municipality');
  prefSelect.value = localStorage.getItem(PREF_MUNICIPALITY_KEY) || 'ALL';
  prefSelect.addEventListener('change', () => {
    localStorage.setItem(PREF_MUNICIPALITY_KEY, prefSelect.value);
    $('pref-saved-msg').textContent = `Filtro guardado: ${prefSelect.value === 'ALL' ? 'Toda la Sierra Gorda' : prefSelect.value}`;
    renderAll();
  });

  // --- Distancia Haversine (C11) ---
  function distanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return (R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2);
  }

  // --- C11: Elemento físico (Geolocalización) + alternativa si se niega el permiso ---
  function applyManualLocation() {
    const [lat, lon] = $('manual-location').value.split(',').map(Number);
    userCoords = { latitude: lat, longitude: lon, source: 'manual' };
    window.SierraMap.locate(userCoords);
    $('geo-status').textContent = 'Ubicación manual activa';
    $('geo-status').className = 'badge badge-warn';
    renderStands();
  }

  $('manual-location').addEventListener('change', applyManualLocation);

  $('btn-geo').addEventListener('click', () => {
    if (!('geolocation' in navigator)) {
      $('manual-geo-box').classList.remove('hidden');
      applyManualLocation();
      return;
    }
    $('geo-status').textContent = 'Consultando GPS...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        userCoords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          source: 'gps'
        };
        window.SierraMap.locate(userCoords);
        $('manual-geo-box').classList.add('hidden');
        $('geo-status').textContent = `GPS activo (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`;
        $('geo-status').className = 'badge badge-ok';
        renderStands();
      },
      () => {
        // Alternativa obligatoria si el usuario niega el permiso
        $('manual-geo-box').classList.remove('hidden');
        applyManualLocation();
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });

  // --- C4 & C7: Carga de catálogo (API -> JSON estático -> IndexedDB) ---
  async function loadCatalog() {
    try {
      const res = await fetch(api.url('/api/catalog'), { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error('API no disponible');
      catalog = await res.json();
      await window.SierraDB.saveCatalog('main', catalog);
    } catch {
      $('service-status').textContent = 'Catálogo disponible. Los envíos quedarán pendientes hasta conectar con el servicio.';
      const cached = await window.SierraDB.getCatalog('main');
      if (cached) catalog = cached;
      else {
        const res = await fetch('./data/catalog.json');
        if (!res.ok) throw new Error('No hay catálogo guardado. Abre la app con conexión una primera vez.');
        catalog = await res.json();
        await window.SierraDB.saveCatalog('main', catalog);
      }
    }
    renderAll();
    window.SierraMap.update(catalog);
    if (document.body.dataset.view === 'unidades') window.SierraMap.show();
  }

  function filterByMunicipality(items) {
    const m = prefSelect.value;
    if (m === 'ALL') return items;
    return items.filter((item) => !item.municipality || item.municipality === m);
  }

  function renderStands() {
    const list = filterByMunicipality(catalog.stands || []);
    $('stands-list').innerHTML = list
      .map((s) => {
        const dist = userCoords
          ? `<span class="badge badge-ok">A ${distanceKm(userCoords.latitude, userCoords.longitude, s.latitude, s.longitude)} km</span>`
          : `<span class="badge">Activa GPS o punto manual</span>`;
        return `
          <article class="card">
            <h3>${s.name}</h3>
            <p class="muted">${s.locationName} · <strong>${s.municipality}</strong></p>
            <p>${dist} · Taxis activos: <strong>${s.activeTaxisCount}/${s.capacity}</strong></p>
            <a class="btn btn-outline btn-sm" href="tel:${s.phone}">Llamar base (${s.phone})</a>
          </article>`;
      })
      .join('');
  }

  async function renderRoutes() {
    const favs = await window.SierraDB.getFavorites();
    const favIds = new Set(favs.map((f) => f.id));

    $('routes-list').innerHTML = (catalog.routes || [])
      .map((r) => {
        const isFav = favIds.has(r.id);
        return `
          <article class="card route-card">
            <div class="route-heading"><span class="route-code" style="background:${r.routeColor}">${escapeHtml(r.routeCode)}</span><div><h2>${escapeHtml(r.operator)}</h2><p>${escapeHtml(r.name)}</p></div></div>
            ${(r.itineraries || []).map(it => `<div class="itinerary"><strong>${escapeHtml(it.departureTime)} hrs</strong><span class="badge">${escapeHtml(it.busNumber)}</span><p>Chofer: ${escapeHtml(it.driverName)} · ${it.estimatedDurationMinutes} min</p></div>`).join('')}
            <p class="muted">Tarifa de ejemplo: $${Number(r.fareMxn)} MXN</p>
            <div class="actions">
              ${api.configured ? `<a class="btn btn-primary btn-sm" href="${api.url('/ficha/' + encodeURIComponent(r.id))}">Ver ficha de ruta</a>` : '<span class="badge">Ficha pendiente de conectar el servicio</span>'}
              <button class="btn btn-outline btn-sm fav-btn" data-id="${r.id}" data-name="${escapeHtml(r.name)}" type="button">
                ${isFav ? 'Quitar favorito' : 'Guardar favorito'}
              </button>
            </div>
          </article>`;
      })
      .join('');

    document.querySelectorAll('.fav-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await window.SierraDB.toggleFavorite({ id: btn.dataset.id, name: btn.dataset.name, kind: 'route' });
        await renderRoutes();
        await renderFavorites();
      });
    });
  }

  function renderDrivers() {
    const search = $('driver-search').value.trim().toLocaleLowerCase('es');
    const list = filterByMunicipality(catalog.drivers || []).filter(d => `${d.driverName} ${d.unitNumber} ${d.phone}`.toLocaleLowerCase('es').includes(search));
    $('drivers-list').innerHTML = list
      .map(
        (d) => `
        <article class="driver-card">
          <div class="driver-top"><div class="avatar">${escapeHtml(d.driverName.split(' ').slice(0,2).map(n => n[0]).join(''))}${d.driverPhoto ? `<img src="${escapeHtml(d.driverPhoto)}" alt="" loading="lazy" onerror="this.remove()" />` : ''}</div><div class="driver-info"><h3>${escapeHtml(d.driverName)}<span class="online-dot"></span></h3><div class="driver-tags"><span class="badge">${d.type === 'QRORIDE' ? 'Qroride' : 'Taxi local'}</span><span class="badge badge-ok">${escapeHtml(d.status)}</span></div><p>Unidad #${escapeHtml(d.unitNumber)}</p></div><span class="rating">★ ${Number(d.rating).toFixed(1)}</span></div>
          <p class="driver-place">${SierraIcons.icon('pin')}${escapeHtml(d.baseSite)}</p>
          <div class="driver-actions"><a class="btn btn-primary" href="tel:${escapeHtml(d.phone)}">${SierraIcons.icon('phone')} Llamar</a><button type="button" class="text-button driver-profile-btn" data-driver="${escapeHtml(d.id)}">Ver perfil ${SierraIcons.icon('arrow')}</button></div>
        </article>`
      )
      .join('');
    document.querySelectorAll('.driver-profile-btn').forEach(button => button.addEventListener('click', () => {
      const driver = catalog.drivers.find(d => d.id === button.dataset.driver);
      $('profile-content').innerHTML = `<div class="avatar profile-avatar">${escapeHtml(driver.driverName.split(' ').slice(0,2).map(n => n[0]).join(''))}</div><h2 id="profile-title">${escapeHtml(driver.driverName)}</h2><p>${escapeHtml(driver.vehicleModel)}</p><p>Unidad #${escapeHtml(driver.unitNumber)} · ${escapeHtml(driver.plates)}</p><p>${escapeHtml(driver.baseSite)}</p><span class="badge">Perfil de demostración del proyecto original</span><div class="actions"><a class="btn btn-primary" href="tel:${escapeHtml(driver.phone)}">Llamar</a><button id="locate-driver" class="btn btn-outline" type="button">Ver en mapa</button></div>`;
      $('driver-profile').showModal();
      $('locate-driver').addEventListener('click', () => { $('driver-profile').close(); switchView('unidades'); SierraMap.focus(driver); });
    }));
  }
  $('driver-search').addEventListener('input', renderDrivers);
  $('driver-profile').querySelector('.dialog-close').addEventListener('click', () => $('driver-profile').close());

  async function renderFavorites() {
    const favs = await window.SierraDB.getFavorites();
    $('favorites-list').innerHTML = favs.length
      ? `<ul style="margin:0; padding-left:1.1rem;">${favs.map((f) => `<li>${api.configured ? `<a href="${api.url('/ficha/' + encodeURIComponent(f.id))}">${escapeHtml(f.name)}</a>` : escapeHtml(f.name)}</li>`).join('')}</ul>`
      : 'Aún no has guardado rutas o choferes favoritos.';
  }

  async function renderAll() {
    renderStands();
    await renderRoutes();
    renderDrivers();
    await renderFavorites();
    await refreshSyncStatus();
  }

  // --- C8: Background Sync sin duplicados ---
  async function refreshSyncStatus() {
    const queue = await window.SierraDB.getSyncQueue();
    $('sync-status').textContent = queue.length
      ? `${queue.length} solicitud(es) pendiente(s) en IndexedDB esperando sincronización.`
      : 'Sin solicitudes pendientes por sincronizar.';
  }

  async function syncPendingRequests() {
    const queue = await window.SierraDB.getSyncQueue();
    for (const item of queue) {
      try {
        const res = await fetch(api.url('/api/sync/requests'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item),
          signal: AbortSignal.timeout(15000)
        });
        if (res.ok) await window.SierraDB.removeSyncItem(item.idempotencyKey);
      } catch {
        break;
      }
    }
    const remaining = await window.SierraDB.getSyncQueue();
    if (remaining.length && swRegistration && 'sync' in swRegistration) {
      try { await swRegistration.sync.register('sync-sierra-requests'); } catch { /* Se conserva la cola y el botón manual. */ }
    }
    await refreshSyncStatus();
    return remaining.length;
  }

  $('btn-force-sync').addEventListener('click', syncPendingRequests);

  $('ride-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = e.target.querySelector('button[type="submit"]');
    button.disabled = true;
    $('ride-form-msg').textContent = 'Guardando solicitud...';
    try {
    const idempotencyKey = crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const entry = {
      idempotencyKey,
      passenger: $('ride-passenger').value.trim(),
      origin: $('ride-origin').value.trim(),
      destination: $('ride-destination').value.trim(),
      notes: $('ride-notes').value.trim(),
      createdAt: new Date().toISOString()
    };
    if (![entry.passenger, entry.origin, entry.destination].every(Boolean)) throw new Error('Completa nombre, origen y destino.');

    await window.SierraDB.enqueueSync(entry);
    e.target.reset();
    await refreshSyncStatus();

    const pending = await syncPendingRequests();
    $('ride-form-msg').textContent = pending
      ? `Solicitud guardada en este dispositivo (ID: ${idempotencyKey.slice(0, 8)}). Pendiente de envío; se reintentará al recuperar el servicio.`
      : `Solicitud sincronizada (ID: ${idempotencyKey.slice(0, 8)}).`;
    } catch (error) { $('ride-form-msg').textContent = `No se pudo guardar: ${error.message}`; }
    finally { button.disabled = false; }
  });

  // --- C10: Push Notifications ---
  let pushTestToken;

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
  }

  $('btn-push').addEventListener('click', async () => {
    if (!('Notification' in window) || !('PushManager' in window) || !swRegistration) {
      $('push-status').textContent = 'Este navegador no soporta notificaciones Push.';
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      $('push-status').textContent = 'Permiso de notificaciones denegado.';
      return;
    }
    try {
      const { publicKey } = await api.json('/api/push/public-key');
      const subscription = await swRegistration.pushManager.getSubscription() || await swRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });
      const { testToken } = await api.json('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription)
      });
      if (typeof testToken !== 'string' || !testToken) throw new Error('No se recibió autorización para probar las alertas.');
      pushTestToken = testToken;
      $('push-status').textContent = 'Alertas Push de Sierra Móvil activadas.';
      $('btn-push-test').classList.remove('hidden');
    } catch (err) {
      $('push-status').textContent = `No se pudo activar Push: ${err.message}`;
    }
  });

  $('btn-push-test').addEventListener('click', async () => {
    try {
    const subscription = await swRegistration.pushManager.getSubscription();
      if (!subscription || !pushTestToken) throw new Error('Activa las alertas antes de enviar una prueba.');
    const result = await api.json('/api/push/send', {
      method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pushTestToken },
      body: JSON.stringify({
          subscriptionEndpoint: subscription.endpoint
      })
    });
    $('push-status').textContent = result.sent ? 'Alerta enviada al servicio Push de este dispositivo.' : 'No se entregó ninguna alerta.';
    } catch (error) { $('push-status').textContent = `No se pudo enviar: ${error.message}`; }
  });

  // --- C3 & C9: Registro y actualización del Service Worker ---
  async function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    let previousController = navigator.serviceWorker.controller;
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      const currentController = navigator.serviceWorker.controller;
      const replaced = previousController && currentController && currentController !== previousController;
      previousController = currentController;
      if (replaced && !refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
    swRegistration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });

    if (swRegistration.waiting) {
      waitingWorker = swRegistration.waiting;
      $('update-banner').classList.remove('hidden');
    }

    swRegistration.addEventListener('updatefound', () => {
      const newWorker = swRegistration.installing;
      if (!newWorker) return;
      newWorker.addEventListener('statechange', () => {
        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
          waitingWorker = newWorker;
          $('update-banner').classList.remove('hidden');
        }
      });
    });

    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'SYNC_COMPLETED') {
        refreshSyncStatus();
      }
    });

  }

  $('btn-update-sw').addEventListener('click', () => {
    waitingWorker?.postMessage({ type: 'SKIP_WAITING' });
  });

  // --- Inicialización ---
  const savedTab = localStorage.getItem(PREF_TAB_KEY);
  if (savedTab && $(`view-${savedTab}`)) switchView(savedTab);
  registerSW().catch(error => { $('service-status').textContent = `No se pudo activar el modo sin conexión: ${error.message}`; });
  loadCatalog().catch(error => { $('service-status').textContent = error.message; });
})();
