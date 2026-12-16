window.AppMap = (() => {
  const { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM, UP3_OFFICE } = window.APP_CONFIG;
  const { hasCoords, getTarifMeta, escapeHtml, showToast } = window.AppUtils;

  let map = null;
  let clusterGroup = null;
  let markersById = new Map();
  let streetLayer = null;
  let satelliteLayer = null;
  let satelliteLabelLayer = null;
  let isSatellite = false;

  let userLatLng = null;
  let userMarker = null;
  let userAccuracyCircle = null;

  let routingControl = null;
  let routePanelVisible = false;

  let pinPickerState = null;
  let onSelectCustomerCb = null;

  function init(onSelectCustomer) {
    onSelectCustomerCb = onSelectCustomer;

    map = L.map('map', {
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_MAP_ZOOM,
      zoomControl: false,
      rotate: true,
      touchRotate: true,
      shiftKeyRotate: true,
      rotateControl: {
        closeOnZeroBearing: false,
        position: 'topleft'
      },
      bearing: 0
    });

    streetLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);

    satelliteLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: '&copy; Esri World Imagery'
      }
    );

    satelliteLabelLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        pane: 'overlayPane'
      }
    );

    // MarkerClusterGroup (Plugin Leaflet.markercluster)
    if (typeof L.markerClusterGroup === 'function') {
      clusterGroup = L.markerClusterGroup({
        maxClusterRadius: 48,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        zoomToBoundsOnClick: true,
        iconCreateFunction(cluster) {
          const count = cluster.getChildCount();
          return L.divIcon({
            html: `<div class="tm-cluster-inner">${count}</div>`,
            className: 'tm-cluster',
            iconSize: L.point(44, 44)
          });
        }
      });
    } else {
      clusterGroup = L.layerGroup();
    }
    map.addLayer(clusterGroup);

    // Sinkronkan ikon kompas saat peta diputar (leaflet-rotate)
    map.on('rotate', () => {
      const icon = document.getElementById('compassIcon');
      if (icon && typeof map.getBearing === 'function') {
        icon.style.transform = `rotate(${map.getBearing()}deg)`;
      }
    });

    // Update live koordinat saat Pin Picker aktif
    map.on('move', () => {
      if (pinPickerState) {
        const c = map.getCenter();
        const readout = document.getElementById('pinCoordsReadout');
        if (readout) {
          readout.textContent = `${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}`;
        }
      }
    });

    // Penanda Kantor PLN UP3 Magelang (referensi)
    L.circleMarker([UP3_OFFICE.lat, UP3_OFFICE.lng], {
      radius: 6,
      color: '#0c4a6e',
      weight: 2,
      fillColor: '#fde047',
      fillOpacity: 0.95
    })
      .bindTooltip('Kantor PLN UP3 Magelang', { direction: 'top' })
      .addTo(map);
  }

  function buildCustomerIcon(customer) {
    const meta = getTarifMeta(customer.tarif);
    const shortCode = escapeHtml((customer.tarif || 'TM').slice(0, 3));
    const visitedBadge = customer.totalKunjungan > 0 ? '<span class="tm-pin-badge" title="Sudah dikunjungi"></span>' : '';
    return L.divIcon({
      className: 'tm-marker-wrap',
      iconSize: [34, 42],
      iconAnchor: [17, 40],
      popupAnchor: [0, -38],
      html: `
        <div class="tm-pin">
          <div class="tm-pin-head" style="background:${meta.color}">
            <span>${shortCode}</span>
          </div>
          ${visitedBadge}
        </div>
      `
    });
  }

  function renderCustomers(customers) {
    if (!map || !clusterGroup) return;
    clusterGroup.clearLayers();
    markersById.clear();

    for (const cust of customers) {
      if (!hasCoords(cust)) continue;
      const marker = L.marker([cust.latitude, cust.longitude], {
        icon: buildCustomerIcon(cust),
        title: cust.nama
      });

      marker.bindTooltip(
        `<strong>${escapeHtml(cust.nama)}</strong><br/>${escapeHtml(cust.tarif)} • ${cust.dayaKva || '-'} kVA`,
        { direction: 'top', offset: [0, -36] }
      );

      marker.on('click', () => {
        if (pinPickerState) return;
        if (onSelectCustomerCb) onSelectCustomerCb(cust);
      });

      clusterGroup.addLayer(marker);
      markersById.set(cust.idPel, marker);
    }
  }

  function focusCustomer(customer, openSheet = false) {
    if (!map || !hasCoords(customer)) return false;
    map.flyTo([customer.latitude, customer.longitude], 16, { duration: 0.7 });
    if (openSheet && onSelectCustomerCb) {
      setTimeout(() => onSelectCustomerCb(customer), 250);
    }
    return true;
  }

  function fitAllCustomers(customers) {
    if (!map) return;
    const pts = (customers || []).filter(hasCoords).map((c) => [c.latitude, c.longitude]);
    if (pts.length === 0) {
      map.flyTo(DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM);
      return;
    }
    if (pts.length === 1) {
      map.flyTo(pts[0], 15);
      return;
    }
    map.fitBounds(L.latLngBounds(pts), {
      paddingTopLeft: [40, 160],
      paddingBottomRight: [40, 75],
      maxZoom: 15
    });
  }

  function toggleBaseLayer() {
    if (!map) return;
    isSatellite = !isSatellite;
    const btn = document.getElementById('btnToggleLayer');

    if (isSatellite) {
      map.removeLayer(streetLayer);
      satelliteLayer.addTo(map);
      satelliteLabelLayer.addTo(map);
      if (btn) btn.classList.add('active');
      showToast('Mode Peta Satelit aktif', 'info', 1800);
    } else {
      map.removeLayer(satelliteLayer);
      map.removeLayer(satelliteLabelLayer);
      streetLayer.addTo(map);
      if (btn) btn.classList.remove('active');
      showToast('Mode Peta Jalan aktif', 'info', 1800);
    }
  }

  function handleCompassClick() {
    if (!map || typeof map.getBearing !== 'function') return;
    const currentBearing = Math.round(map.getBearing());
    if (currentBearing !== 0) {
      map.resetNorth({ animate: true });
      if (map.compassBearing && map.compassBearing.enabled()) {
        map.compassBearing.disable();
      }
      const btn = document.getElementById('btnCompassToggle');
      if (btn) btn.classList.remove('active');
      showToast('Orientasi peta dikembalikan ke Utara', 'info', 1800);
      return;
    }

    // Coba aktifkan kompas perangkat; jika desktop tanpa sensor, putar 45 derajat untuk demo rotasi
    if (map.compassBearing && 'ondeviceorientation' in window && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
      map.compassBearing.enable();
      const btn = document.getElementById('btnCompassToggle');
      if (btn) btn.classList.add('active');
      showToast('Kompas otomatis aktif (ketuk lagi untuk reset Utara)', 'info', 2500);
    } else {
      map.setBearing(45, { animate: true });
      showToast('Peta diputar 45° (Shift+Scroll / 2 jari untuk memutar bebas, ketuk lagi reset Utara)', 'info', 2600);
    }
  }

  function locateUser(options = { fly: true }) {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        showToast('Perangkat ini tidak mendukung GPS browser.', 'error');
        reject(new Error('Geolocation tidak tersedia'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const acc = pos.coords.accuracy || 25;
          userLatLng = L.latLng(lat, lng);

          if (userMarker) map.removeLayer(userMarker);
          if (userAccuracyCircle) map.removeLayer(userAccuracyCircle);

          userAccuracyCircle = L.circle(userLatLng, {
            radius: Math.min(acc, 250),
            color: '#2563eb',
            weight: 1,
            fillColor: '#3b82f6',
            fillOpacity: 0.14
          }).addTo(map);

          userMarker = L.marker(userLatLng, {
            icon: L.divIcon({
              className: 'gps-pulse-marker',
              iconSize: [18, 18],
              iconAnchor: [9, 9]
            })
          })
            .bindTooltip(`Lokasi Anda (±${Math.round(acc)}m)`)
            .addTo(map);

          if (options.fly && map) {
            map.flyTo(userLatLng, Math.max(map.getZoom(), 16), { duration: 0.65 });
          }

          resolve({ lat, lng, accuracy: acc });
        },
        (err) => {
          const msg =
            err.code === 1
              ? 'Izin lokasi GPS ditolak browser.'
              : 'Gagal mendapatkan sinyal GPS. Pastikan lokasi HP aktif.';
          if (options.silent !== true) showToast(msg, 'warning');
          reject(err);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
      );
    });
  }

  /* ==================== ROUTING (leaflet-routing-machine) ==================== */
  async function startRouteTo(customer) {
    if (!hasCoords(customer)) {
      showToast('Pelanggan ini belum memiliki koordinat lokasi.', 'warning');
      return;
    }
    if (typeof L.Routing === 'undefined') {
      showToast('Plugin routing tidak termuat. Membuka Google Maps...', 'warning');
      window.open(`https://www.google.com/maps/dir/?api=1&destination=${customer.latitude},${customer.longitude}`, '_blank');
      return;
    }

    clearRoute();

    const banner = document.getElementById('routeBanner');
    const destEl = document.getElementById('routeDestName');
    const summaryEl = document.getElementById('routeSummary');
    if (destEl) destEl.textContent = `Rute ke ${customer.nama}`;
    if (summaryEl) summaryEl.textContent = 'Mencari titik awal & menghitung rute...';
    if (banner) banner.classList.remove('hidden');

    let startPoint = userLatLng;
    let originLabel = 'Lokasi GPS Anda';

    if (!startPoint) {
      try {
        const pos = await locateUser({ fly: false, silent: true });
        startPoint = L.latLng(pos.lat, pos.lng);
      } catch (_) {
        startPoint = L.latLng(UP3_OFFICE.lat, UP3_OFFICE.lng);
        originLabel = UP3_OFFICE.name;
        showToast(`GPS tidak aktif — rute dimulai dari ${UP3_OFFICE.name}`, 'info', 3000);
      }
    }

    const endPoint = L.latLng(customer.latitude, customer.longitude);

    routingControl = L.Routing.control({
      waypoints: [startPoint, endPoint],
      router: L.Routing.osrmv1({
        serviceUrl: 'https://router.project-osrm.org/route/v1',
        profile: 'driving'
      }),
      routeWhileDragging: false,
      addWaypoints: false,
      draggableWaypoints: false,
      fitSelectedRoutes: true,
      showAlternatives: false,
      createMarker: () => null,
      lineOptions: {
        styles: [
          { color: '#0c4a6e', opacity: 0.9, weight: 7 },
          { color: '#38bdf8', opacity: 0.95, weight: 4 }
        ]
      }
    }).addTo(map);

    // Sembunyikan panel instruksi panjang secara default di layar HP
    routePanelVisible = false;
    const container = routingControl.getContainer();
    if (container) container.classList.add('lrm-hidden-panel');

    routingControl.on('routesfound', (e) => {
      const route = e.routes && e.routes[0];
      if (!route || !summaryEl) return;
      const km = (route.summary.totalDistance / 1000).toFixed(1);
      const mins = Math.max(1, Math.round(route.summary.totalTime / 60));
      summaryEl.textContent = `${km} km • ±${mins} mnt (dari ${originLabel})`;
    });

    routingControl.on('routingerror', () => {
      if (summaryEl) summaryEl.textContent = 'Server rute sibuk. Gunakan tombol Google Maps.';
      showToast('Gagal menghitung rute OSRM. Anda bisa gunakan Google Maps.', 'warning');
    });
  }

  function toggleRouteInstructions() {
    if (!routingControl) return;
    const container = routingControl.getContainer();
    if (!container) return;
    routePanelVisible = !routePanelVisible;
    container.classList.toggle('lrm-hidden-panel', !routePanelVisible);
    const btn = document.getElementById('btnToggleRouteSteps');
    if (btn) btn.textContent = routePanelVisible ? 'Sembunyi' : 'Detail';
  }

  function clearRoute() {
    if (routingControl && map) {
      map.removeControl(routingControl);
      routingControl = null;
    }
    routePanelVisible = false;
    const banner = document.getElementById('routeBanner');
    if (banner) banner.classList.add('hidden');
    const btn = document.getElementById('btnToggleRouteSteps');
    if (btn) btn.textContent = 'Detail';
  }

  /* ==================== PIN PICKER MODE ==================== */
  function enterPinPicker({ title, initialLat, initialLng, onConfirm, onCancel }) {
    if (!map) return;
    pinPickerState = { onConfirm, onCancel };

    document.getElementById('mapTopBar')?.classList.add('hidden');
    document.getElementById('fabAddCustomer')?.classList.add('hidden');
    document.getElementById('pinPickerOverlay')?.classList.remove('hidden');

    const titleEl = document.getElementById('pinPickerTitle');
    if (titleEl) titleEl.textContent = title || 'Pilih Lokasi Pelanggan';

    if (typeof initialLat === 'number' && typeof initialLng === 'number') {
      map.setView([initialLat, initialLng], 17);
    }

    const c = map.getCenter();
    const readout = document.getElementById('pinCoordsReadout');
    if (readout) readout.textContent = `${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}`;
  }

  function confirmPinPicker() {
    if (!pinPickerState || !map) return;
    const c = map.getCenter();
    const cb = pinPickerState.onConfirm;
    exitPinPicker();
    if (cb) cb({ lat: Number(c.lat.toFixed(6)), lng: Number(c.lng.toFixed(6)) });
  }

  function cancelPinPicker() {
    if (!pinPickerState) return;
    const cb = pinPickerState.onCancel;
    exitPinPicker();
    if (cb) cb();
  }

  function exitPinPicker() {
    pinPickerState = null;
    document.getElementById('pinPickerOverlay')?.classList.add('hidden');
    document.getElementById('mapTopBar')?.classList.remove('hidden');
    document.getElementById('fabAddCustomer')?.classList.remove('hidden');
  }

  function invalidateSize() {
    if (map) {
      setTimeout(() => map.invalidateSize(), 80);
    }
  }

  return {
    init,
    renderCustomers,
    focusCustomer,
    fitAllCustomers,
    toggleBaseLayer,
    handleCompassClick,
    locateUser,
    startRouteTo,
    toggleRouteInstructions,
    clearRoute,
    enterPinPicker,
    confirmPinPicker,
    cancelPinPicker,
    invalidateSize
  };
})();
