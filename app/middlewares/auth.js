const jwt = require("jsonwebtoken");
const db = require('../config/dbConfig.js');
const authConfig = require("../config/authConfig.js");
const statusCode = require('../config/statusCode.js');
const { errorResponse } = require('../helpers/errorHelper.js');

// Verifikasi JWT dan pastikan akunnya masih aktif. Akun yang sudah dihapus
// (status = 0) ditolak walaupun token-nya belum kedaluwarsa.
exports.verifyToken = (req, res, next) => {
    const token = req.headers["x-access-token"];

    if (!token) {
        return next(errorResponse('No token provided!', statusCode.token_unprovide));
    }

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
