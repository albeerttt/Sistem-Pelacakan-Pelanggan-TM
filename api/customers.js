const {
  isConfigured,
  addCustomer,
  updateCustomer,
  deleteCustomer,
  applyCors,
  sendJson,
  parseBody
} = require('./_lib/sheets');

module.exports = async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (!isConfigured()) {
    return sendJson(res, 503, {
      ok: false,
      configured: false,
      error: 'STEIN_API_URL belum dikonfigurasi.'
    });
  }

  try {
    const body = parseBody(req);

    if (req.method === 'POST') {
      const result = await addCustomer(body.data || body);
      return sendJson(res, 200, result);
    }

    if (req.method === 'PUT' || req.method === 'PATCH') {
      const result = await updateCustomer(body.originalIdPel, body.data || body);
      return sendJson(res, 200, result);
    }

    if (req.method === 'DELETE') {
      const idPel = (req.query && req.query.idPel) || body.idPel;
      const result = await deleteCustomer(idPel);
      return sendJson(res, 200, result);
    }

    return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    return sendJson(res, 400, { ok: false, error: err.message || String(err) });
  }
};
