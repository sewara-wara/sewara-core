// Shared logic for listings in every category. Controllers stay thin and call these.
// Errors are thrown as errorResponse objects; asyncHandler forwards them to the error middleware.

const db = require('../config/dbConfig.js');
const statusCode = require('../config/statusCode.js');
const { errorResponse } = require('./errorHelper.js');
const { withTransaction } = require('./dbHelper.js');
const {
    CATEGORY_DETAILS,
    LISTING_STATUSES,
    TERMS_VERSION,
    validateListing,
    sanitizeListing,
    sanitizeDetails
} = require('./listingHelper.js');

// Columns shared by every category
const LISTING_COLUMNS = [
    'title', 'description', 'photos', 'price_hour', 'price_day', 'price_week', 'price_month', 'price_year',
    'stock', 'province', 'province_id', 'city', 'city_id', 'district', 'district_id', 'address'
];

const SELECT_LISTING = `SELECT l.*, u.name AS owner_name
    FROM listings l
    JOIN users u ON u.id = l.user_id`;

const toId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

// Detail rows for many listings at once, keyed by listing id
const loadDetails = async (category, ids) => {
    const config = CATEGORY_DETAILS[category];
    if (!config || ids.length === 0) return new Map();

    const [rows] = await db.query(`SELECT * FROM ${config.table} WHERE listing_id IN (?)`, [ids]);
    return new Map(rows.map((row) => [row.listing_id, sanitizeDetails(category, row)]));
};

// Listing rows (with owner_name) -> API objects, details attached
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

// Loads a listing of the given category that the logged-in user owns.
// Throws 404 when it does not exist or is in another category, 403 when not the owner.
const findOwnedRow = async (req, category) => {
    const id = toId(req.params.id);
    const row = id ? await findListingRow(id) : undefined;

    if (!row || row.category !== category) {
        throw errorResponse('Barang tidak ditemukan', statusCode.not_found);
    }
    if (row.user_id !== req.id_user) {
        throw errorResponse('Anda tidak memiliki akses ke barang ini', statusCode.forbidden);
    }
    return row;
};

// Checks that the logged-in user may post a listing. Returns the user row.
const checkCanPost = async (userId) => {
    const [users] = await db.query(
        `SELECT role, phone, bank_name, bank_account_no, bank_account_name
         FROM users WHERE id = ? AND status = 1`,
        [userId]
    );
    const user = users[0];

    if (!user) {
        throw errorResponse('User tidak ditemukan', statusCode.not_found);
    }
    if (user.role !== 'owner') {
        throw errorResponse('Ubah akun ke mode pemilik untuk memposting barang', statusCode.forbidden);
    }
    // Renters contact owners through WhatsApp, and payments go to the owner's account
    if (!user.phone) {
        throw errorResponse('Lengkapi nomor WhatsApp di profil sebelum memposting', statusCode.bad_request);
    }
    if (!user.bank_name || !user.bank_account_no || !user.bank_account_name) {
        throw errorResponse('Lengkapi data rekening di profil sebelum memposting', statusCode.bad_request);
    }
    return user;
};

const checkTerms = (body) => {
    if (body.terms_accepted !== true || body.terms_version !== TERMS_VERSION) {
        throw errorResponse('Anda harus menyetujui ketentuan pemasangan barang', statusCode.bad_request);
    }
};

// Validates everything for a category. Returns { common, detail } values or throws.
const validateForCategory = (category, body, userId) => {
    const config = CATEGORY_DETAILS[category];
    const common = validateListing(body, userId);
    if (common.error) throw errorResponse(common.error, statusCode.bad_request);

    const categoryError = config.checkCommon(common.values);
    if (categoryError) throw errorResponse(categoryError, statusCode.bad_request);

    const detail = config.validate(body.details);
    if (detail.error) throw errorResponse(detail.error, statusCode.bad_request);

    return { common: common.values, detail: detail.values };
};

exports.createListing = async (req, category, body) => {
    await checkCanPost(req.id_user);
    checkTerms(body);
    const { common, detail } = validateForCategory(category, body, req.id_user);
    const config = CATEGORY_DETAILS[category];

    const id = await withTransaction(async (conn) => {
        const [result] = await conn.query(
            `INSERT INTO listings (user_id, category, ${LISTING_COLUMNS.join(', ')}, terms_version, terms_accepted_at)
             VALUES (?, ?, ${LISTING_COLUMNS.map(() => '?').join(', ')}, ?, NOW())`,
            [req.id_user, category, ...LISTING_COLUMNS.map((column) => common[column]), TERMS_VERSION]
        );
        await conn.query(
            `INSERT INTO ${config.table} (listing_id, ${config.columns.join(', ')})
             VALUES (?, ${config.columns.map(() => '?').join(', ')})`,
            [result.insertId, ...config.columns.map((column) => detail[column])]
        );
        return result.insertId;
    });

    return getListingView(id, req.id_user);
};

exports.updateListing = async (req, category) => {
    const row = await findOwnedRow(req, category);
    const body = req.body || {};

    const { common, detail } = validateForCategory(category, body, req.id_user);
    const config = CATEGORY_DETAILS[category];

    await withTransaction(async (conn) => {
        await conn.query(
            `UPDATE listings SET ${LISTING_COLUMNS.map((column) => `${column} = ?`).join(', ')}, updated_at = NOW()
             WHERE id = ?`,
            [...LISTING_COLUMNS.map((column) => common[column]), row.id]
        );
        await conn.query(
            `UPDATE ${config.table} SET ${config.columns.map((column) => `${column} = ?`).join(', ')}
             WHERE listing_id = ?`,
            [...config.columns.map((column) => detail[column]), row.id]
        );
    });

    return getListingView(row.id, req.id_user);
};

// Soft delete. Pending requests are cancelled. Confirmed bookings stay, because the renter already agreed.
exports.deleteListing = async (req, category) => {
    const row = await findOwnedRow(req, category);

    await withTransaction(async (conn) => {
        await conn.query('UPDATE listings SET deleted_at = NOW() WHERE id = ?', [row.id]);
        await conn.query(
            "UPDATE bookings SET status = 'cancelled', updated_at = NOW() WHERE listing_id = ? AND status = 'pending'",
            [row.id]
        );
    });
};

// Status works for any category, so it looks up the listing by id only
exports.setStatus = async (req, status) => {
    const id = toId(req.params.id);
    const row = id ? await findListingRow(id) : undefined;
    if (!row) {
        throw errorResponse('Barang tidak ditemukan', statusCode.not_found);
    }
    if (row.user_id !== req.id_user) {
        throw errorResponse('Anda tidak memiliki akses ke barang ini', statusCode.forbidden);
    }
    if (!LISTING_STATUSES.includes(status)) {
        throw errorResponse('Status harus active atau inactive', statusCode.bad_request);
    }

    await db.query('UPDATE listings SET status = ?, updated_at = NOW() WHERE id = ?', [status, row.id]);
    return getListingView(row.id, req.id_user);
};

exports.SELECT_LISTING = SELECT_LISTING;
exports.toId = toId;
exports.toViews = toViews;
exports.findListingRow = findListingRow;
exports.getListingView = getListingView;
