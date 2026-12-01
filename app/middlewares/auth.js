const jwt = require("jsonwebtoken");
const db = require('../config/dbConfig.js');
const authConfig = require("../config/authConfig.js");
const statusCode = require('../config/statusCode.js');
const { errorResponse } = require('../helpers/errorHelper.js');

// Checks the JWT and that the account is still active, then sets req.id_user.
// Deleted accounts (status = 0) are rejected even if the token has not expired.
const checkToken = (token, req, next) => {
    jwt.verify(token, authConfig.secret, async (err, decoded) => {
        if (err) {
            return next(errorResponse('Unauthorized!', statusCode.unauthorized));
        }

        try {
            const [users] = await db.query('SELECT id FROM users WHERE id = ? AND status = 1', [decoded.id]);
            if (users.length === 0) {
                return next(errorResponse('Unauthorized!', statusCode.unauthorized));
            }
            req.id_user = decoded.id;
            next();
        } catch (error) {
            next(error);
        }
    });
};

// Login wajib.
exports.verifyToken = (req, res, next) => {
    const token = req.headers["x-access-token"];

    if (!token) {
        return next(errorResponse('No token provided!', statusCode.token_unprovide));
    }
    checkToken(token, req, next);
};

// Login opsional (halaman yang bisa dibuka tamu, mis. jelajah properti).
// Tanpa token: lanjut sebagai tamu (req.id_user kosong). Token yang dikirim
// tapi tidak valid tetap ditolak 401, supaya aplikasi tahu sesinya habis.
exports.optionalToken = (req, res, next) => {
    const token = req.headers["x-access-token"];

    if (!token) return next();
    checkToken(token, req, next);
};
