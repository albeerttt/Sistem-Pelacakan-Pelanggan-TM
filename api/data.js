const { isConfigured, getAllData, applyCors, sendJson } = require('./_lib/sheets');

module.exports = async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') {
    return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
  }

  if (!isConfigured()) {
    return sendJson(res, 503, {
      ok: false,
      configured: false,
      error: 'STEIN_API_URL belum dikonfigurasi.'
    });
  }

  try {
    const data = await getAllData();
    return sendJson(res, 200, { ok: true, ...data });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: err.message || String(err) });
  }
};
