const db = require('../config/dbConfig.js');
const statusCode = require('../config/statusCode.js');
const { errorResponse } = require('../helpers/errorHelper.js');
const asyncHandler = require('../helpers/asyncHandler.js');
const { validateTenant, sanitizeTenant, TENANT_STATUSES } = require('../helpers/tenantHelper.js');

// DATE columns are formatted in SQL so they come back as plain "YYYY-MM-DD"
// strings, independent of the server time zone.
const TENANT_SELECT = `
    SELECT t.id, t.user_id, t.property_id, t.name, t.phone,
           DATE_FORMAT(t.start_date, '%Y-%m-%d') AS start_date,
           t.duration_months,
           DATE_FORMAT(t.end_date, '%Y-%m-%d') AS end_date,
           t.status, t.ended_at, t.created_at, t.updated_at,
           p.title AS property_title, p.type AS property_type, p.city AS property_city,
           p.district AS property_district, p.photos AS property_photos, p.status AS property_status
    FROM tenants t
    JOIN properties p ON p.id = t.property_id`;

const findTenant = async (conn, id) => {
    const [rows] = await conn.query(`${TENANT_SELECT} WHERE t.id = ? AND t.deleted_at IS NULL`, [id]);
    return rows[0];
};

// Runs fn(conn) inside a transaction and always releases the connection.
const withTransaction = async (fn) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const result = await fn(conn);
        await conn.commit();
        return result;
    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        conn.release();
    }
};

// Loads a tenant recorded by the logged-in owner, or forwards 404 / 403.
const findOwned = async (req, next) => {
    const id = Number(req.params.id);
    const tenant = Number.isInteger(id) ? await findTenant(db, id) : undefined;

    if (!tenant) {
        next(errorResponse('Penyewa tidak ditemukan', statusCode.not_found));
        return undefined;
    }
    if (tenant.user_id !== req.id_user) {
        next(errorResponse('Anda tidak memiliki akses ke penyewa ini', statusCode.forbidden));
        return undefined;
    }
    return tenant;
};

exports.getTenants = asyncHandler(async (req, res, next) => {
    const status = req.query.status || 'active';
    if (status !== 'all' && !TENANT_STATUSES.includes(status)) {
        return next(errorResponse('Status harus active, ended, atau all', statusCode.bad_request));
    }

    const [rows] = await db.query(
        `${TENANT_SELECT}
         WHERE t.user_id = ? AND t.deleted_at IS NULL ${status === 'all' ? '' : 'AND t.status = ?'}
         ORDER BY t.status = 'ended', t.end_date ASC, t.id DESC`,
        status === 'all' ? [req.id_user] : [req.id_user, status]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Mengambil data penyewa berhasil.',
        data: rows.map(sanitizeTenant)
    });
});

exports.createTenant = asyncHandler(async (req, res, next) => {
    const propertyId = Number(req.body?.property_id);
    if (!Number.isInteger(propertyId)) {
        return next(errorResponse('Properti wajib dipilih', statusCode.bad_request));
    }

    const { error, values } = validateTenant(req.body);
    if (error) {
        return next(errorResponse(error, statusCode.bad_request));
    }

    const result = await withTransaction(async (conn) => {
        // FOR UPDATE: two requests can't both rent out the same property
        const [properties] = await conn.query(
            'SELECT id, user_id, status FROM properties WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
            [propertyId]
        );
        const property = properties[0];

        if (!property) {
            return { error: errorResponse('Properti tidak ditemukan', statusCode.not_found) };
        }
        if (property.user_id !== req.id_user) {
            return { error: errorResponse('Anda tidak memiliki akses ke properti ini', statusCode.forbidden) };
        }

        const [active] = await conn.query(
            "SELECT id FROM tenants WHERE property_id = ? AND status = 'active' AND deleted_at IS NULL LIMIT 1",
            [propertyId]
        );
        if (active.length > 0) {
            return { error: errorResponse('Properti ini masih punya penyewa aktif', statusCode.conflict) };
        }

        const [insert] = await conn.query(
            `INSERT INTO tenants (user_id, property_id, name, phone, start_date, duration_months, end_date)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [req.id_user, propertyId, values.name, values.phone, values.start_date, values.duration_months, values.end_date]
        );
        await conn.query(
            "UPDATE properties SET status = 'rented', updated_at = NOW() WHERE id = ?",
            [propertyId]
        );

        return { tenant: await findTenant(conn, insert.insertId) };
    });

    if (result.error) {
        return next(result.error);
    }

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Penyewa berhasil ditambahkan.',
        data: sanitizeTenant(result.tenant)
    });
});

exports.updateTenant = asyncHandler(async (req, res, next) => {
    const tenant = await findOwned(req, next);
    if (!tenant) return;

    const { error, values } = validateTenant(req.body);
    if (error) {
        return next(errorResponse(error, statusCode.bad_request));
    }

    await db.query(
        `UPDATE tenants SET name = ?, phone = ?, start_date = ?, duration_months = ?, end_date = ?, updated_at = NOW()
         WHERE id = ?`,
        [values.name, values.phone, values.start_date, values.duration_months, values.end_date, tenant.id]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Data penyewa berhasil diperbarui.',
        data: sanitizeTenant(await findTenant(db, tenant.id))
    });
});

// Marks the lease as ended and makes the property available again.
exports.endTenant = asyncHandler(async (req, res, next) => {
    const tenant = await findOwned(req, next);
    if (!tenant) return;

    if (tenant.status === 'ended') {
        return next(errorResponse('Sewa penyewa ini sudah berakhir', statusCode.conflict));
    }

    const updated = await withTransaction(async (conn) => {
        await conn.query(
            "UPDATE tenants SET status = 'ended', ended_at = NOW(), updated_at = NOW() WHERE id = ?",
            [tenant.id]
        );
        await conn.query(
            "UPDATE properties SET status = 'available', updated_at = NOW() WHERE id = ?",
            [tenant.property_id]
        );
        return findTenant(conn, tenant.id);
    });

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Sewa diakhiri. Properti kembali tersedia.',
        data: sanitizeTenant(updated)
    });
});

// Soft delete: the row stays in the database but is hidden everywhere.
// Deleting an active tenant also ends the lease and frees the property.
exports.deleteTenant = asyncHandler(async (req, res, next) => {
    const tenant = await findOwned(req, next);
    if (!tenant) return;

    await withTransaction(async (conn) => {
        await conn.query(
            `UPDATE tenants
             SET deleted_at = NOW(), status = 'ended', ended_at = COALESCE(ended_at, NOW()), updated_at = NOW()
             WHERE id = ?`,
            [tenant.id]
        );
        if (tenant.status === 'active') {
            await conn.query(
                "UPDATE properties SET status = 'available', updated_at = NOW() WHERE id = ?",
                [tenant.property_id]
            );
        }
    });

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Data penyewa berhasil dihapus.'
    });
});
