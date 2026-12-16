window.AppUtils = (() => {
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeCoord(val, isLat) {
    if (val === null || val === undefined || val === '') return null;
    let str = String(val).trim();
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

  function parseCoordPair(text) {
    if (!text) return null;
    const str = String(text).trim();

    // Pola Google Maps URL: @-7.4688,110.2267 atau q=-7.4688,110.2267 atau !3d-7.4688!4d110.2267
    const d34 = str.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
    if (d34) {
      const lat = normalizeCoord(d34[1], true);
      const lng = normalizeCoord(d34[2], false);
      if (lat !== null && lng !== null) return { lat, lng };
    }

    const pair = str.match(/(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)/);
    if (pair) {
      const lat = normalizeCoord(pair[1], true);
      const lng = normalizeCoord(pair[2], false);
      if (lat !== null && lng !== null) return { lat, lng };
    }

    return null;
  }

  function hasCoords(c) {
    return (
      c &&
      typeof c.latitude === 'number' &&
      typeof c.longitude === 'number' &&
      !Number.isNaN(c.latitude) &&
      !Number.isNaN(c.longitude) &&
      Math.abs(c.latitude) <= 90 &&
      Math.abs(c.longitude) <= 180
    );
  }

  function formatPhone(val) {
    const s = String(val || '').trim();
    if (!s || s === '-') return '-';
    if (/^8\d{7,13}$/.test(s)) return '0' + s;
    return s;
  }

  function toWhatsAppUrl(phone, customerName) {
    const clean = String(phone || '').replace(/[^0-9]/g, '');
    if (!clean || clean.length < 8) return null;
    let intl = clean;
    if (intl.startsWith('0')) intl = '62' + intl.slice(1);
    else if (intl.startsWith('8')) intl = '62' + intl;
    const text = encodeURIComponent(`Halo Bapak/Ibu PIC ${customerName || ''}, kami dari tim PLN UP3 Magelang.`);
    return `https://wa.me/${intl}?text=${text}`;
  }

  function toTelUrl(phone) {
    const clean = String(phone || '').replace(/[^0-9+]/g, '');
    if (!clean || clean.length < 7) return null;
    return `tel:${formatPhone(clean)}`;
  }

  function formatNumber(n) {
    if (n === null || n === undefined || n === '') return '-';
    const num = Number(n);
    if (Number.isNaN(num)) return String(n);
    return num.toLocaleString('id-ID');
  }

  function getNowDateTimeLocal() {
    const d = new Date();
    const pad = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatDateDisplay(val) {
    if (!val) return 'Belum pernah';
    const str = String(val).trim();
    const norm = str.replace('T', ' ');
    const m = norm.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?/);
    if (!m) return str;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const mon = months[Math.max(0, Math.min(11, parseInt(m[2], 10) - 1))];
    return m[4] ? `${parseInt(m[3], 10)} ${mon} ${m[1]}, ${m[4]}:${m[5]}` : `${parseInt(m[3], 10)} ${mon} ${m[1]}`;
  }

  function getTarifMeta(tarif) {
    const key = String(tarif || '').toUpperCase().trim();
    return window.APP_CONFIG.TARIF_META[key] || {
      ...window.APP_CONFIG.TARIF_META.DEFAULT,
      label: key || 'TM'
    };
  }

  function getStatusBadgeClass(status) {
    const s = String(status || '').toLowerCase();
    if (s.includes('tindak lanjut')) return 'badge-amber';
    if (s.includes('menunggu')) return 'badge-blue';
    return 'badge-emerald';
  }

  function compressImageToDataUrl(file, maxChars = 42000) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          let maxDim = 640;
          let quality = 0.72;
          let dataUrl = '';

          for (let attempt = 0; attempt < 6; attempt++) {
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            dataUrl = canvas.toDataURL('image/jpeg', quality);
            if (dataUrl.length <= maxChars) break;
            maxDim = Math.round(maxDim * 0.78);
            quality = Math.max(0.35, quality - 0.1);
          }

          resolve(dataUrl);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function exportToCsv(filename, headers, rows) {
    const esc = (v) => {
      const s = v === null || v === undefined ? '' : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [headers.map(esc).join(',')];
    for (const r of rows) {
      lines.push(r.map(esc).join(','));
    }
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function showToast(message, type = 'info', duration = 3000) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, duration);
  }

  return {
    escapeHtml,
    normalizeCoord,
    parseCoordPair,
    hasCoords,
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
  };
})();
