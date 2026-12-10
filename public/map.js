(() => {
  const paths = {
    map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2Z"/><path d="M9 3v16M15 5v16"/>',
    search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
    user: '<circle cx="12" cy="7" r="4"/><path d="M5 21v-3a7 7 0 0 1 14 0v3"/>',
    users: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M17 4a4 4 0 0 1 0 7M22 21v-3a7 7 0 0 0-4-6"/>',
    sliders: '<path d="M4 5h16M4 12h16M4 19h16M8 2v6M16 9v6M10 16v6"/>',
    arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10M10 21h4"/>',
    crosshair: '<circle cx="12" cy="12" r="8"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
    mountain: '<path d="m2 21 6-18 5 9 3-6 6 15Z"/>',
    layers: '<path d="m3 7 9-5 9 5-9 5Zm0 5 9 5 9-5M3 17l9 5 9-5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
    car: '<path d="m4 10 2-6h12l2 6M3 10h18v8H3ZM5 18v3M19 18v3M6 14h.01M18 14h.01"/>',
    bus: '<rect x="4" y="3" width="16" height="17" rx="3"/><path d="M4 11h16M12 3v8M7 16h.01M17 16h.01M7 20v2M17 20v2"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    phone: '<path d="m5 3 4 1-1 5a16 16 0 0 0 7 7l5-1 1 4c-2 6-16-1-18-13Z"/>'
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.map}</svg>`;
  const applyIcons = (root = document) => root.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
  window.SierraIcons = { icon, apply: applyIcons };
  applyIcons();
  let map;
  let catalog;
  let filter = 'ALL';
  let query = '';
  let showRoutes = false;
  let markers;
  let routes;
  let localRoads;
  let userMarker;
  const escape = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const point = value => [value.latitude, value.longitude];

  function ensureMap() {
    if (map || !catalog) return;
    map = L.map('transport-map', { zoomControl: false, preferCanvas: true }).setView([21.2173, -99.4708], 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    localRoads = L.layerGroup().addTo(map);
    for (const driver of catalog.drivers) {
      const road = (driver.simulationPolyline || []).map(point);
      if (road.length > 1) {
        L.polyline(road, { color: '#cbd5e1', weight: 7, opacity: .8 }).addTo(localRoads);
        L.polyline(road, { color: '#fff', weight: 4, opacity: .95 }).addTo(localRoads);
      }
    }
    markers = L.layerGroup().addTo(map);
    routes = L.layerGroup().addTo(map);
    map.on('click', () => document.getElementById('map-detail').classList.add('hidden'));
    render();
  }

  function detail(item, kind) {
    const element = document.getElementById('map-detail');
    const title = kind === 'driver' ? item.driverName : item.name;
    element.innerHTML = `<button type="button" class="detail-close" aria-label="Cerrar detalle">×</button><span class="badge badge-ok">${kind === 'stand' ? 'Sitio de taxi' : 'Demostración'}</span><h3>${escape(title)}</h3><p>${escape(item.baseSite || item.locationName || item.operator)}</p><p>${kind === 'driver' ? `Unidad #${escape(item.unitNumber)} · ${escape(item.vehicleModel)}` : escape(item.schedule || '')}</p>${item.phone ? `<a class="btn btn-primary" href="tel:${escape(item.phone)}">${icon('phone')} Llamar</a>` : `<a class="btn btn-primary" href="${SierraConnection.url('/ficha/' + encodeURIComponent(item.id))}">Ver ficha de ruta ${icon('arrow')}</a>`}`;
    element.querySelector('button').addEventListener('click', () => element.classList.add('hidden'));
    element.classList.remove('hidden');
  }

  function render() {
    if (!map || !catalog) return;
    markers.clearLayers(); routes.clearLayers();
    const all = [
      ...catalog.drivers.map(d => ({ ...d, mapKind: 'driver', mapType: d.type })),
      ...catalog.routes.map(r => ({ ...r, mapKind: 'route', mapType: 'BUS', unitNumber: r.routeCode, coordinate: r.polyline[Math.min(15, r.polyline.length - 1)] }))
    ];
    document.getElementById('count-all').textContent = all.length;
    for (const [name, type] of [['taxi', 'TAXI'], ['bus', 'BUS'], ['van', 'QRORIDE']]) document.getElementById('count-' + name).textContent = all.filter(item => item.mapType === type).length;
    const visible = all.filter(item => (filter === 'ALL' || item.mapType === filter) && `${item.driverName || ''} ${item.name || ''} ${item.unitNumber} ${item.baseSite || ''}`.toLocaleLowerCase('es').includes(query));
    document.getElementById('map-results').textContent = `${visible.length} transportes en el mapa`;
    for (const item of visible) {
      const markerIcon = L.divIcon({ className: 'transport-marker', iconSize: [58, 58], iconAnchor: [29, 22], html: `<div class="map-unit ${item.mapType === 'BUS' ? 'unit-bus' : ''}"><span class="unit-bubble">${icon(item.mapType === 'BUS' ? 'bus' : 'car')}</span><span class="unit-label">${item.mapType === 'BUS' ? '' : '<span class="online-dot"></span> '}#${escape(item.unitNumber)}</span></div>` });
      L.marker(point(item.coordinate), { icon: markerIcon, title: `${item.driverName || item.operator}, unidad ${item.unitNumber}` }).addTo(markers).on('click', () => detail(item, item.mapKind));
    }
    if (filter === 'ALL' || filter === 'TAXI') for (const stand of catalog.stands) {
      const markerIcon = L.divIcon({ className: 'stand-marker', iconSize: [160, 32], iconAnchor: [80, 16], html: `<span class="stand-label">${icon('pin')}${escape(stand.name)}</span>` });
      L.marker(point(stand.coordinate), { icon: markerIcon, title: stand.name }).addTo(markers).on('click', () => detail(stand, 'stand'));
    }
    if (showRoutes) for (const route of catalog.routes) L.polyline(route.polyline.map(point), { color: route.routeColor, weight: 4, opacity: .85 }).addTo(routes);
  }
  document.querySelectorAll('.map-filter').forEach(button => button.addEventListener('click', () => {
    filter = button.dataset.type;
    document.querySelectorAll('.map-filter').forEach(node => { node.classList.toggle('selected', node === button); node.setAttribute('aria-pressed', String(node === button)); });
    render();
  }));
  document.getElementById('map-search').addEventListener('input', event => { query = event.target.value.trim().toLocaleLowerCase('es'); render(); });
  document.getElementById('btn-map-overview').addEventListener('click', () => { ensureMap(); map.fitBounds(catalog.drivers.map(d => point(d.coordinate)), { padding: [80, 220] }); });
  document.getElementById('btn-map-routes').addEventListener('click', event => { showRoutes = !showRoutes; event.currentTarget.setAttribute('aria-pressed', String(showRoutes)); render(); });
  window.SierraMap = {
    update(data) { catalog = data; if (map) render(); },
    show() { ensureMap(); if (map) requestAnimationFrame(() => map.invalidateSize()); },
    locate(coords) { ensureMap(); if (!map) return; if (userMarker) userMarker.remove(); userMarker = L.circleMarker([coords.latitude, coords.longitude], { radius: 8, color: '#fff', fillColor: '#2563eb', fillOpacity: 1, weight: 3 }).addTo(map); map.setView([coords.latitude, coords.longitude], 15); },
    focus(driver) { ensureMap(); map.setView(point(driver.coordinate), 17); detail(driver, 'driver'); }
  };
})();
