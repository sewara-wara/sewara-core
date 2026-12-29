const db = require('../config/dbConfig.js');
const statusCode = require('../config/statusCode.js');
const { errorResponse } = require('../helpers/errorHelper.js');
const asyncHandler = require('../helpers/asyncHandler.js');
const { withTransaction } = require('../helpers/dbHelper.js');
const {
    CATEGORIES,
    CATEGORY_DETAILS,
    LISTING_STATUSES,
    TERMS_VERSION,
    validateListing,
    sanitizeListing,
    sanitizeDetails,
    pricesOf
} = require('../helpers/listingHelper.js');
const { estimate, parseRange, bookedQuantity } = require('../helpers/bookingHelper.js');

const LISTING_COLUMNS = [
    'title', 'description', 'photos', 'price_hour', 'price_day', 'price_week', 'price_month',
    'stock', 'province', 'province_id', 'city', 'city_id', 'district', 'district_id', 'address'
];

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const SELECT_LISTING = `SELECT l.*, u.name AS owner_name
    FROM listings l
    JOIN users u ON u.id = l.user_id`;

const toId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

const isKnownCategory = (category) => CATEGORIES.includes(category);

// Loads detail rows for many listings at once, keyed by listing id.
// Categories without a detail table are skipped.
const loadDetails = async (category, ids) => {
    const config = CATEGORY_DETAILS[category];
    if (!config || ids.length === 0) return new Map();

    const [rows] = await db.query(
        `SELECT * FROM ${config.table} WHERE listing_id IN (?)`,
        [ids]
    );
    return new Map(rows.map((row) => [row.listing_id, sanitizeDetails(category, row)]));
};

// Turns listing rows (with owner_name) into API objects, with details attached
const toViews = async (rows) => {
    const idsByCategory = new Map();
    for (const row of rows) {
        if (!idsByCategory.has(row.category)) idsByCategory.set(row.category, []);
        idsByCategory.get(row.category).push(row.id);
    }

    const detailMaps = new Map();
    for (const [category, ids] of idsByCategory) {
        detailMaps.set(category, await loadDetails(category, ids));
    }

    return rows.map((row) => sanitizeListing(row, detailMaps.get(row.category)?.get(row.id)));
};

const findListingRow = async (id) => {
    const [rows] = await db.query(
        `${SELECT_LISTING} WHERE l.id = ? AND l.deleted_at IS NULL AND u.status = 1`,
        [id]
    );
    return rows[0];
};

// Owner always sees the listing. Everyone else sees it only when it is active.
const getListingView = async (id, viewerId) => {
    const row = await findListingRow(id);
    if (!row) return null;
    if (row.status !== 'active' && row.user_id !== viewerId) return null;

    const [view] = await toViews([row]);
    return view;
};

// Loads a listing and checks the logged-in user owns it.
// Forwards a 404 or 403 error and returns null when not allowed.
const findOwnedRow = async (req, next) => {
    const id = toId(req.params.id);
    const row = id ? await findListingRow(id) : undefined;

    if (!row) {
        next(errorResponse('Barang tidak ditemukan', statusCode.not_found));
        return null;
    }
    if (row.user_id !== req.id_user) {
        next(errorResponse('Anda tidak memiliki akses ke barang ini', statusCode.forbidden));
        return null;
    }
    return row;
};

