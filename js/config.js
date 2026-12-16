window.APP_CONFIG = {
  APP_NAME: 'TM Tracker UP3 Magelang',
  SPREADSHEET_ID: '1-e4BCyZWsSUHAl10_KL7rq85YghYfF5ATT4G2NrmPXM',
  DEFAULT_STEIN_URL: 'https://api.steinhq.com/v1/storages/6b2243a692b1163e9771556e',
  UP3_OFFICE: {
    name: 'PLN UP3 Magelang',
    lat: -7.475817296747665,
    lng: 110.21902951059292
  },
  DEFAULT_MAP_CENTER: [-7.41, 110.21],
  DEFAULT_MAP_ZOOM: 11,
  STORAGE_KEYS: {
    API_BASE: 'tm_magelang_api_base',
    STEIN_URL: 'tm_magelang_stein_url',
    CUSTOMERS: 'tm_magelang_cache_customers_v1',
    VISITS: 'tm_magelang_cache_visits_v1',
    LAST_PETUGAS: 'tm_magelang_last_petugas'
  },
  TARIF_META: {
    I3: { label: 'I3 Industri', color: '#4f46e5', badgeClass: 'badge-indigo' },
    B3: { label: 'B3 Bisnis', color: '#059669', badgeClass: 'badge-emerald' },
    S2: { label: 'S2 Sosial', color: '#e11d48', badgeClass: 'badge-rose' },
    S3: { label: 'S3 Sosial', color: '#be123c', badgeClass: 'badge-rose' },
    P2: { label: 'P2 Pemerintah', color: '#d97706', badgeClass: 'badge-amber' },
    L: { label: 'L Khusus', color: '#0284c7', badgeClass: 'badge-blue' },
    DEFAULT: { label: 'TM', color: '#0284c7', badgeClass: 'badge-blue' }
  },
  // Data awal langsung dari spreadsheet "Database Tracking Pelanggan Menengah"
  // Digunakan sebagai fallback preview lokal sebelum backend Vercel aktif
  SEED_CUSTOMERS: [
    {
      idPel: '521512669328',
      nama: 'RST DR SOEDJONO',
      alamat: 'JL URIP SUMOHARJO NO 483 WATES MAGELANG UTARA KOTA MAGELANG JAWA TENGAH',
      noTelp: '082175980566',
      noHp: '082175980566',
      tarif: 'S2',
      dayaKva: 1730,
      kunjunganTerakhir: '',
      totalKunjungan: 0,
      latitude: -7.4688938,
      longitude: 110.2267806
    },
    {
      idPel: '521552277977',
      nama: 'PT NATURA ENERGI ABADI',
      alamat: 'DN DAKARAN GEBLOG KALORAN KAB. TEMANGGUNG JAWA TENGAH',
      noTelp: '-',
      noHp: '08129977927',
      tarif: 'I3',
      dayaKva: 1385,
      kunjunganTerakhir: '',
      totalKunjungan: 0,
      latitude: -7.2718665,
      longitude: 110.2364047
    },
    {
      idPel: '521541624954',
      nama: 'PT JAWA EXPRESS AI 2',
      alamat: 'DN PAKEM MAJAKSINGI RT.001 RW.06 BOROBUDUR KAB. MAGELANG JAWA TENGAH',
      noTelp: '-',
      noHp: '-',
      tarif: 'B3',
      dayaKva: 865,
      kunjunganTerakhir: '',
      totalKunjungan: 0,
      latitude: null,
      longitude: null
    },
    {
      idPel: '521552276576',
      nama: 'RSUD KAB. TEMANGGUNG',
      alamat: 'JL GAJAH MADA 1A TEMANGGUNG I TEMANGGUNG KAB. TEMANGGUNG JAWA TENGAH',
      noTelp: '085290446061',
      noHp: '085290446061',
      tarif: 'S2',
      dayaKva: 555,
      kunjunganTerakhir: '',
      totalKunjungan: 0,
      latitude: -7.3092701,
      longitude: 110.1766951
    },
    {
      idPel: '521561427793',
      nama: 'PT APINDO',
      alamat: 'JL CAMPUR DALAM 184 BRANGKASAN 2 CATURANOM CAMPURSALAM PARAKAN KAB. TEMANGGUNG JAWA TENGAH',
      noTelp: '08111464458',
      noHp: '08111464458',
      tarif: 'I3',
      dayaKva: 240,
      kunjunganTerakhir: '',
      totalKunjungan: 0,
      latitude: null,
      longitude: null
    }
  ]
};
