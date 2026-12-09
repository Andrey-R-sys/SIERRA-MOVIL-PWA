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
    localStorage.setItem(PREF_TAB_KEY, viewName);
  }

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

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
      const res = await fetch('/api/catalog');
      if (!res.ok) throw new Error('API no disponible');
      catalog = await res.json();
      await window.SierraDB.saveCatalog('main', catalog);
    } catch {
      try {
        const res = await fetch('./data/catalog.json');
        if (res.ok) {
          catalog = await res.json();
          await window.SierraDB.saveCatalog('main', catalog);
        }
      } catch {
        const cached = await window.SierraDB.getCatalog('main');
        if (cached) catalog = cached;
      }
    }
    renderAll();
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
          <article class="card">
            <span class="badge">${r.category}</span>
            <h3>${r.name}</h3>
            <p class="muted">${r.operator} · Tarifa: <strong>$${r.fareMxn} MXN</strong> · ${r.duration}</p>
            <p class="muted">Salidas: ${r.schedule}</p>
            <div style="display:flex; flex-wrap:wrap; gap:0.5rem;">
              <a class="btn btn-primary btn-sm" href="/ficha/${r.id}">Ver Ficha SSR</a>
              <button class="btn btn-outline btn-sm fav-btn" data-id="${r.id}" data-name="${r.name}" type="button">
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
    const list = filterByMunicipality(catalog.drivers || []);
    $('drivers-list').innerHTML = list
      .map(
        (d) => `
        <article class="card">
          <span class="badge ${d.status === 'DISPONIBLE' ? 'badge-ok' : 'badge-warn'}">${d.status}</span>
          <h3>${d.driverName} (Unidad ${d.unitNumber})</h3>
          <p class="muted">${d.vehicleModel} · Placas: ${d.plates}</p>
          <p class="muted">${d.baseSite} · ${d.municipality}</p>
          <p class="muted">Calificación: ★ ${d.rating} · ${d.iqtVerified ? 'Concesión IQT verificada' : 'En revisión'}</p>
          <div style="display:flex; gap:0.5rem;">
            <a class="btn btn-primary btn-sm" href="tel:${d.phone}">Llamar</a>
            <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://wa.me/${d.whatsapp}">WhatsApp</a>
          </div>
        </article>`
      )
      .join('');
  }

  async function renderFavorites() {
    const favs = await window.SierraDB.getFavorites();
    $('favorites-list').innerHTML = favs.length
      ? `<ul style="margin:0; padding-left:1.1rem;">${favs.map((f) => `<li><a href="/ficha/${f.id}">${f.name}</a></li>`).join('')}</ul>`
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
    if (swRegistration && 'sync' in swRegistration) {
      try {
        await swRegistration.sync.register('sync-sierra-requests');
        return;
      } catch {
        // Fallback directo si SyncManager no está disponible
      }
    }
    const queue = await window.SierraDB.getSyncQueue();
    for (const item of queue) {
      try {
        const res = await fetch('/api/sync/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item)
        });
        if (res.ok) await window.SierraDB.removeSyncItem(item.idempotencyKey);
      } catch {
        break;
      }
    }
    await refreshSyncStatus();
  }

  $('btn-force-sync').addEventListener('click', syncPendingRequests);

  $('ride-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const idempotencyKey = crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const entry = {
      idempotencyKey,
      passenger: $('ride-passenger').value.trim(),
      origin: $('ride-origin').value.trim(),
      destination: $('ride-destination').value.trim(),
      notes: $('ride-notes').value.trim(),
      createdAt: new Date().toISOString()
    };

    await window.SierraDB.enqueueSync(entry);
    e.target.reset();
    await refreshSyncStatus();

    if (navigator.onLine) {
      await syncPendingRequests();
      $('ride-form-msg').textContent = `Solicitud enviada y sincronizada (ID: ${idempotencyKey.slice(0, 8)}).`;
    } else {
      await syncPendingRequests();
      $('ride-form-msg').textContent = `Sin conexión: guardada en IndexedDB (ID: ${idempotencyKey.slice(0, 8)}). Se enviará automáticamente al volver la señal.`;
    }
  });

  // --- C10: Push Notifications ---
  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
  }

  $('btn-push').addEventListener('click', async () => {
    if (!('Notification' in window) || !swRegistration) {
      $('push-status').textContent = 'Este navegador no soporta notificaciones Push.';
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      $('push-status').textContent = 'Permiso de notificaciones denegado.';
      return;
    }
    try {
      const { publicKey } = await fetch('/api/push/public-key').then((r) => r.json());
      const subscription = await swRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription)
      });
      $('push-status').textContent = 'Alertas Push de Sierra Móvil activadas.';
      $('btn-push-test').classList.remove('hidden');
    } catch (err) {
      $('push-status').textContent = `No se pudo activar Push: ${err.message}`;
    }
  });

  $('btn-push-test').addEventListener('click', async () => {
    await fetch('/api/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Sierra Móvil — Aviso de Ruta',
        body: 'Próxima salida Jalpan — Querétaro desde Parada Vencedor Centro.'
      })
    });
  });

  // --- C3 & C9: Registro y actualización del Service Worker ---
  async function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    swRegistration = await navigator.serviceWorker.register('./sw.js');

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

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  }

  $('btn-update-sw').addEventListener('click', () => {
    waitingWorker?.postMessage({ type: 'SKIP_WAITING' });
  });

  // --- Inicialización ---
  const savedTab = localStorage.getItem(PREF_TAB_KEY);
  if (savedTab && $(`view-${savedTab}`)) switchView(savedTab);
  registerSW();
  loadCatalog();
})();
