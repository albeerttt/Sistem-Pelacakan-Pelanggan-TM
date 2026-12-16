const SHEET_PELANGGAN = 'Data Pelanggan';
const SHEET_KUNJUNGAN = 'Riwayat Kunjungan';
const DEFAULT_STEIN_API_URL = 'https://api.steinhq.com/v1/storages/6b2243a692b1163e9771556e';

function getSteinBaseUrl() {
  return (process.env.STEIN_API_URL || DEFAULT_STEIN_API_URL).trim().replace(/\/+$/, '');
}

function isConfigured() {
  return Boolean(getSteinBaseUrl());
}

function getAuthHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const user = (process.env.STEIN_USERNAME || '').trim();
  const pass = (process.env.STEIN_PASSWORD || '').trim();
  if (user && pass) {
    headers.Authorization = 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
  }
  return headers;
}

/* ============================================================================
 * LOW-LEVEL STEINHQ REST API v1 CLIENT
 * ========================================================================== */

async function steinFetch(sheetName, options = {}) {
  const baseUrl = getSteinBaseUrl();
  const qs = options.query ? `?${options.query}` : '';
  const url = `${baseUrl}/${encodeURIComponent(sheetName)}${qs}`;

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers: getAuthHeaders(),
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
    const errMsg =
      (data && (data.error || data.message)) ||
      `SteinHQ API HTTP ${res.status} (${sheetName})`;
    throw new Error(errMsg);
  }

  return data;
}

/* ============================================================================
 * DATA NORMALIZERS (LOCALE in_ID COORDINATES & PHONES)
 * ========================================================================== */

