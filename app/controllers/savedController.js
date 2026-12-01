const db = require('../config/dbConfig.js');
const statusCode = require('../config/statusCode.js');
const { errorResponse } = require('../helpers/errorHelper.js');
const asyncHandler = require('../helpers/asyncHandler.js');
const { sanitizeProperty } = require('../helpers/propertyHelper.js');

// Properti yang disimpan user (tab "Tersimpan"), terakhir disimpan dulu.
// Listing yang sudah tersewa tetap muncul (statusnya terlihat di kartu);
// yang dihapus pemilik atau pemiliknya nonaktif tidak ditampilkan.
exports.getSaved = asyncHandler(async (req, res) => {
    const [rows] = await db.query(
        `SELECT p.*, 1 AS is_saved
         FROM saved_properties s
         JOIN properties p ON p.id = s.property_id
         JOIN users u ON u.id = p.user_id
         WHERE s.user_id = ? AND p.deleted_at IS NULL AND u.status = 1
         ORDER BY s.created_at DESC, p.id DESC`,
        [req.id_user]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Mengambil properti tersimpan berhasil.',
        data: rows.map(sanitizeProperty)
    });
});

const findProperty = async (req, next) => {
    const id = Number(req.params.id);
    const [rows] = Number.isInteger(id)
        ? await db.query('SELECT id FROM properties WHERE id = ? AND deleted_at IS NULL', [id])
        : [[]];
    if (rows.length === 0) {
        next(errorResponse('Properti tidak ditemukan', statusCode.not_found));
        return undefined;
    }
    return rows[0];
};

// Idempotent: menyimpan yang sudah tersimpan tetap 200.
exports.saveProperty = asyncHandler(async (req, res, next) => {
    const property = await findProperty(req, next);
    if (!property) return;

    await db.query(
        'INSERT IGNORE INTO saved_properties (user_id, property_id) VALUES (?, ?)',
        [req.id_user, property.id]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Properti disimpan.',
        data: { property_id: property.id, is_saved: true }
    });
});

// Idempotent: tetap 200 walau belum pernah disimpan / properti sudah dihapus.
exports.unsaveProperty = asyncHandler(async (req, res, next) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
        return next(errorResponse('Properti tidak ditemukan', statusCode.not_found));
    }

    await db.query(
        'DELETE FROM saved_properties WHERE user_id = ? AND property_id = ?',
        [req.id_user, id]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Properti dihapus dari tersimpan.',
        data: { property_id: id, is_saved: false }
    });
});
