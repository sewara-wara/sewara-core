// Read-only and shared listing endpoints. Posting, updating, and deleting live in
// itemController and propertyController, one per category.

const db = require('../config/dbConfig.js');
const statusCode = require('../config/statusCode.js');
const { errorResponse } = require('../helpers/errorHelper.js');
const asyncHandler = require('../helpers/asyncHandler.js');
const { CATEGORIES, pricesOf } = require('../helpers/listingHelper.js');
const { estimate, parseRange, bookedQuantity } = require('../helpers/bookingHelper.js');
const {
    SELECT_LISTING,
    toId,
    toViews,
    findListingRow,
    getListingView,
    setStatus
} = require('../helpers/listingService.js');

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

// Public list of active listings. Query: category, city_id, district_id, q, page, limit
exports.getListings = asyncHandler(async (req, res, next) => {
    const { category, city_id: cityId, district_id: districtId } = req.query;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(req.query.limit, 10) || DEFAULT_LIMIT));

    const where = ["l.status = 'active'", 'l.deleted_at IS NULL', 'u.status = 1'];
    const params = [];

    if (category !== undefined && category !== '') {
        if (!CATEGORIES.includes(category)) {
            return next(errorResponse('Kategori tidak valid', statusCode.bad_request));
        }
        where.push('l.category = ?');
        params.push(category);
    }
    if (cityId !== undefined && cityId !== '') {
        if (!/^\d{4}$/.test(String(cityId))) {
            return next(errorResponse('Kode kota tidak valid', statusCode.bad_request));
        }
        where.push('l.city_id = ?');
        params.push(String(cityId));
    }
    if (districtId !== undefined && districtId !== '') {
        if (!/^\d{7}$/.test(String(districtId))) {
            return next(errorResponse('Kode kecamatan tidak valid', statusCode.bad_request));
        }
        where.push('l.district_id = ?');
        params.push(String(districtId));
    }
    if (q) {
        if (q.length > 100) {
            return next(errorResponse('Kata kunci maksimal 100 karakter', statusCode.bad_request));
        }
        const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
        where.push('(l.title LIKE ? OR l.district LIKE ? OR l.city LIKE ? OR l.province LIKE ?)');
        params.push(like, like, like, like);
    }

    // One extra row tells whether another page exists
    const [rows] = await db.query(
        `${SELECT_LISTING}
         WHERE ${where.join(' AND ')}
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit + 1, (page - 1) * limit]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Mengambil barang berhasil.',
        data: await toViews(rows.slice(0, limit)),
        meta: { page, limit, has_more: rows.length > limit }
    });
});

exports.getMyListings = asyncHandler(async (req, res) => {
    const [rows] = await db.query(
        `${SELECT_LISTING}
         WHERE l.user_id = ? AND l.deleted_at IS NULL
         ORDER BY l.created_at DESC, l.id DESC`,
        [req.id_user]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Mengambil barang berhasil.',
        data: await toViews(rows)
    });
});

exports.getListing = asyncHandler(async (req, res, next) => {
    const id = toId(req.params.id);
    const view = id ? await getListingView(id, req.id_user) : null;

    if (!view) {
        return next(errorResponse('Barang tidak ditemukan', statusCode.not_found));
    }

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Mengambil detail barang berhasil.',
        data: view
    });
});

exports.updateListingStatus = asyncHandler(async (req, res) => {
    const data = await setStatus(req, req.body?.status);

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Status barang berhasil diubah.',
        data
    });
});

// Public. Tells whether the requested quantity is free in the period, and gives an estimate.
exports.getAvailability = asyncHandler(async (req, res, next) => {
    const id = toId(req.params.id);
    const row = id ? await findListingRow(id) : undefined;
    if (!row || row.status !== 'active') {
        return next(errorResponse('Barang tidak ditemukan', statusCode.not_found));
    }

    const quantity = req.query.quantity === undefined ? 1 : Number(req.query.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > row.stock) {
        return next(errorResponse(`Jumlah harus antara 1 dan ${row.stock}`, statusCode.bad_request));
    }

    const range = parseRange(req.query.start_at, req.query.end_at);
    if (range.error) {
        return next(errorResponse(range.error, statusCode.bad_request));
    }

    const booked = await bookedQuantity(db, row.id, range.startSql, range.endSql);
    const estimated = estimate({ startMs: range.startMs, endMs: range.endMs, quantity, prices: pricesOf(row) });

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Ketersediaan berhasil dicek.',
        data: {
            available: row.stock - booked >= quantity,
            stock: row.stock,
            booked,
            quantity,
            estimate: estimated
                ? {
                    unit: estimated.unit,
                    count: estimated.count,
                    price: estimated.price,
                    total: estimated.total,
                    note: 'Perkiraan. Harga final disepakati langsung dengan owner.'
                }
                : null
        }
    });
});
