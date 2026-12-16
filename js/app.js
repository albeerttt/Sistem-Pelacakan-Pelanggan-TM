(() => {
  const { STORAGE_KEYS } = window.APP_CONFIG;
  const {
    escapeHtml,
    hasCoords,
    parseCoordPair,
    formatPhone,
    toWhatsAppUrl,
    toTelUrl,
    formatNumber,
    getNowDateTimeLocal,
    formatDateDisplay,
    getTarifMeta,
    getStatusBadgeClass,
    compressImageToDataUrl,
    exportToCsv,
    showToast
  } = window.AppUtils;

  const state = {
    customers: [],
    visits: [],
    activeView: 'view-map',
    mapSearch: '',
    mapFilter: 'all',
    listSearch: '',
    listFilter: 'all',
    visitSearch: '',
    visitStatus: 'all',
    selectedCustomerId: null,
    pendingPhotoDataUrl: ''
  };

  /* ==================== INIT ==================== */
  document.addEventListener('DOMContentLoaded', () => {
    window.AppMap.init((customer) => openCustomerSheet(customer.idPel));
    bindEvents();
    loadSettingsUI();
    syncData(true);
    registerServiceWorker();
  });

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  /* ==================== DATA SYNC ==================== */
  async function syncData(initial = false) {
    setSyncVisual('loading', 'Sinkron...');
    const res = await window.AppApi.loadAll();
    state.customers = res.customers || [];
    state.visits = res.visits || [];

    if (res.mode === 'vercel' || res.mode === 'stein-direct') {
      const via = res.mode === 'vercel' ? 'Vercel + SteinHQ' : 'SteinHQ Direct';
      setSyncVisual('online', 'Live Sheets');
      updateSettingsConnectionStatus(
        true,
        `Terhubung Live ke Google Sheets via ${via} (${state.customers.length} pelanggan, ${state.visits.length} kunjungan).`
      );
      if (!initial) showToast('Data berhasil disinkronkan dari Google Sheets.', 'success');
    } else {
      setSyncVisual('offline', 'Offline Cache');
      updateSettingsConnectionStatus(
        false,
        `Tidak dapat menjangkau Google Sheets (${res.error || 'offline'}). Menampilkan cache lokal (${state.customers.length} pelanggan).`
      );
      if (!initial) showToast('Mode Offline Cache — periksa koneksi internet.', 'warning');
    }

    renderAll();

    if (initial) {
      window.AppMap.fitAllCustomers(state.customers);
    } else if (state.selectedCustomerId) {
      const stillExists = state.customers.find((c) => c.idPel === state.selectedCustomerId);
      if (stillExists) renderCustomerSheet(stillExists);
      else closeCustomerSheet();
    }
  }

  function setSyncVisual(status, label) {
    const dot = document.getElementById('syncDot');
    const lbl = document.getElementById('syncLabel');
    if (dot) {
      dot.className = 'sync-dot';
      if (status === 'online') dot.classList.add('online');
      else if (status === 'loading') dot.classList.add('loading');
    }
    if (lbl) lbl.textContent = label;
  }

  function updateSettingsConnectionStatus(isLive, desc) {
    const badge = document.getElementById('settingsConnBadge');
    const descEl = document.getElementById('settingsConnDesc');
    if (badge) {
      badge.className = `badge ${isLive ? 'badge-emerald' : 'badge-amber'}`;
      badge.textContent = isLive ? 'Terhubung Live' : 'Mode Lokal / Belum Deploy';
    }
    if (descEl && desc) descEl.textContent = desc;
  }

  /* ==================== FILTERING & RENDERING ==================== */
  function filterCustomerList(query, filter) {
    const q = String(query || '').trim().toLowerCase();
    return state.customers.filter((c) => {
      if (filter === 'unmapped' && hasCoords(c)) return false;
      if (filter === 'mapped' && !hasCoords(c)) return false;
      if (filter === 'visited' && !(c.totalKunjungan > 0)) return false;
      if (filter === 'unvisited' && c.totalKunjungan > 0) return false;
      if (['I3', 'B3', 'S2', 'S3', 'P2'].includes(filter) && c.tarif !== filter) return false;

      if (!q) return true;
      const hay = `${c.idPel} ${c.nama} ${c.alamat} ${c.noHp} ${c.noTelp} ${c.tarif} ${c.dayaKva}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function renderAll() {
    renderStats();
    renderMapMarkers();
    renderCustomerList();
    renderVisitList();
  }

  function renderStats() {
    const total = state.customers.length;
    const mapped = state.customers.filter(hasCoords).length;
    const visits = state.visits.length;

    const elTotal = document.getElementById('statTotal');
    const elMapped = document.getElementById('statMapped');
    const elVisits = document.getElementById('statVisits');
    if (elTotal) elTotal.textContent = total;
    if (elMapped) elMapped.textContent = mapped;
    if (elVisits) elVisits.textContent = visits;
  }

  function renderMapMarkers() {
    const filtered = filterCustomerList(state.mapSearch, state.mapFilter);
    window.AppMap.renderCustomers(filtered);
  }

  function renderCustomerList() {
    const container = document.getElementById('customerListContainer');
    if (!container) return;

    const list = filterCustomerList(state.listSearch, state.listFilter);
    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>Tidak ada pelanggan ditemukan</strong>
          <span>Coba ubah kata kunci pencarian atau filter kategori.</span>
        </div>
      `;
      return;
    }

    container.innerHTML = list
      .map((c) => {
        const meta = getTarifMeta(c.tarif);
        const mapped = hasCoords(c);
        return `
          <article class="card customer-card" data-customer-id="${escapeHtml(c.idPel)}">
            <div class="card-top-row">
              <div>
                <h3 class="customer-name">${escapeHtml(c.nama)}</h3>
                <div class="customer-id">IDPEL: ${escapeHtml(c.idPel)}</div>
              </div>
              <div class="badge-row">
                <span class="badge ${meta.badgeClass}">${escapeHtml(c.tarif || 'TM')}</span>
                <span class="badge badge-slate">${formatNumber(c.dayaKva)} kVA</span>
              </div>
            </div>
            <div class="customer-addr">${escapeHtml(c.alamat || 'Alamat belum diisi')}</div>
            <div class="card-meta-bar">
              <div>
                ${
                  mapped
                    ? '<span class="badge badge-emerald">● Ditandai</span>'
                    : '<span class="badge badge-danger">● Belum Ditandai</span>'
                }
                <span style="margin-left:6px">${c.totalKunjungan || 0} kunjungan</span>
              </div>
              <div class="card-actions">
                ${
                  mapped
                    ? `<button type="button" class="btn btn-secondary btn-sm" data-action="locate-cust" data-id="${escapeHtml(c.idPel)}">Peta</button>`
                    : `<button type="button" class="btn btn-primary btn-sm" data-action="pin-cust" data-id="${escapeHtml(c.idPel)}">Tandai Lokasi</button>`
                }
                <button type="button" class="btn btn-ghost btn-sm" data-action="visit-cust" data-id="${escapeHtml(c.idPel)}">+ Kunjungan</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderVisitList() {
    const container = document.getElementById('visitListContainer');
    if (!container) return;

    const q = state.visitSearch.trim().toLowerCase();
    const list = state.visits.filter((v) => {
      if (state.visitStatus !== 'all' && v.status !== state.visitStatus) return false;
      if (!q) return true;
      const hay = `${v.namaPelanggan} ${v.idPel} ${v.petugas} ${v.keperluan} ${v.catatan} ${v.status}`.toLowerCase();
      return hay.includes(q);
    });

    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>Belum ada riwayat kunjungan</strong>
          <span>Ketuk tombol "+ Kunjungan" atau pilih pelanggan di peta untuk mulai mencatat kunjungan lapangan.</span>
        </div>
      `;
      return;
    }

    container.innerHTML = list.map((v) => renderVisitCardHtml(v, true)).join('');
  }

  function renderVisitCardHtml(v, showCustomerName = true) {
    const badgeCls = getStatusBadgeClass(v.status);
    const hasPhoto = Boolean(v.fotoUrl);
    return `
      <article class="card visit-card">
        <div class="card-top-row">
          <div>
            ${showCustomerName ? `<h3 class="customer-name">${escapeHtml(v.namaPelanggan || v.idPel)}</h3>` : ''}
            <div class="customer-id">${escapeHtml(formatDateDisplay(v.tanggalKunjungan))} • Petugas: <strong>${escapeHtml(v.petugas || '-')}</strong></div>
          </div>
          <span class="badge ${badgeCls}">${escapeHtml(v.status || 'Selesai')}</span>
        </div>
        <div class="badge-row">
          <span class="badge badge-blue">${escapeHtml(v.keperluan || 'Kunjungan')}</span>
          ${showCustomerName ? `<span class="badge badge-slate">IDPEL ${escapeHtml(v.idPel)}</span>` : ''}
        </div>
        ${v.catatan ? `<div class="visit-notes">${escapeHtml(v.catatan)}</div>` : ''}
        ${
          hasPhoto
            ? v.fotoUrl.startsWith('data:image/') || /\.(jpg|jpeg|png|webp)(\?|$)/i.test(v.fotoUrl) || v.fotoUrl.includes('drive.google.com/uc')
              ? `<img src="${escapeHtml(v.fotoUrl)}" alt="Foto kunjungan" class="visit-thumb" data-action="view-photo" data-url="${escapeHtml(v.fotoUrl)}" loading="lazy" />`
              : `<a href="${escapeHtml(v.fotoUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">Lihat Dokumentasi Foto</a>`
            : ''
        }
        <div class="card-meta-bar">
          <span>ID: ${escapeHtml(v.idKunjungan)}</span>
          <div class="card-actions">
            ${showCustomerName ? `<button type="button" class="btn btn-ghost btn-sm" data-action="open-cust-sheet" data-id="${escapeHtml(v.idPel)}">Detail Pelanggan</button>` : ''}
            <button type="button" class="btn btn-danger-outline btn-sm" data-action="delete-visit" data-id="${escapeHtml(v.idKunjungan)}">Hapus</button>
          </div>
        </div>
      </article>
    `;
  }

  /* ==================== CUSTOMER DETAIL BOTTOM SHEET ==================== */
  function openCustomerSheet(idPel) {
    const customer = state.customers.find((c) => c.idPel === idPel);
    if (!customer) return;
    state.selectedCustomerId = idPel;
    renderCustomerSheet(customer);
    document.getElementById('sheetBackdrop')?.classList.remove('hidden');
    document.getElementById('customerSheet')?.classList.remove('hidden');
  }

  function closeCustomerSheet() {
    state.selectedCustomerId = null;
    document.getElementById('sheetBackdrop')?.classList.add('hidden');
    document.getElementById('customerSheet')?.classList.add('hidden');
  }

  function renderCustomerSheet(c) {
    const body = document.getElementById('customerSheetBody');
    if (!body) return;

    const meta = getTarifMeta(c.tarif);
    const mapped = hasCoords(c);
    const custVisits = state.visits.filter((v) => v.idPel === c.idPel);
    const primaryPhone = c.noHp && c.noHp !== '-' ? c.noHp : c.noTelp;
    const waUrl = toWhatsAppUrl(primaryPhone, c.nama);
    const telUrl = toTelUrl(primaryPhone);
    const gmapsUrl = mapped
      ? `https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.nama} ${c.alamat}`)}`;

    body.innerHTML = `
      <div class="sheet-header">
        <div>
          <h2 class="sheet-title">${escapeHtml(c.nama)}</h2>
          <div class="badge-row" style="margin-top:6px">
            <span class="badge ${meta.badgeClass}">${escapeHtml(meta.label)}</span>
            <span class="badge badge-slate">${formatNumber(c.dayaKva)} kVA</span>
            <button type="button" class="badge badge-blue" style="border:none;cursor:pointer" data-action="copy-idpel" data-id="${escapeHtml(c.idPel)}" title="Salin ID Pel">
              IDPEL ${escapeHtml(c.idPel)} ⧉
            </button>
          </div>
        </div>
        <button type="button" class="sheet-close-btn" id="btnSheetClose" aria-label="Tutup">&times;</button>
      </div>

      <div class="sheet-action-grid">
        <button type="button" class="action-tile primary" data-action="visit-cust" data-id="${escapeHtml(c.idPel)}">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          <span>Kunjungan</span>
        </button>
        <button type="button" class="action-tile" data-action="route-cust" data-id="${escapeHtml(c.idPel)}" ${mapped ? '' : 'disabled'}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>
          <span>Rute Peta</span>
        </button>
        <button type="button" class="action-tile" data-action="edit-cust" data-id="${escapeHtml(c.idPel)}">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          <span>Edit Data</span>
        </button>
        <a class="action-tile" href="${escapeHtml(gmapsUrl)}" target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          <span>G-Maps</span>
        </a>
      </div>

      ${
        !mapped
          ? `<div class="card" style="background:#fff1f2;border-color:#fecdd3;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:10px">
              <div style="font-size:12.5px;color:#9f1239"><strong>Lokasi belum ditandai di peta.</strong><br/>Tentukan titik koordinatnya sekarang.</div>
              <button type="button" class="btn btn-primary btn-sm" data-action="pin-cust" data-id="${escapeHtml(c.idPel)}">Tandai</button>
            </div>`
          : ''
      }

      <div class="sheet-info-grid">
        <div class="info-box">
          <div class="info-box-label">Total Kunjungan</div>
          <div class="info-box-val">${c.totalKunjungan || 0} kali</div>
        </div>
        <div class="info-box">
          <div class="info-box-label">Kunjungan Terakhir</div>
          <div class="info-box-val" style="font-size:12.5px">${escapeHtml(formatDateDisplay(c.kunjunganTerakhir))}</div>
        </div>
      </div>

      <div class="detail-list">
        <div class="detail-row">
          <span class="detail-label">Alamat</span>
          <span class="detail-value">${escapeHtml(c.alamat || '-')}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Kontak Pemohon</span>
          <span class="detail-value">HP: ${escapeHtml(formatPhone(c.noHp))} &nbsp;|&nbsp; Telp: ${escapeHtml(formatPhone(c.noTelp))}</span>
          ${
            telUrl || waUrl
              ? `<div class="contact-actions">
                  ${telUrl ? `<a href="${escapeHtml(telUrl)}" class="btn btn-secondary btn-sm">Telepon</a>` : ''}
                  ${waUrl ? `<a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener" class="btn btn-wa btn-sm">WhatsApp</a>` : ''}
                </div>`
              : ''
          }
        </div>
        <div class="detail-row">
          <span class="detail-label">Koordinat (Lat, Lng)</span>
          <span class="detail-value" style="font-family:monospace">${mapped ? `${c.latitude}, ${c.longitude}` : 'Belum tersedia'}</span>
        </div>
      </div>

      <div class="sheet-section-title">
        <h3>Riwayat Kunjungan (${custVisits.length})</h3>
        <button type="button" class="btn btn-primary btn-sm" data-action="visit-cust" data-id="${escapeHtml(c.idPel)}">+ Catat</button>
      </div>

      <div class="card-list">
        ${
          custVisits.length > 0
            ? custVisits.map((v) => renderVisitCardHtml(v, false)).join('')
            : '<div class="empty-state" style="padding:20px"><span>Belum ada kunjungan tercatat untuk pelanggan ini.</span></div>'
        }
      </div>
    `;

    document.getElementById('btnSheetClose')?.addEventListener('click', closeCustomerSheet);
  }

  /* ==================== CUSTOMER MODAL (ADD / EDIT) ==================== */
  function openCustomerModal(customer = null) {
    const isEdit = Boolean(customer);
    document.getElementById('customerModalTitle').textContent = isEdit ? 'Edit Data Pelanggan TM' : 'Tambah Pelanggan TM';
    document.getElementById('custOriginalIdPel').value = isEdit ? customer.idPel : '';
    document.getElementById('custIdPel').value = isEdit ? customer.idPel : '';
    document.getElementById('custNama').value = isEdit ? customer.nama : '';
    document.getElementById('custAlamat').value = isEdit ? customer.alamat : '';
    document.getElementById('custNoHp').value = isEdit && customer.noHp !== '-' ? customer.noHp : '';
    document.getElementById('custNoTelp').value = isEdit && customer.noTelp !== '-' ? customer.noTelp : '';
    document.getElementById('custTarif').value = isEdit && customer.tarif ? customer.tarif : 'I3';
    document.getElementById('custDaya').value = isEdit && customer.dayaKva !== '' ? customer.dayaKva : '';
    document.getElementById('custLat').value = isEdit && hasCoords(customer) ? customer.latitude : '';
    document.getElementById('custLng').value = isEdit && hasCoords(customer) ? customer.longitude : '';
    document.getElementById('custQuickPasteCoord').value = '';

    const delBtn = document.getElementById('btnDeleteCustomer');
    if (delBtn) delBtn.classList.toggle('hidden', !isEdit);

    document.getElementById('customerModal')?.classList.remove('hidden');
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add('hidden');
  }

  async function handleSaveCustomer(e) {
    e.preventDefault();
    const btn = document.getElementById('btnSaveCustomer');
    const originalIdPel = document.getElementById('custOriginalIdPel').value.trim();

    const payload = {
      idPel: document.getElementById('custIdPel').value.trim(),
      nama: document.getElementById('custNama').value.trim(),
      alamat: document.getElementById('custAlamat').value.trim(),
      noHp: document.getElementById('custNoHp').value.trim() || '-',
      noTelp: document.getElementById('custNoTelp').value.trim() || '-',
      tarif: document.getElementById('custTarif').value,
      dayaKva: document.getElementById('custDaya').value.trim(),
      latitude: document.getElementById('custLat').value.trim(),
      longitude: document.getElementById('custLng').value.trim()
    };

    if (!payload.idPel || !payload.nama) {
      showToast('ID Pel dan Nama Pelanggan wajib diisi.', 'warning');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Menyimpan...';

    try {
      const res = originalIdPel
        ? await window.AppApi.updateCustomer(originalIdPel, payload)
        : await window.AppApi.addCustomer(payload);

      closeModal('customerModal');
      showToast(res.message || 'Data pelanggan berhasil disimpan.', 'success');
      await syncData(false);

      const saved = state.customers.find((c) => c.idPel === payload.idPel);
      if (saved && hasCoords(saved)) {
        switchView('view-map');
        window.AppMap.focusCustomer(saved, true);
      }
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan pelanggan.', 'error', 4000);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan Data';
    }
  }

  async function handleDeleteCustomer() {
    const idPel = document.getElementById('custOriginalIdPel').value.trim();
    const nama = document.getElementById('custNama').value.trim();
    if (!idPel) return;

    if (!window.confirm(`Hapus pelanggan "${nama}" (IDPEL ${idPel}) dari database?`)) return;

    try {
      const res = await window.AppApi.deleteCustomer(idPel);
      closeModal('customerModal');
      closeCustomerSheet();
      showToast(res.message || 'Pelanggan dihapus.', 'success');
      await syncData(false);
    } catch (err) {
      showToast(err.message || 'Gagal menghapus pelanggan.', 'error');
    }
  }

  /* ==================== QUICK PIN LOCATION FOR EXISTING CUSTOMER ==================== */
  function startQuickPinForCustomer(idPel) {
    const cust = state.customers.find((c) => c.idPel === idPel);
    if (!cust) return;
    closeCustomerSheet();
    switchView('view-map');

    window.AppMap.enterPinPicker({
      title: `Tandai Lokasi: ${cust.nama}`,
      initialLat: hasCoords(cust) ? cust.latitude : undefined,
      initialLng: hasCoords(cust) ? cust.longitude : undefined,
      async onConfirm({ lat, lng }) {
        try {
          showToast('Menyimpan koordinat lokasi...', 'info', 2000);
          await window.AppApi.updateCustomer(cust.idPel, {
            ...cust,
            latitude: lat,
            longitude: lng
          });
          showToast(`Lokasi ${cust.nama} berhasil ditandai!`, 'success');
          await syncData(false);
          const updated = state.customers.find((x) => x.idPel === cust.idPel);
          if (updated) window.AppMap.focusCustomer(updated, true);
        } catch (err) {
          showToast(err.message || 'Gagal menyimpan koordinat.', 'error');
        }
      },
      onCancel() {
        showToast('Penandaan lokasi dibatalkan.', 'info', 1800);
      }
    });
  }

  /* ==================== VISIT MODAL ==================== */
  function openVisitModal(preselectedIdPel = null) {
    const select = document.getElementById('visitCustomerSelect');
    if (select) {
      const sorted = [...state.customers].sort((a, b) => a.nama.localeCompare(b.nama));
      select.innerHTML = sorted
        .map(
          (c) =>
            `<option value="${escapeHtml(c.idPel)}" ${c.idPel === preselectedIdPel ? 'selected' : ''}>${escapeHtml(c.nama)} (${escapeHtml(c.idPel)})</option>`
        )
        .join('');
    }

    document.getElementById('visitTanggal').value = getNowDateTimeLocal();
    document.getElementById('visitPetugas').value = localStorage.getItem(STORAGE_KEYS.LAST_PETUGAS) || '';
    document.getElementById('visitKeperluan').value = 'Kunjungan Rutin / Silaturahmi';
    document.getElementById('visitStatus').value = 'Selesai';
    document.getElementById('visitCatatan').value = '';
    document.getElementById('visitFotoUrl').value = '';
    clearPendingPhoto();

    document.getElementById('visitModal')?.classList.remove('hidden');
  }

  function clearPendingPhoto() {
    state.pendingPhotoDataUrl = '';
    const fileInput = document.getElementById('visitFotoFile');
    if (fileInput) fileInput.value = '';
    document.getElementById('visitPhotoPreviewWrap')?.classList.add('hidden');
    document.getElementById('btnClearPhoto')?.classList.add('hidden');
  }

  async function handlePhotoSelected(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      showToast('Mengompres foto...', 'info', 1500);
      const dataUrl = await compressImageToDataUrl(file, 42000);
      state.pendingPhotoDataUrl = dataUrl;
      const img = document.getElementById('visitPhotoPreview');
      if (img) img.src = dataUrl;
      document.getElementById('visitPhotoPreviewWrap')?.classList.remove('hidden');
      document.getElementById('btnClearPhoto')?.classList.remove('hidden');
    } catch (err) {
      showToast(err.message || 'Gagal memproses foto.', 'error');
    }
  }

  async function handleSaveVisit(e) {
    e.preventDefault();
    const btn = document.getElementById('btnSaveVisit');
    const idPel = document.getElementById('visitCustomerSelect').value;
    const customer = state.customers.find((c) => c.idPel === idPel);
    const petugas = document.getElementById('visitPetugas').value.trim();

    if (!idPel || !petugas) {
      showToast('Pelanggan dan Nama Petugas wajib diisi.', 'warning');
      return;
    }

    localStorage.setItem(STORAGE_KEYS.LAST_PETUGAS, petugas);

    const manualUrl = document.getElementById('visitFotoUrl').value.trim();
    const payload = {
      idPel,
      namaPelanggan: customer ? customer.nama : idPel,
      tanggalKunjungan: document.getElementById('visitTanggal').value.replace('T', ' '),
      petugas,
      keperluan: document.getElementById('visitKeperluan').value,
      status: document.getElementById('visitStatus').value,
      catatan: document.getElementById('visitCatatan').value.trim(),
      fotoUrl: manualUrl || state.pendingPhotoDataUrl || ''
    };

    btn.disabled = true;
    btn.textContent = 'Menyimpan...';

    try {
      const res = await window.AppApi.addVisit(payload);
      closeModal('visitModal');
      showToast(res.message || 'Kunjungan berhasil dicatat.', 'success');
      await syncData(false);
    } catch (err) {
      showToast(err.message || 'Gagal mencatat kunjungan.', 'error', 4000);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan Kunjungan';
    }
  }

  async function handleDeleteVisit(idKunjungan) {
    if (!window.confirm('Hapus riwayat kunjungan ini?')) return;
    try {
      const res = await window.AppApi.deleteVisit(idKunjungan);
      showToast(res.message || 'Riwayat kunjungan dihapus.', 'success');
      await syncData(false);
    } catch (err) {
      showToast(err.message || 'Gagal menghapus kunjungan.', 'error');
    }
  }

  /* ==================== NAVIGATION & SETTINGS ==================== */
  function switchView(viewId) {
    state.activeView = viewId;
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === viewId));
    document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.view === viewId));

    if (viewId === 'view-map') {
      window.AppMap.invalidateSize();
    }
  }

  function loadSettingsUI() {
    const input = document.getElementById('inputApiBase');
    if (input) input.value = window.AppApi.getSteinUrl();
  }

  /* ==================== EVENT BINDINGS ==================== */
  function bindEvents() {
    // Bottom navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Map Search & Filters
    const mapSearch = document.getElementById('mapSearchInput');
    const mapClear = document.getElementById('mapSearchClear');
    mapSearch?.addEventListener('input', () => {
      state.mapSearch = mapSearch.value;
      mapClear?.classList.toggle('hidden', !state.mapSearch);
      renderMapMarkers();
    });
    mapClear?.addEventListener('click', () => {
      mapSearch.value = '';
      state.mapSearch = '';
      mapClear.classList.add('hidden');
      renderMapMarkers();
    });

    document.querySelectorAll('#mapFilterChips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#mapFilterChips .chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        state.mapFilter = chip.dataset.filter;
        renderMapMarkers();
        if (state.mapFilter === 'unmapped') {
          const unmappedCount = state.customers.filter((c) => !hasCoords(c)).length;
          showToast(`${unmappedCount} pelanggan belum punya koordinat. Buka tab Pelanggan untuk menandai.`, 'info', 3000);
        }
      });
    });

    // Map Controls
    document.getElementById('btnSyncNow')?.addEventListener('click', () => syncData(false));
    document.getElementById('btnLocateMe')?.addEventListener('click', () => window.AppMap.locateUser({ fly: true }));
    document.getElementById('btnToggleLayer')?.addEventListener('click', () => window.AppMap.toggleBaseLayer());
    document.getElementById('btnCompassToggle')?.addEventListener('click', () => window.AppMap.handleCompassClick());
    document.getElementById('btnFitAll')?.addEventListener('click', () => window.AppMap.fitAllCustomers(state.customers));
    document.getElementById('fabAddCustomer')?.addEventListener('click', () => openCustomerModal(null));

    // Route Banner Controls
    document.getElementById('btnToggleRouteSteps')?.addEventListener('click', () => window.AppMap.toggleRouteInstructions());
    document.getElementById('btnCloseRoute')?.addEventListener('click', () => window.AppMap.clearRoute());

    // Pin Picker Controls
    document.getElementById('btnPinUseGps')?.addEventListener('click', () => window.AppMap.locateUser({ fly: true }));
    document.getElementById('btnPinConfirm')?.addEventListener('click', () => window.AppMap.confirmPinPicker());
    document.getElementById('btnPinCancel')?.addEventListener('click', () => window.AppMap.cancelPinPicker());

    // List View Search & Filter
    document.getElementById('listSearchInput')?.addEventListener('input', (e) => {
      state.listSearch = e.target.value;
      renderCustomerList();
    });
    document.querySelectorAll('#listFilterChips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#listFilterChips .chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        state.listFilter = chip.dataset.filter;
        renderCustomerList();
      });
    });
    document.getElementById('btnListAddCustomer')?.addEventListener('click', () => openCustomerModal(null));

    // Visit View Search & Filter
    document.getElementById('visitSearchInput')?.addEventListener('input', (e) => {
      state.visitSearch = e.target.value;
      renderVisitList();
    });
    document.querySelectorAll('#visitStatusChips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#visitStatusChips .chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        state.visitStatus = chip.dataset.status;
        renderVisitList();
      });
    });
    document.getElementById('btnAddVisitGlobal')?.addEventListener('click', () => openVisitModal(null));

    // Sheet Backdrop & Handle
    document.getElementById('sheetBackdrop')?.addEventListener('click', closeCustomerSheet);
    document.getElementById('sheetCloseHandle')?.addEventListener('click', closeCustomerSheet);

    // Modals close buttons & backdrops
    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => closeModal(el.dataset.closeModal));
    });

    // Customer Form
    document.getElementById('customerForm')?.addEventListener('submit', handleSaveCustomer);
    document.getElementById('btnDeleteCustomer')?.addEventListener('click', handleDeleteCustomer);
    document.getElementById('custQuickPasteCoord')?.addEventListener('input', (e) => {
      const parsed = parseCoordPair(e.target.value);
      if (parsed) {
        document.getElementById('custLat').value = parsed.lat;
        document.getElementById('custLng').value = parsed.lng;
        showToast(`Koordinat terdeteksi: ${parsed.lat}, ${parsed.lng}`, 'success', 2000);
      }
    });
    document.getElementById('btnFormUseGps')?.addEventListener('click', async () => {
      try {
        const pos = await window.AppMap.locateUser({ fly: false });
        document.getElementById('custLat').value = pos.lat.toFixed(6);
        document.getElementById('custLng').value = pos.lng.toFixed(6);
        showToast(`Koordinat GPS diisi (±${Math.round(pos.accuracy)}m)`, 'success');
      } catch (_) {}
    });
    document.getElementById('btnFormPickMap')?.addEventListener('click', () => {
      const curLat = parseFloat(document.getElementById('custLat').value);
      const curLng = parseFloat(document.getElementById('custLng').value);
      closeModal('customerModal');
      switchView('view-map');
      window.AppMap.enterPinPicker({
        title: 'Pilih Titik Lokasi Pelanggan',
        initialLat: Number.isNaN(curLat) ? undefined : curLat,
        initialLng: Number.isNaN(curLng) ? undefined : curLng,
        onConfirm({ lat, lng }) {
          document.getElementById('custLat').value = lat;
          document.getElementById('custLng').value = lng;
          document.getElementById('customerModal')?.classList.remove('hidden');
          showToast('Koordinat peta dimasukkan ke form.', 'success', 2000);
        },
        onCancel() {
          document.getElementById('customerModal')?.classList.remove('hidden');
        }
      });
    });

    // Visit Form
    document.getElementById('visitForm')?.addEventListener('submit', handleSaveVisit);
    document.getElementById('visitFotoFile')?.addEventListener('change', handlePhotoSelected);
    document.getElementById('btnClearPhoto')?.addEventListener('click', clearPendingPhoto);

    // Settings buttons
    document.getElementById('btnTestConnection')?.addEventListener('click', () => syncData(false));
    document.getElementById('btnSaveApiBase')?.addEventListener('click', () => {
      const val = document.getElementById('inputApiBase').value;
      window.AppApi.setSteinUrl(val);
      showToast('URL SteinHQ disimpan. Menyinkronkan...', 'info', 2000);
      syncData(false);
    });
    document.getElementById('btnFixCoords')?.addEventListener('click', async () => {
      try {
        const res = await window.AppApi.fixCoordinates();
        showToast(res.message || 'Format koordinat dinormalkan.', 'success', 3500);
        await syncData(false);
      } catch (err) {
        showToast(err.message || 'Gagal menormalkan koordinat.', 'error', 3500);
      }
    });
    document.getElementById('btnExportCustomersCsv')?.addEventListener('click', () => {
      exportToCsv(
        'pelanggan-tm-up3-magelang.csv',
        ['ID Pel', 'Nama', 'Alamat', 'No Telp Pemohon', 'No Hp Pemohon', 'Tarif', 'Daya (KVA)', 'Kunjungan Terakhir', 'Total Kunjungan', 'Latitude', 'Longitude'],
        state.customers.map((c) => [
          c.idPel,
          c.nama,
          c.alamat,
          c.noTelp,
          c.noHp,
          c.tarif,
          c.dayaKva,
          c.kunjunganTerakhir,
          c.totalKunjungan,
          hasCoords(c) ? c.latitude : '',
          hasCoords(c) ? c.longitude : ''
        ])
      );
      showToast('File CSV Pelanggan berhasil diunduh.', 'success');
    });
    document.getElementById('btnExportVisitsCsv')?.addEventListener('click', () => {
      exportToCsv(
        'riwayat-kunjungan-tm-up3-magelang.csv',
        ['ID Kunjungan', 'ID Pel', 'Nama Pelanggan', 'Tanggal Kunjungan', 'Petugas', 'Keperluan', 'Status', 'Catatan', 'Foto URL'],
        state.visits.map((v) => [
          v.idKunjungan,
          v.idPel,
          v.namaPelanggan,
          v.tanggalKunjungan,
          v.petugas,
          v.keperluan,
          v.status,
          v.catatan,
          v.fotoUrl
        ])
      );
      showToast('File CSV Riwayat Kunjungan berhasil diunduh.', 'success');
    });
    document.getElementById('btnResetLocalCache')?.addEventListener('click', () => {
      if (!window.confirm('Reset cache lokal ke data awal?')) return;
      window.AppApi.resetLocalCache();
      syncData(false);
    });

    // Global Event Delegation for Dynamic Cards & Sheet Buttons
    document.addEventListener('click', (e) => {
      const actionEl = e.target.closest('[data-action]');
      if (actionEl) {
        e.stopPropagation();
        const action = actionEl.dataset.action;
        const id = actionEl.dataset.id;

        if (action === 'locate-cust') {
          const cust = state.customers.find((c) => c.idPel === id);
          if (cust) {
            switchView('view-map');
            window.AppMap.focusCustomer(cust, true);
          }
        } else if (action === 'pin-cust') {
          startQuickPinForCustomer(id);
        } else if (action === 'visit-cust') {
          closeCustomerSheet();
          openVisitModal(id);
        } else if (action === 'edit-cust') {
          const cust = state.customers.find((c) => c.idPel === id);
          if (cust) {
            closeCustomerSheet();
            openCustomerModal(cust);
          }
        } else if (action === 'route-cust') {
          const cust = state.customers.find((c) => c.idPel === id);
          if (cust) {
            closeCustomerSheet();
            switchView('view-map');
            window.AppMap.startRouteTo(cust);
          }
        } else if (action === 'open-cust-sheet') {
          openCustomerSheet(id);
        } else if (action === 'delete-visit') {
          handleDeleteVisit(id);
        } else if (action === 'copy-idpel') {
          if (navigator.clipboard) {
            navigator.clipboard.writeText(id).then(() => showToast(`IDPEL ${id} disalin`, 'success', 1800));
          }
        } else if (action === 'view-photo') {
          const url = actionEl.dataset.url;
          const img = document.getElementById('photoModalImg');
          if (img && url) {
            img.src = url;
            document.getElementById('photoModal')?.classList.remove('hidden');
          }
        }
        return;
      }

      const custCard = e.target.closest('.customer-card[data-customer-id]');
      if (custCard) {
        openCustomerSheet(custCard.dataset.customerId);
      }
    });
  }
})();
