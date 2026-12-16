const { isConfigured, checkConnection, applyCors, sendJson } = require('./_lib/sheets');

module.exports = async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') {
    return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
  }

  if (!isConfigured()) {
    return sendJson(res, 200, {
      ok: false,
      configured: false,
      message: 'STEIN_API_URL belum diatur.'
    });
  }

  try {
    const status = await checkConnection();
    return sendJson(res, 200, status);
  } catch (err) {
    return sendJson(res, 500, {
      ok: false,
      configured: true,
      error: err.message || String(err)
    });
  }
};