exports.createListing = asyncHandler(async (req, res, next) => {
    const b = req.body || {};

    const [users] = await db.query(
        `SELECT role, phone, bank_name, bank_account_no, bank_account_name
         FROM users WHERE id = ? AND status = 1`,
        [req.id_user]
    );
    const user = users[0];

    if (!user) {
        return next(errorResponse('User tidak ditemukan', statusCode.not_found));
    }
    if (user.role !== 'owner') {
        return next(errorResponse('Ubah akun ke mode pemilik untuk memposting barang', statusCode.forbidden));
    }
    // Renters contact owners through WhatsApp, and payments go to the owner's account
    if (!user.phone) {
        return next(errorResponse('Lengkapi nomor WhatsApp di profil sebelum memposting', statusCode.bad_request));
    }
    if (!user.bank_name || !user.bank_account_no || !user.bank_account_name) {
        return next(errorResponse('Lengkapi data rekening di profil sebelum memposting', statusCode.bad_request));
    }
    if (b.terms_accepted !== true || b.terms_version !== TERMS_VERSION) {
        return next(errorResponse('Anda harus menyetujui ketentuan pemasangan barang', statusCode.bad_request));
    }
    if (!isKnownCategory(b.category)) {
        return next(errorResponse('Kategori tidak valid', statusCode.bad_request));
    }

    const config = CATEGORY_DETAILS[b.category];
    const common = validateListing(b, req.id_user);
    if (common.error) {
        return next(errorResponse(common.error, statusCode.bad_request));
    }
    const detail = config.validate(b.details);
    if (detail.error) {
        return next(errorResponse(detail.error, statusCode.bad_request));
    }

    const id = await withTransaction(async (conn) => {
        const [result] = await conn.query(
            `INSERT INTO listings (user_id, category, ${LISTING_COLUMNS.join(', ')}, terms_version, terms_accepted_at)
             VALUES (?, ?, ${LISTING_COLUMNS.map(() => '?').join(', ')}, ?, NOW())`,
            [req.id_user, b.category, ...LISTING_COLUMNS.map((column) => common.values[column]), TERMS_VERSION]
        );

        await conn.query(
            `INSERT INTO ${config.table} (listing_id, ${config.columns.join(', ')})
             VALUES (?, ${config.columns.map(() => '?').join(', ')})`,
            [result.insertId, ...config.columns.map((column) => detail.values[column])]
        );
        return result.insertId;
    });

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Barang berhasil diterbitkan.',
        data: await getListingView(id, req.id_user)
    });
});

// Public list of active listings. Query: category, city_id, district_id, q, page, limit
exports.getListings = asyncHandler(async (req, res, next) => {
    const { category, city_id: cityId, district_id: districtId } = req.query;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(req.query.limit, 10) || DEFAULT_LIMIT));

    const where = ["l.status = 'active'", 'l.deleted_at IS NULL', 'u.status = 1'];
    const params = [];

    if (category !== undefined && category !== '') {
        if (!isKnownCategory(category)) {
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

exports.updateListing = asyncHandler(async (req, res, next) => {
    const row = await findOwnedRow(req, next);
    if (!row) return;

    const b = req.body || {};
    if (b.category !== undefined && b.category !== row.category) {
        return next(errorResponse('Kategori barang tidak bisa diubah', statusCode.bad_request));
    }

    const config = CATEGORY_DETAILS[row.category];
    const common = validateListing(b, req.id_user);
    if (common.error) {
        return next(errorResponse(common.error, statusCode.bad_request));
    }
    const detail = config ? config.validate(b.details) : { values: {} };
    if (detail.error) {
        return next(errorResponse(detail.error, statusCode.bad_request));
    }

    await withTransaction(async (conn) => {
        await conn.query(
            `UPDATE listings SET ${LISTING_COLUMNS.map((column) => `${column} = ?`).join(', ')}, updated_at = NOW()
             WHERE id = ?`,
            [...LISTING_COLUMNS.map((column) => common.values[column]), row.id]
        );

        if (config) {
            await conn.query(
                `UPDATE ${config.table} SET ${config.columns.map((column) => `${column} = ?`).join(', ')}
                 WHERE listing_id = ?`,
                [...config.columns.map((column) => detail.values[column]), row.id]
            );
        }
    });

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Barang berhasil diperbarui.',
        data: await getListingView(row.id, req.id_user)
    });
});

exports.updateListingStatus = asyncHandler(async (req, res, next) => {
    const row = await findOwnedRow(req, next);
    if (!row) return;

    if (!LISTING_STATUSES.includes(req.body?.status)) {
        return next(errorResponse('Status harus active atau inactive', statusCode.bad_request));
    }

    await db.query('UPDATE listings SET status = ?, updated_at = NOW() WHERE id = ?', [req.body.status, row.id]);

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Status barang berhasil diubah.',
        data: await getListingView(row.id, req.id_user)
    });
});

// Soft delete. Pending requests are cancelled. Confirmed bookings are kept,
// because the renter already agreed to them.
exports.deleteListing = asyncHandler(async (req, res, next) => {
    const row = await findOwnedRow(req, next);
    if (!row) return;

    await withTransaction(async (conn) => {
        await conn.query('UPDATE listings SET deleted_at = NOW() WHERE id = ?', [row.id]);
        await conn.query(
            "UPDATE bookings SET status = 'cancelled', updated_at = NOW() WHERE listing_id = ? AND status = 'pending'",
            [row.id]
        );
    });

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Barang berhasil dihapus.'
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