function cleanStr(val) {
  if (val === null || val === undefined) return '';
  return String(val).replace(/^'+/, '').trim();
}

function cleanDaya(val) {
  if (val === null || val === undefined || val === '') return '';
  const num = Number(String(val).replace(/[^0-9.]/g, ''));
  return Number.isNaN(num) ? cleanStr(val) : num;
}

function formatPhone(val) {
  const s = cleanStr(val);
  if (!s || s === '-') return '-';
  if (/^8\d{7,13}$/.test(s)) return '0' + s;
  return s;
}

function toWibString(date = new Date()) {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const min = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function normalizeCoord(val, isLat) {
  if (val === null || val === undefined || val === '') return null;
  let str = String(val).replace(/^'+/, '').trim();
  if (!str || str === '-') return null;

  let num = NaN;
  if (typeof val === 'number') {
    num = val;
  } else {
    if (str.includes(',') && str.includes('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else if (str.includes(',')) {
      str = str.replace(',', '.');
    } else if ((str.match(/\./g) || []).length > 1) {
      str = str.replace(/\./g, '');
    }
    num = parseFloat(str);
  }

  if (Number.isNaN(num) || !Number.isFinite(num)) return null;

  const limit = isLat ? 90 : 180;
  if (Math.abs(num) <= limit) {
    return Number(num.toFixed(7));
  }

  // Pulihkan angka koordinat besar akibat locale in_ID (-7468893812042430 -> -7.4688938)
  const sign = num < 0 ? -1 : 1;
  const digits = String(Math.round(Math.abs(num)));
  if (digits.length < 4) return null;

  const intLen = isLat
    ? (digits.startsWith('10') || digits.startsWith('11') ? 2 : 1)
    : (digits.startsWith('1') ? 3 : 2);

  const fixed = sign * parseFloat(`${digits.slice(0, intLen)}.${digits.slice(intLen)}`);
  if (Number.isNaN(fixed) || Math.abs(fixed) > limit) return null;
  return Number(fixed.toFixed(7));
}

// Format koma desimal aman untuk Google Sheets locale in_ID via SteinHQ
function formatCoordForSheet(num) {
  if (num === null || num === undefined || num === '') return '';
  return String(num).replace('.', ',');
}

/* ============================================================================
 * HIGH-LEVEL DOMAIN OPERATIONS (STEINHQ)
 * ========================================================================== */

async function checkConnection() {
  const rows = await steinFetch(SHEET_PELANGGAN, { query: 'limit=1' });
  let hasVisitSheet = true;
  try {
    await steinFetch(SHEET_KUNJUNGAN, { query: 'limit=1' });
  } catch (_) {
    hasVisitSheet = false;
  }

  return {
    ok: true,
    configured: true,
    provider: 'SteinHQ',
    spreadsheetName: 'Database Tracking Pelanggan Menengah',
    hasVisitSheet,
    sampleLoaded: Array.isArray(rows),
    message: hasVisitSheet
      ? 'Terhubung ke Google Sheets via SteinHQ (Data Pelanggan & Riwayat Kunjungan siap)'
      : 'Terhubung ke Data Pelanggan via SteinHQ (tab Riwayat Kunjungan belum ditemukan)',
    timestamp: new Date().toISOString()
  };
}

async function getAllData() {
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
    if (!statsMap[v.idPel]) {
      statsMap[v.idPel] = { count: 0, lastDate: v.tanggalKunjungan || '' };
    }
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
    customers.push({
      idPel,
      nama,
      alamat: cleanStr(r['Alamat']),
      noTelp: formatPhone(r['No Telp Pemohon']),
      noHp: formatPhone(r['No Hp Pemohon']),
      tarif: cleanStr(r['Tarif']).toUpperCase(),
      dayaKva: cleanDaya(r['Daya (KVA)']),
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
      provider: 'SteinHQ',
      spreadsheetName: 'Database Tracking Pelanggan Menengah',
      updatedAt: new Date().toISOString(),
      totalCustomers: customers.length,
      totalVisits: visits.length
    }
  };
}

async function addCustomer(data) {
  const idPel = cleanStr(data.idPel);
  const nama = cleanStr(data.nama);
  if (!idPel || !nama) {
    throw new Error('ID Pel dan Nama Pelanggan wajib diisi.');
  }

  const existing = await steinFetch(SHEET_PELANGGAN);
  if (Array.isArray(existing) && existing.some((r) => cleanStr(r && r['ID Pel']) === idPel)) {
    throw new Error(`ID Pel ${idPel} sudah terdaftar di spreadsheet.`);
  }

  const lat = normalizeCoord(data.latitude, true);
  const lng = normalizeCoord(data.longitude, false);

  const rowObj = {
    'ID Pel': idPel,
    Nama: nama,
    Alamat: cleanStr(data.alamat),
    'No Telp Pemohon': formatPhone(data.noTelp),
    'No Hp Pemohon': formatPhone(data.noHp),
    Tarif: cleanStr(data.tarif).toUpperCase(),
    'Daya (KVA)': cleanDaya(data.dayaKva) !== '' ? String(cleanDaya(data.dayaKva)) : '',
    'Kunjungan Terakhir': cleanStr(data.kunjunganTerakhir),
    'Total Kunjungan': String(Number(data.totalKunjungan) || 0),
    Latitude: formatCoordForSheet(lat),
    Longitude: formatCoordForSheet(lng)
  };

  await steinFetch(SHEET_PELANGGAN, {
    method: 'POST',
    body: [rowObj]
  });

  return { ok: true, message: 'Pelanggan berhasil ditambahkan ke Google Sheets.', idPel };
}

async function updateCustomer(originalIdPel, data) {
  const lookupId = cleanStr(originalIdPel || data.idPel);
  const newIdPel = cleanStr(data.idPel) || lookupId;
  const nama = cleanStr(data.nama);

  if (!lookupId) throw new Error('ID Pel asli tidak ditemukan.');
  if (!nama) throw new Error('Nama Pelanggan wajib diisi.');

  const lat = normalizeCoord(data.latitude, true);
  const lng = normalizeCoord(data.longitude, false);

  const setObj = {
    'ID Pel': newIdPel,
    Nama: nama,
    Alamat: cleanStr(data.alamat),
    'No Telp Pemohon': formatPhone(data.noTelp),
    'No Hp Pemohon': formatPhone(data.noHp),
    Tarif: cleanStr(data.tarif).toUpperCase(),
    'Daya (KVA)': cleanDaya(data.dayaKva) !== '' ? String(cleanDaya(data.dayaKva)) : '',
    Latitude: formatCoordForSheet(lat),
    Longitude: formatCoordForSheet(lng)
  };

  const res = await steinFetch(SHEET_PELANGGAN, {
    method: 'PUT',
    body: {
      condition: { 'ID Pel': lookupId },
      set: setObj,
      limit: 1
    }
  });

  if (res && Number(res.totalUpdatedRows) === 0) {
    throw new Error(`Pelanggan dengan ID Pel ${lookupId} tidak ditemukan di spreadsheet.`);
  }

  // Perbarui referensi pada Riwayat Kunjungan jika ID Pel berubah
  if (newIdPel !== lookupId) {
    await steinFetch(SHEET_KUNJUNGAN, {
      method: 'PUT',
      body: {
        condition: { 'ID Pel': lookupId },
        set: { 'ID Pel': newIdPel, 'Nama Pelanggan': nama }
      }
    }).catch(() => {});
  }

  return { ok: true, message: 'Data pelanggan berhasil diperbarui.', idPel: newIdPel };
}

async function deleteCustomer(idPel) {
  const lookupId = cleanStr(idPel);
  if (!lookupId) throw new Error('ID Pel wajib diisi.');

  await steinFetch(SHEET_PELANGGAN, {
    method: 'DELETE',
    body: {
      condition: { 'ID Pel': lookupId },
      limit: 1
    }
  });

  return { ok: true, message: 'Data pelanggan berhasil dihapus.' };
}

async function addVisit(data) {
  const idPel = cleanStr(data.idPel);
  const namaPelanggan = cleanStr(data.namaPelanggan);
  const petugas = cleanStr(data.petugas);
  const tanggalKunjungan = cleanStr(data.tanggalKunjungan) || toWibString();

  if (!idPel) throw new Error('Pelanggan wajib dipilih.');
  if (!petugas) throw new Error('Nama petugas wajib diisi.');

  const fotoUrl = cleanStr(data.fotoUrl);
  if (fotoUrl.length > 48000) {
    throw new Error('Ukuran foto terlalu besar untuk sel Google Sheets. Gunakan foto lebih kecil atau tautan Drive.');
  }

  const nowStr = toWibString();
  const stamp = nowStr.replace(/[^0-9]/g, '');
  const idKunjungan = `KNJ-${stamp}-${Math.floor(100 + Math.random() * 900)}`;

  const rowObj = {
    'ID Kunjungan': idKunjungan,
    'ID Pel': idPel,
    'Nama Pelanggan': namaPelanggan,
    'Tanggal Kunjungan': tanggalKunjungan,
    Petugas: petugas,
    Keperluan: cleanStr(data.keperluan) || 'Kunjungan Rutin',
    Status: cleanStr(data.status) || 'Selesai',
    Catatan: cleanStr(data.catatan),
    'Foto URL': fotoUrl,
    'Dibuat Pada': nowStr
  };

  await steinFetch(SHEET_KUNJUNGAN, {
    method: 'POST',
    body: [rowObj]
  });

  await syncCustomerVisitSummary(idPel);

  return { ok: true, message: 'Kunjungan berhasil dicatat ke Google Sheets.', idKunjungan };
}

async function deleteVisit(idKunjungan) {
  const targetId = cleanStr(idKunjungan);
  if (!targetId) throw new Error('ID Kunjungan wajib diisi.');

  // Cari ID Pel terlebih dahulu agar statistik kunjungan bisa dihitung ulang
  let idPel = '';
  try {
    const allVisits = await steinFetch(SHEET_KUNJUNGAN);
    const found = (Array.isArray(allVisits) ? allVisits : []).find(
      (v) => cleanStr(v && v['ID Kunjungan']) === targetId
    );
    if (found) idPel = cleanStr(found['ID Pel']);
  } catch (_) {}

  await steinFetch(SHEET_KUNJUNGAN, {
    method: 'DELETE',
    body: {
      condition: { 'ID Kunjungan': targetId },
      limit: 1
    }
  });

  if (idPel) {
    await syncCustomerVisitSummary(idPel);
  }

  return { ok: true, message: 'Riwayat kunjungan berhasil dihapus.' };
}

async function syncCustomerVisitSummary(idPel) {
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
        set: {
          'Kunjungan Terakhir': lastDate,
          'Total Kunjungan': String(matching.length)
        },
        limit: 1
      }
    });
  } catch (_) {}
}

