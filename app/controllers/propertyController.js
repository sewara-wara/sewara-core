const db = require('../config/dbConfig.js');
const statusCode = require('../config/statusCode.js');
const { errorResponse } = require('../helpers/errorHelper.js');
const asyncHandler = require('../helpers/asyncHandler.js');
const {
    validateProperty,
    sanitizeProperty,
    PROPERTY_STATUSES
} = require('../helpers/propertyHelper.js');

const COLUMNS = [
    'type', 'title', 'building_area', 'floors', 'bedrooms', 'bathrooms', 'vehicle_access',
    'address', 'province', 'province_id', 'city', 'city_id', 'district', 'district_id', 'latitude', 'longitude', 'photos', 'price_per_year',
    'min_rent_months', 'electricity_va', 'water_source', 'furnishing', 'description'
];

const findWithOwner = async (id) => {
    const [rows] = await db.query(
        `SELECT p.*, u.name AS owner_name, u.phone AS owner_phone
         FROM properties p
         JOIN users u ON u.id = p.user_id
         WHERE p.id = ? AND p.deleted_at IS NULL AND u.status = 1`,
        [id]
    );
    return rows[0];
};

// Loads a listing and checks that the logged-in user owns it.
// Returns the row, or forwards a 404 / 403 error and returns undefined.
const findOwned = async (req, next) => {
    const id = Number(req.params.id);
    const property = Number.isInteger(id) ? await findWithOwner(id) : undefined;

    if (!property) {
        next(errorResponse('Properti tidak ditemukan', statusCode.not_found));
        return undefined;
    }
    if (property.user_id !== req.id_user) {
        next(errorResponse('Anda tidak memiliki akses ke properti ini', statusCode.forbidden));
        return undefined;
    }
    return property;
};

exports.createProperty = asyncHandler(async (req, res, next) => {
    const [users] = await db.query(
        'SELECT role, phone FROM users WHERE id = ? AND status = 1',
        [req.id_user]
    );
    const user = users[0];

    if (!user) {
        return next(errorResponse('User tidak ditemukan', statusCode.not_found));
    }
    if (user.role !== 'owner') {
        return next(errorResponse('Hanya pemilik kontrakan yang bisa memposting properti', statusCode.forbidden));
    }
    // Seekers contact owners through WhatsApp, so a listing without a number is useless
    if (!user.phone) {
        return next(errorResponse('Lengkapi nomor WhatsApp di profil sebelum memposting properti', statusCode.bad_request));
    }

    const { error, values } = validateProperty(req.body, req.id_user);
    if (error) {
        return next(errorResponse(error, statusCode.bad_request));
    }

    const [result] = await db.query(
        `INSERT INTO properties (user_id, ${COLUMNS.join(', ')})
         VALUES (?, ${COLUMNS.map(() => '?').join(', ')})`,
        [req.id_user, ...COLUMNS.map((column) => values[column])]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Properti berhasil diterbitkan.',
        data: sanitizeProperty(await findWithOwner(result.insertId))
    });
});

exports.getMyProperties = asyncHandler(async (req, res) => {
    const [rows] = await db.query(
        'SELECT * FROM properties WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC, id DESC',
        [req.id_user]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Mengambil properti berhasil.',
        data: rows.map(sanitizeProperty)
    });
});

exports.getPropertyDetail = asyncHandler(async (req, res, next) => {
    const id = Number(req.params.id);
    const property = Number.isInteger(id) ? await findWithOwner(id) : undefined;

    if (!property) {
        return next(errorResponse('Properti tidak ditemukan', statusCode.not_found));
    }

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Mengambil detail properti berhasil.',
        data: sanitizeProperty(property)
    });
});

exports.updateProperty = asyncHandler(async (req, res, next) => {
    const property = await findOwned(req, next);
    if (!property) return;

    const { error, values } = validateProperty(req.body, req.id_user);
    if (error) {
        return next(errorResponse(error, statusCode.bad_request));
    }

    await db.query(
        `UPDATE properties SET ${COLUMNS.map((column) => `${column} = ?`).join(', ')}, updated_at = NOW()
         WHERE id = ?`,
        [...COLUMNS.map((column) => values[column]), property.id]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Properti berhasil diperbarui.',
        data: sanitizeProperty(await findWithOwner(property.id))
    });
});

exports.updatePropertyStatus = asyncHandler(async (req, res, next) => {
    const property = await findOwned(req, next);
    if (!property) return;

    const { status } = req.body;
    if (!PROPERTY_STATUSES.includes(status)) {
        return next(errorResponse('Status harus available atau rented', statusCode.bad_request));
    }

    if (status === 'available') {
        const [active] = await db.query(
            "SELECT id FROM tenants WHERE property_id = ? AND status = 'active' AND deleted_at IS NULL LIMIT 1",
            [property.id]
        );
        if (active.length > 0) {
            return next(errorResponse('Akhiri sewa penyewa aktif dulu di menu Penyewa', statusCode.conflict));
        }
    }

    await db.query(
        'UPDATE properties SET status = ?, updated_at = NOW() WHERE id = ?',
        [status, property.id]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: status === 'rented'
            ? 'Properti ditandai sudah tersewa.'
            : 'Properti ditandai tersedia.',
        data: sanitizeProperty(await findWithOwner(property.id))
    });
});

exports.deleteProperty = asyncHandler(async (req, res, next) => {
    const property = await findOwned(req, next);
    if (!property) return;

    // Properti yang masih disewa tidak boleh hilang dari daftar pemiliknya
    const [active] = await db.query(
        "SELECT id FROM tenants WHERE property_id = ? AND status = 'active' AND deleted_at IS NULL LIMIT 1",
        [property.id]
    );
    if (active.length > 0) {
        return next(errorResponse('Properti ini masih punya penyewa aktif. Akhiri sewa dulu di menu Penyewa.', statusCode.conflict));
    }

    // Soft delete: data & riwayat penyewa tetap tersimpan
    await db.query(
        'UPDATE properties SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?',
        [property.id]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Properti berhasil dihapus.'
    });
});
