window.AppApi = (() => {
  const { STORAGE_KEYS, SEED_CUSTOMERS, DEFAULT_STEIN_URL } = window.APP_CONFIG;
  const { normalizeCoord, formatPhone } = window.AppUtils;

  const SHEET_PELANGGAN = 'Data Pelanggan';
  const SHEET_KUNJUNGAN = 'Riwayat Kunjungan';

  // 'vercel' (Vercel /api -> SteinHQ) | 'stein-direct' (Direct browser -> SteinHQ) | 'local' (Offline cache)
  let mode = 'local';
  let lastMeta = null;

  function getApiBase() {
    const saved = (localStorage.getItem(STORAGE_KEYS.API_BASE) || '').trim();
    return saved.replace(/\/+$/, '');
  }

  function setApiBase(url) {
    const cleaned = String(url || '').trim().replace(/\/+$/, '');
    if (cleaned) localStorage.setItem(STORAGE_KEYS.API_BASE, cleaned);
    else localStorage.removeItem(STORAGE_KEYS.API_BASE);
  }

  function getSteinUrl() {
    const saved = (localStorage.getItem(STORAGE_KEYS.STEIN_URL) || '').trim();
    return (saved || DEFAULT_STEIN_URL).replace(/\/+$/, '');
  }

  function setSteinUrl(url) {
    const cleaned = String(url || '').trim().replace(/\/+$/, '');
    if (cleaned) localStorage.setItem(STORAGE_KEYS.STEIN_URL, cleaned);
    else localStorage.removeItem(STORAGE_KEYS.STEIN_URL);
  }

  function endpoint(path) {
    return `${getApiBase()}${path}`;
  }

  function getMode() {
    return mode;
  }

  function getLastMeta() {
    return lastMeta;
  }

  function cleanStr(val) {
    if (val === null || val === undefined) return '';
    return String(val).replace(/^'+/, '').trim();
  }

  function formatCoordForSheet(num) {
    if (num === null || num === undefined || num === '') return '';
    return String(num).replace('.', ',');
  }

  function toWibNow() {
    const d = new Date();
    const pad = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /* ==================== LOCAL CACHE FALLBACK ==================== */
  function readLocalCustomers() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CUSTOMERS);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    const seeded = SEED_CUSTOMERS.map((c) => ({ ...c }));
    localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(seeded));
    return seeded;
  }

  function writeLocalCustomers(list) {
    localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(list));
  }

  function readLocalVisits() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.VISITS);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return [];
  }

  function writeLocalVisits(list) {
    localStorage.setItem(STORAGE_KEYS.VISITS, JSON.stringify(list));
  }

  function resetLocalCache() {
    localStorage.removeItem(STORAGE_KEYS.CUSTOMERS);
    localStorage.removeItem(STORAGE_KEYS.VISITS);
  }

  function recalcLocalVisitStats(customers, visits) {
    const stats = {};
    for (const v of visits) {
      if (!stats[v.idPel]) stats[v.idPel] = { count: 0, lastDate: v.tanggalKunjungan || '' };
      stats[v.idPel].count += 1;
      if ((v.tanggalKunjungan || '') > stats[v.idPel].lastDate) {
        stats[v.idPel].lastDate = v.tanggalKunjungan;
      }
    }
    return customers.map((c) => {
      const s = stats[c.idPel];
      return {
        ...c,
        totalKunjungan: s ? s.count : c.totalKunjungan || 0,
        kunjunganTerakhir: s ? s.lastDate : c.kunjunganTerakhir || ''
      };
    });
  }

  /* ==================== TIER 1: VERCEL API CALLER ==================== */
  async function vercelFetch(path, options = {}) {
    const res = await fetch(endpoint(path), {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Vercel /api tidak aktif di host ini.');
    }
    const json = await res.json();
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || json.message || `HTTP ${res.status}`);
    }
    return json;
  }

  /* ==================== TIER 2: DIRECT STEINHQ CLIENT ==================== */
  async function steinFetch(sheetName, options = {}) {
    const base = getSteinUrl();
    const url = `${base}/${encodeURIComponent(sheetName)}`;
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (_) {
      data = { raw: text };
    }
    if (!res.ok) {
      throw new Error((data && (data.error || data.message)) || `SteinHQ HTTP ${res.status}`);
    }
    return data;
  }

  async function loadAllDirectStein() {
    const [rawCustomers, rawVisits] = await Promise.all([
      steinFetch(SHEET_PELANGGAN),
      steinFetch(SHEET_KUNJUNGAN).catch(() => [])
    ]);

    const visits = [];
    for (let i = 0; i < (Array.isArray(rawVisits) ? rawVisits.length : 0); i++) {
      const r = rawVisits[i] || {};
      const idKunjungan = cleanStr(r['ID Kunjungan']);
      const idPel = cleanStr(r['ID Pel']);
      if (!idKunjungan && !idPel) continue;
      visits.push({
        idKunjungan: idKunjungan || `KNJ-${i + 1}`,
        idPel,
        namaPelanggan: cleanStr(r['Nama Pelanggan']),
        tanggalKunjungan: cleanStr(r['Tanggal Kunjungan']),
        petugas: cleanStr(r['Petugas']),
        keperluan: cleanStr(r['Keperluan']) || 'Kunjungan Rutin',
        status: cleanStr(r['Status']) || 'Selesai',
        catatan: cleanStr(r['Catatan']),
        fotoUrl: cleanStr(r['Foto URL']),
        dibuatPada: cleanStr(r['Dibuat Pada'])
      });
    }

    visits.sort((a, b) => (b.tanggalKunjungan || '').localeCompare(a.tanggalKunjungan || ''));

    const statsMap = {};
    for (const v of visits) {
      if (!v.idPel) continue;
      if (!statsMap[v.idPel]) statsMap[v.idPel] = { count: 0, lastDate: v.tanggalKunjungan || '' };
      statsMap[v.idPel].count += 1;
      if ((v.tanggalKunjungan || '') > statsMap[v.idPel].lastDate) {
        statsMap[v.idPel].lastDate = v.tanggalKunjungan;
      }
    }

    const customers = [];
    for (let i = 0; i < (Array.isArray(rawCustomers) ? rawCustomers.length : 0); i++) {
      const r = rawCustomers[i] || {};
      const idPel = cleanStr(r['ID Pel']);
      const nama = cleanStr(r['Nama']);
      if (!idPel && !nama) continue;
      const stats = statsMap[idPel];
      const dayaNum = Number(String(r['Daya (KVA)'] || '').replace(/[^0-9.]/g, ''));
      customers.push({
        idPel,
        nama,
        alamat: cleanStr(r['Alamat']),
        noTelp: formatPhone(r['No Telp Pemohon']),
        noHp: formatPhone(r['No Hp Pemohon']),
        tarif: cleanStr(r['Tarif']).toUpperCase(),
        dayaKva: Number.isNaN(dayaNum) || r['Daya (KVA)'] === '' ? '' : dayaNum,
        kunjunganTerakhir: stats ? stats.lastDate : cleanStr(r['Kunjungan Terakhir']),
        totalKunjungan: stats ? stats.count : Number(r['Total Kunjungan']) || 0,
        latitude: normalizeCoord(r['Latitude'], true),
        longitude: normalizeCoord(r['Longitude'], false)
      });
    }

    return {
      customers,
      visits,
      meta: {
        provider: 'SteinHQ (Direct)',
        spreadsheetName: 'Database Tracking Pelanggan Menengah',
        updatedAt: new Date().toISOString()
      }
    };
  }

  async function syncDirectSteinVisitSummary(idPel) {
    try {
      const rawVisits = await steinFetch(SHEET_KUNJUNGAN);
      const matching = (Array.isArray(rawVisits) ? rawVisits : []).filter(
        (v) => cleanStr(v && v['ID Pel']) === idPel && cleanStr(v && v['ID Kunjungan'])
      );
      let lastDate = '';
      for (const v of matching) {
        const dt = cleanStr(v['Tanggal Kunjungan']);
        if (dt > lastDate) lastDate = dt;
      }
      await steinFetch(SHEET_PELANGGAN, {
        method: 'PUT',
        body: {
          condition: { 'ID Pel': idPel },
          set: { 'Kunjungan Terakhir': lastDate, 'Total Kunjungan': String(matching.length) },
          limit: 1
        }
      });
    } catch (_) {}
  }

  /* ==================== PUBLIC API METHODS ==================== */
  async function loadAll() {
    // 1) Coba lewat Vercel Serverless API (/api/data)
    try {
      const data = await vercelFetch('/api/data', { method: 'GET' });
      mode = 'vercel';
      lastMeta = data.meta || null;
      writeLocalCustomers(data.customers || []);
      writeLocalVisits(data.visits || []);
      return { mode, customers: data.customers || [], visits: data.visits || [], meta: lastMeta };
    } catch (_) {
      // Lanjut ke Direct SteinHQ jika sedang dijalankan lokal tanpa Vercel dev server
    }

    // 2) Coba langsung ke SteinHQ API
    try {
      const data = await loadAllDirectStein();
      mode = 'stein-direct';
      lastMeta = data.meta;
      writeLocalCustomers(data.customers);
      writeLocalVisits(data.visits);
      return { mode, customers: data.customers, visits: data.visits, meta: lastMeta };
    } catch (err) {
      // 3) Fallback offline cache
      mode = 'local';
      const visits = readLocalVisits();
      const customers = recalcLocalVisitStats(readLocalCustomers(), visits);
      return { mode, customers, visits, error: err.message };
    }
  }

  async function addCustomer(payload) {
    const cleaned = {
      idPel: cleanStr(payload.idPel),
      nama: cleanStr(payload.nama),
      alamat: cleanStr(payload.alamat),
      noTelp: formatPhone(payload.noTelp),
      noHp: formatPhone(payload.noHp),
      tarif: cleanStr(payload.tarif || 'I3').toUpperCase(),
      dayaKva: payload.dayaKva !== '' ? Number(payload.dayaKva) : '',
      latitude: normalizeCoord(payload.latitude, true),
      longitude: normalizeCoord(payload.longitude, false)
    };

    if (mode === 'vercel') {
      return vercelFetch('/api/customers', {
        method: 'POST',
        body: JSON.stringify({ data: cleaned })
      });
    }

    if (mode === 'stein-direct') {
      const existing = await steinFetch(SHEET_PELANGGAN);
      if (Array.isArray(existing) && existing.some((r) => cleanStr(r && r['ID Pel']) === cleaned.idPel)) {
        throw new Error(`ID Pel ${cleaned.idPel} sudah terdaftar.`);
      }
      await steinFetch(SHEET_PELANGGAN, {
        method: 'POST',
        body: [
          {
            'ID Pel': cleaned.idPel,
            Nama: cleaned.nama,
            Alamat: cleaned.alamat,
            'No Telp Pemohon': cleaned.noTelp,
            'No Hp Pemohon': cleaned.noHp,
            Tarif: cleaned.tarif,
            'Daya (KVA)': cleaned.dayaKva !== '' ? String(cleaned.dayaKva) : '',
            'Kunjungan Terakhir': '',
            'Total Kunjungan': '0',
            Latitude: formatCoordForSheet(cleaned.latitude),
            Longitude: formatCoordForSheet(cleaned.longitude)
          }
        ]
      });
      return { ok: true, message: 'Pelanggan berhasil ditambahkan ke Google Sheets.' };
    }

    const list = readLocalCustomers();
    if (list.some((c) => c.idPel === cleaned.idPel)) {
      throw new Error(`ID Pel ${cleaned.idPel} sudah terdaftar.`);
    }
    list.push({ ...cleaned, kunjunganTerakhir: '', totalKunjungan: 0 });
    writeLocalCustomers(list);
    return { ok: true, local: true, message: 'Pelanggan tersimpan (Offline Cache).' };
  }

  async function updateCustomer(originalIdPel, payload) {
    const cleaned = {
      idPel: cleanStr(payload.idPel || originalIdPel),
      nama: cleanStr(payload.nama),
      alamat: cleanStr(payload.alamat),
      noTelp: formatPhone(payload.noTelp),
      noHp: formatPhone(payload.noHp),
      tarif: cleanStr(payload.tarif || 'I3').toUpperCase(),
      dayaKva: payload.dayaKva !== '' ? Number(payload.dayaKva) : '',
      latitude: normalizeCoord(payload.latitude, true),
      longitude: normalizeCoord(payload.longitude, false)
    };

    if (mode === 'vercel') {
      return vercelFetch('/api/customers', {
        method: 'PUT',
        body: JSON.stringify({ originalIdPel, data: cleaned })
      });
    }

    if (mode === 'stein-direct') {
      await steinFetch(SHEET_PELANGGAN, {
        method: 'PUT',
        body: {
          condition: { 'ID Pel': cleanStr(originalIdPel) },
          set: {
            'ID Pel': cleaned.idPel,
            Nama: cleaned.nama,
            Alamat: cleaned.alamat,
            'No Telp Pemohon': cleaned.noTelp,
            'No Hp Pemohon': cleaned.noHp,
            Tarif: cleaned.tarif,
            'Daya (KVA)': cleaned.dayaKva !== '' ? String(cleaned.dayaKva) : '',
            Latitude: formatCoordForSheet(cleaned.latitude),
            Longitude: formatCoordForSheet(cleaned.longitude)
          },
          limit: 1
        }
      });
      return { ok: true, message: 'Data pelanggan diperbarui di Google Sheets.' };
    }

    const list = readLocalCustomers();
    const idx = list.findIndex((c) => c.idPel === originalIdPel);
    if (idx === -1) throw new Error('Pelanggan tidak ditemukan.');
    list[idx] = { ...list[idx], ...cleaned };
    writeLocalCustomers(list);
    return { ok: true, local: true, message: 'Data pelanggan diperbarui (Offline Cache).' };
  }

  async function deleteCustomer(idPel) {
    if (mode === 'vercel') {
      return vercelFetch(`/api/customers?idPel=${encodeURIComponent(idPel)}`, {
        method: 'DELETE'
      });
    }

    if (mode === 'stein-direct') {
      await steinFetch(SHEET_PELANGGAN, {
        method: 'DELETE',
        body: { condition: { 'ID Pel': cleanStr(idPel) }, limit: 1 }
      });
      return { ok: true, message: 'Data pelanggan dihapus dari Google Sheets.' };
    }

    writeLocalCustomers(readLocalCustomers().filter((c) => c.idPel !== idPel));
    return { ok: true, local: true, message: 'Pelanggan dihapus (Offline Cache).' };
  }

  async function addVisit(payload) {
    const cleaned = {
      idPel: cleanStr(payload.idPel),
      namaPelanggan: cleanStr(payload.namaPelanggan),
      tanggalKunjungan: cleanStr(payload.tanggalKunjungan).replace('T', ' '),
      petugas: cleanStr(payload.petugas),
      keperluan: cleanStr(payload.keperluan || 'Kunjungan Rutin'),
      status: cleanStr(payload.status || 'Selesai'),
      catatan: cleanStr(payload.catatan),
      fotoUrl: cleanStr(payload.fotoUrl)
    };

    if (mode === 'vercel') {
      return vercelFetch('/api/visits', {
        method: 'POST',
        body: JSON.stringify({ data: cleaned })
      });
    }

    if (mode === 'stein-direct') {
      const nowStr = toWibNow();
      const idKunjungan = `KNJ-${nowStr.replace(/[^0-9]/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
      await steinFetch(SHEET_KUNJUNGAN, {
        method: 'POST',
        body: [
          {
            'ID Kunjungan': idKunjungan,
            'ID Pel': cleaned.idPel,
            'Nama Pelanggan': cleaned.namaPelanggan,
            'Tanggal Kunjungan': cleaned.tanggalKunjungan || nowStr,
            Petugas: cleaned.petugas,
            Keperluan: cleaned.keperluan,
            Status: cleaned.status,
            Catatan: cleaned.catatan,
            'Foto URL': cleaned.fotoUrl,
            'Dibuat Pada': nowStr
          }
        ]
      });
      await syncDirectSteinVisitSummary(cleaned.idPel);
      return { ok: true, idKunjungan, message: 'Kunjungan dicatat ke Google Sheets.' };
    }

    const visits = readLocalVisits();
    const idKunjungan = `KNJ-LOCAL-${Date.now()}`;
    visits.unshift({ ...cleaned, idKunjungan, dibuatPada: cleaned.tanggalKunjungan });
    writeLocalVisits(visits);
    writeLocalCustomers(recalcLocalVisitStats(readLocalCustomers(), visits));
    return { ok: true, local: true, idKunjungan, message: 'Kunjungan dicatat (Offline Cache).' };
  }

  async function deleteVisit(idKunjungan) {
    if (mode === 'vercel') {
      return vercelFetch(`/api/visits?idKunjungan=${encodeURIComponent(idKunjungan)}`, {
        method: 'DELETE'
      });
    }

    if (mode === 'stein-direct') {
      let idPel = '';
      try {
        const all = await steinFetch(SHEET_KUNJUNGAN);
        const found = (Array.isArray(all) ? all : []).find((v) => cleanStr(v && v['ID Kunjungan']) === cleanStr(idKunjungan));
        if (found) idPel = cleanStr(found['ID Pel']);
      } catch (_) {}

      await steinFetch(SHEET_KUNJUNGAN, {
        method: 'DELETE',
        body: { condition: { 'ID Kunjungan': cleanStr(idKunjungan) }, limit: 1 }
      });
      if (idPel) await syncDirectSteinVisitSummary(idPel);
      return { ok: true, message: 'Riwayat kunjungan dihapus dari Google Sheets.' };
    }

    const visits = readLocalVisits().filter((v) => v.idKunjungan !== idKunjungan);
    writeLocalVisits(visits);
    writeLocalCustomers(recalcLocalVisitStats(readLocalCustomers(), visits));
    return { ok: true, local: true, message: 'Kunjungan dihapus (Offline Cache).' };
  }

  async function fixCoordinates() {
    if (mode === 'vercel') {
      return vercelFetch('/api/fix-coordinates', { method: 'POST' });
    }

    if (mode === 'stein-direct') {
      const rawCustomers = await steinFetch(SHEET_PELANGGAN);
      let fixed = 0;
      for (const r of Array.isArray(rawCustomers) ? rawCustomers : []) {
        const idPel = cleanStr(r && r['ID Pel']);
        if (!idPel) continue;
        const lat = normalizeCoord(r['Latitude'], true);
        const lng = normalizeCoord(r['Longitude'], false);
        if (lat === null && lng === null) continue;
        const outLat = formatCoordForSheet(lat);
        const outLng = formatCoordForSheet(lng);
        if (String(r['Latitude'] || '').trim() !== outLat || String(r['Longitude'] || '').trim() !== outLng) {
          await steinFetch(SHEET_PELANGGAN, {
            method: 'PUT',
            body: {
              condition: { 'ID Pel': idPel },
              set: { Latitude: outLat, Longitude: outLng },
              limit: 1
            }
          });
          fixed += 1;
        }
      }
      return { ok: true, fixed, message: `Berhasil menormalkan ${fixed} baris koordinat pada Google Sheets.` };
    }

    throw new Error('Tidak dapat terhubung ke Google Sheets saat offline.');
  }

  return {
    getApiBase,
    setApiBase,
    getSteinUrl,
    setSteinUrl,
    getMode,
    getLastMeta,
    loadAll,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    addVisit,
    deleteVisit,
    fixCoordinates,
    resetLocalCache
  };
})();