async function fixAllCoordinates() {
  const rawCustomers = await steinFetch(SHEET_PELANGGAN);
  if (!Array.isArray(rawCustomers) || rawCustomers.length === 0) {
    return { ok: true, fixed: 0, message: 'Belum ada data pelanggan.' };
  }

  let fixedCount = 0;
  for (const r of rawCustomers) {
    const idPel = cleanStr(r && r['ID Pel']);
    if (!idPel) continue;

    const rawLat = r['Latitude'];
    const rawLng = r['Longitude'];
    const lat = normalizeCoord(rawLat, true);
    const lng = normalizeCoord(rawLng, false);
    if (lat === null && lng === null) continue;

    const outLat = formatCoordForSheet(lat);
    const outLng = formatCoordForSheet(lng);
    if (String(rawLat || '').trim() !== outLat || String(rawLng || '').trim() !== outLng) {
      await steinFetch(SHEET_PELANGGAN, {
        method: 'PUT',
        body: {
          condition: { 'ID Pel': idPel },
          set: { Latitude: outLat, Longitude: outLng },
          limit: 1
        }
      });
      fixedCount += 1;
    }
  }

  return {
    ok: true,
    fixed: fixedCount,
    message: `Berhasil menormalkan ${fixedCount} baris koordinat pada Google Sheets.`
  };
}

/* ============================================================================
 * HTTP HELPERS FOR VERCEL ROUTES
 * ========================================================================== */

function applyCors(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

function sendJson(res, statusCode, payload) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.status(statusCode).end(JSON.stringify(payload));
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch (_) {
      return {};
    }
  }
  return req.body;
}

module.exports = {
  isConfigured,
  checkConnection,
  getAllData,
  addCustomer,
  updateCustomer,
  deleteCustomer,
  addVisit,
  deleteVisit,
  fixAllCoordinates,
  applyCors,
  sendJson,
  parseBody
};
