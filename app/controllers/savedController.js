// Favorit: barang atau properti yang disimpan user. Stored in saved_listings.
const db = require('../config/dbConfig.js');
const statusCode = require('../config/statusCode.js');
const { errorResponse } = require('../helpers/errorHelper.js');
const asyncHandler = require('../helpers/asyncHandler.js');
const { toId, toViews, findListingRow } = require('../helpers/listingService.js');

// Listings the user saved, most recently saved first. Only active listings are shown.
exports.getSaved = asyncHandler(async (req, res) => {
    const [rows] = await db.query(
        `SELECT l.*, u.name AS owner_name, 1 AS is_saved
         FROM saved_listings s
         JOIN listings l ON l.id = s.listing_id
         JOIN users u ON u.id = l.user_id
         WHERE s.user_id = ? AND l.status = 'active' AND l.deleted_at IS NULL AND u.status = 1
         ORDER BY s.created_at DESC, s.listing_id DESC`,
        [req.id_user]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Mengambil daftar tersimpan berhasil.',
        data: await toViews(rows)
    });
});

exports.saveListing = asyncHandler(async (req, res, next) => {
    const id = toId(req.params.id);
    const row = id ? await findListingRow(id) : undefined;
    if (!row || row.status !== 'active') {
        return next(errorResponse('Barang tidak ditemukan', statusCode.not_found));
    }

    // Saving twice is harmless
    await db.query(
        'INSERT IGNORE INTO saved_listings (user_id, listing_id) VALUES (?, ?)',
        [req.id_user, id]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Barang berhasil disimpan.'
    });
});

exports.unsaveListing = asyncHandler(async (req, res, next) => {
    const id = toId(req.params.id);
    if (!id) {
        return next(errorResponse('Barang tidak ditemukan', statusCode.not_found));
    }

    await db.query(
        'DELETE FROM saved_listings WHERE user_id = ? AND listing_id = ?',
        [req.id_user, id]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Barang dihapus dari daftar tersimpan.'
    });
});
