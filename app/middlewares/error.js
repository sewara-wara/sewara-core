const statusCode = require('../config/statusCode.js');

// Ubah error dari library (body-parser, MySQL) jadi status & pesan yang jelas.
const normalize = (err) => {
    if (err.type === 'entity.parse.failed') {
        return { code: statusCode.bad_request, message: 'Format data tidak valid. Kirim body dalam format JSON.' };
    }
    if (err.type === 'entity.too.large') {
        return { code: 413, message: 'Data yang dikirim terlalu besar.' };
    }
    if (err.code === 'ER_DUP_ENTRY') {
        return { code: statusCode.conflict, message: 'Data sudah terdaftar.' };
    }

    const code = err.statusCode || err.status || statusCode.internal_server_error;
    // Error yang sengaja dibuat (errorResponse) pesannya aman untuk client.
    // Error tak terduga (SQL, koneksi, bug) tidak dibocorkan di production.
    const expected = Boolean(err.statusCode || err.expose);
    const message = expected || process.env.NODE_ENV !== 'production'
        ? (err.message || 'Internal Server Error')
        : 'Terjadi kesalahan pada server. Silakan coba lagi.';

    return { code, message };
};

module.exports = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    const { code, message } = normalize(err);
    console.error(err.stack);

    const response = { code, message };

    // Only leak stack traces outside production to avoid exposing internals to clients
    if (process.env.NODE_ENV !== 'production') {
        response.stack = err.stack;
    }

    res.status(code).json(response);
};
