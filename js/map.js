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

  let pinPickerState = null;
  let onSelectCustomerCb = null;

  function init(onSelectCustomer) {
    onSelectCustomerCb = onSelectCustomer;

    map = L.map('map', {
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_MAP_ZOOM,
      zoomControl: false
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

    // Marker khusus Kantor PLN UP3 Magelang (bentuk & warna berbeda dari pin pelanggan)
    const up3Icon = L.divIcon({
      className: 'up3-hq-marker-wrap',
      iconSize: [74, 52],
      iconAnchor: [37, 44],
      popupAnchor: [0, -40],
      html: `
        <div class="up3-hq-marker">
          <div class="up3-hq-badge" title="Kantor PLN UP3 Magelang">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="#fde047" stroke="#fde047" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
            </svg>
          </div>
          <div class="up3-hq-label">UP3 MGL</div>
        </div>
      `
    });

    L.marker([UP3_OFFICE.lat, UP3_OFFICE.lng], {
      icon: up3Icon,
      zIndexOffset: 500,
      title: UP3_OFFICE.name
    })
      .bindTooltip('⚡ Kantor PLN UP3 Magelang', { direction: 'top', offset: [0, -38] })
      .bindPopup(
        `<div style="font-family:inherit;line-height:1.4">
          <strong style="color:#0c4a6e;font-size:13.5px">⚡ ${escapeHtml(UP3_OFFICE.name)}</strong><br/>
          <span style="font-size:11.5px;color:#475569">Kantor Induk PLN UP3 Magelang</span><br/>
          <code style="font-size:11px;color:#0369a1">${UP3_OFFICE.lat.toFixed(6)}, ${UP3_OFFICE.lng.toFixed(6)}</code>
        </div>`
      )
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
    locateUser,
    enterPinPicker,
    confirmPinPicker,
    cancelPinPicker,
    invalidateSize
  };
})();
