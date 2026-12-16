const { isConfigured, fixAllCoordinates, applyCors, sendJson } = require('./_lib/sheets');

module.exports = async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') {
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
    const result = await fixAllCoordinates();
    return sendJson(res, 200, result);
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: err.message || String(err) });
  }
};
