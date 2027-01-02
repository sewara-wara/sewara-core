const db = require('../config/dbConfig.js');
const statusCode = require('../config/statusCode.js');
const { errorResponse } = require('../helpers/errorHelper.js');
const asyncHandler = require('../helpers/asyncHandler.js');
const { withTransaction } = require('../helpers/dbHelper.js');
const { notify } = require('../helpers/mailHelper.js');
const {
    BOOKING_TERMS_VERSION,
    PENDING_TTL_HOURS,
    MAX_PENDING_PER_USER,
    parseRange,
    bookedQuantity,
    estimate,
    generateBookingCode,
    buildWaUrl,
    formatWib
} = require('../helpers/bookingHelper.js');
const { pricesOf, CATEGORY_DETAILS } = require('../helpers/listingHelper.js');

const toId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

// Shared SELECT for booking views. Times are returned as UTC ISO strings.
const SELECT_BOOKING = `SELECT b.id, b.code, b.listing_id, b.user_id, b.quantity, b.status,
        b.estimate_unit, b.estimate_count, b.estimate_price, b.estimated_total, b.deposit_type,
        DATE_FORMAT(b.start_at, '%Y-%m-%dT%H:%i:%sZ') AS start_at,
        DATE_FORMAT(b.end_at, '%Y-%m-%dT%H:%i:%sZ') AS end_at,
        DATE_FORMAT(b.created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_at,
        l.title AS listing_title, l.user_id AS owner_id,
        ow.name AS owner_name, ow.bank_name, ow.bank_account_no, ow.bank_account_name,
        rn.name AS renter_name, rn.phone AS renter_phone
    FROM bookings b
    JOIN listings l ON l.id = b.listing_id
    JOIN users ow ON ow.id = l.user_id
    JOIN users rn ON rn.id = b.user_id`;

const OWNER_BANK_STATUSES = ['confirmed', 'completed'];

// Renter sees the owner's bank once the booking is confirmed, if the owner filled it in.
// Owner sees the renter's name and phone, to contact them.
const toView = (row, viewerId) => {
    const view = {
        id: row.id,
        code: row.code,
        status: row.status,
        listing: { id: row.listing_id, title: row.listing_title },
        quantity: row.quantity,
        start_at: row.start_at,
        end_at: row.end_at,
        estimate: {
            unit: row.estimate_unit,
            count: row.estimate_count,
            price: Number(row.estimate_price),
            total: Number(row.estimated_total),
            note: 'Perkiraan. Harga final disepakati langsung dengan owner.'
        },
        deposit_type: row.deposit_type,
        owner: { id: row.owner_id, name: row.owner_name },
        created_at: row.created_at
    };

    // Bank is optional for owners. If they have not filled it in, the renter gets the number via WhatsApp.
    if (viewerId === row.user_id && OWNER_BANK_STATUSES.includes(row.status) && row.bank_name && row.bank_account_no && row.bank_account_name) {
        view.owner_bank = {
            bank_name: row.bank_name,
            bank_account_no: row.bank_account_no,
            bank_account_name: row.bank_account_name
        };
    }
    if (viewerId === row.owner_id) {
        view.renter = { name: row.renter_name, phone: row.renter_phone };
    }
    return view;
};

const findBookingRow = async (id) => {
    const [rows] = await db.query(`${SELECT_BOOKING} WHERE b.id = ?`, [id]);
    return rows[0];
};

exports.createBooking = asyncHandler(async (req, res, next) => {
    const b = req.body || {};

    const listingId = toId(b.listing_id);
    if (!listingId) {
        return next(errorResponse('Barang tidak valid', statusCode.bad_request));
    }
    const quantity = b.quantity === undefined ? 1 : Number(b.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
        return next(errorResponse('Jumlah unit tidak valid', statusCode.bad_request));
    }
    if (b.terms_accepted !== true || b.terms_version !== BOOKING_TERMS_VERSION) {
        return next(errorResponse('Anda harus menyetujui ketentuan sewa', statusCode.bad_request));
    }

    const range = parseRange(b.start_at, b.end_at);
    if (range.error) {
        return next(errorResponse(range.error, statusCode.bad_request));
    }

    const created = await withTransaction(async (conn) => {
        // Locks the listing row, so two requests for the same item run one after another
        const [listingRows] = await conn.query(
            "SELECT * FROM listings WHERE id = ? AND deleted_at IS NULL AND status = 'active' FOR UPDATE",
            [listingId]
        );
        const listing = listingRows[0];
        if (!listing) {
            throw errorResponse('Barang tidak ditemukan atau tidak aktif', statusCode.not_found);
        }
        if (listing.user_id === req.id_user) {
            throw errorResponse('Anda tidak bisa menyewa barang milik sendiri', statusCode.forbidden);
        }
        if (quantity > listing.stock) {
            throw errorResponse(`Jumlah melebihi stok (${listing.stock} unit)`, statusCode.bad_request);
        }

        const [ownerRows] = await conn.query(
            'SELECT phone, email, name FROM users WHERE id = ? AND status = 1',
            [listing.user_id]
        );
        const owner = ownerRows[0];
        if (!owner || !owner.phone) {
            throw errorResponse('Owner belum bisa dihubungi saat ini', statusCode.conflict);
        }

        // Requests older than the TTL are no longer holding stock
        await conn.query(
            `UPDATE bookings SET status = 'cancelled', updated_at = NOW()
             WHERE listing_id = ? AND status = 'pending'
               AND created_at < NOW() - INTERVAL ${PENDING_TTL_HOURS} HOUR`,
            [listingId]
        );

        const [pendingRows] = await conn.query(
            `SELECT listing_id FROM bookings
             WHERE user_id = ? AND status = 'pending'
               AND created_at > NOW() - INTERVAL ${PENDING_TTL_HOURS} HOUR`,
            [req.id_user]
        );
        if (pendingRows.some((row) => row.listing_id === listingId)) {
            throw errorResponse('Anda sudah punya permintaan menunggu untuk barang ini', statusCode.conflict);
        }
        if (pendingRows.length >= MAX_PENDING_PER_USER) {
            throw errorResponse(
                `Anda sudah punya ${MAX_PENDING_PER_USER} permintaan menunggu konfirmasi. Tunggu hingga diproses.`,
                statusCode.conflict
            );
        }

        const booked = await bookedQuantity(conn, listingId, range.startSql, range.endSql);
        if (listing.stock - booked < quantity) {
            throw errorResponse('Stok tidak cukup di rentang waktu tersebut', statusCode.conflict);
        }

        // Category rules: deposit to snapshot, and minimum rental length (properties: 6, 12, or 24 months)
        const { depositType, minHours } = await CATEGORY_DETAILS[listing.category].bookingRules(conn, listingId);
        const durationHours = (range.endMs - range.startMs) / (60 * 60 * 1000);
        if (durationHours < minHours) {
            const message = listing.category === 'property'
                ? `Minimal sewa ${minHours / 720} bulan`
                : `Durasi sewa minimal ${minHours} jam`;
            throw errorResponse(message, statusCode.bad_request);
        }

        const estimated = estimate({ startMs: range.startMs, endMs: range.endMs, quantity, prices: pricesOf(listing) });
        if (!estimated) {
            throw errorResponse('Barang ini belum punya harga', statusCode.bad_request);
        }

        const code = generateBookingCode();
        const [result] = await conn.query(
            `INSERT INTO bookings (code, listing_id, user_id, quantity, start_at, end_at,
                estimate_unit, estimate_count, estimate_price, estimated_total,
                deposit_type, status, terms_version, terms_accepted_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NOW())`,
            [
                code, listingId, req.id_user, quantity, range.startSql, range.endSql,
                estimated.unit, estimated.count, estimated.price, estimated.total,
                depositType, BOOKING_TERMS_VERSION
            ]
        );

        return {
            id: result.insertId,
            code,
            phone: owner.phone,
            ownerEmail: owner.email,
            ownerName: owner.name,
            title: listing.title
        };
    });

    // Email the owner after commit. Failure here does not undo the booking.
    notify({
        to: created.ownerEmail,
        subject: `Permintaan sewa baru: ${created.title}`,
        text: `Halo ${created.ownerName},\n\n` +
            `Ada permintaan sewa untuk "${created.title}" dengan kode ${created.code}.\n` +
            `Mulai: ${formatWib(new Date(range.startMs))}\n` +
            `Selesai: ${formatWib(new Date(range.endMs))}\n\n` +
            'Konfirmasi di aplikasi Sewara dalam 24 jam, atau permintaan akan dibatalkan otomatis.'
    });

    const view = toView(await findBookingRow(created.id), req.id_user);
    const waUrl = buildWaUrl({
        phone: created.phone,
        title: created.title,
        quantity,
        startMs: range.startMs,
        endMs: range.endMs,
        code: created.code
    });

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Permintaan sewa berhasil dikirim. Lanjutkan chat dengan owner lewat WhatsApp.',
        data: { ...view, wa_url: waUrl }
    });
});

exports.getMyBookings = asyncHandler(async (req, res) => {
    const [rows] = await db.query(
        `${SELECT_BOOKING} WHERE b.user_id = ? ORDER BY b.created_at DESC, b.id DESC`,
        [req.id_user]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Mengambil riwayat sewa berhasil.',
        data: rows.map((row) => toView(row, req.id_user))
    });
});

exports.getIncomingBookings = asyncHandler(async (req, res) => {
    const [rows] = await db.query(
        `${SELECT_BOOKING} WHERE l.user_id = ? ORDER BY b.created_at DESC, b.id DESC`,
        [req.id_user]
    );

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Mengambil permintaan masuk berhasil.',
        data: rows.map((row) => toView(row, req.id_user))
    });
});

// Shared by confirm, cancel, and complete. Checks who may act and the current status.
// `who`: 'owner' (listing owner only), 'either' (renter or owner).
const changeStatus = ({ from, to, who, message, checkExpiry = false }) => asyncHandler(async (req, res, next) => {
    const id = toId(req.params.id);
    if (!id) {
        return next(errorResponse('Booking tidak ditemukan', statusCode.not_found));
    }

    // Returns { error } instead of throwing for expiry, so the cancellation is kept
    const outcome = await withTransaction(async (conn) => {
        const [rows] = await conn.query(
            `SELECT b.id, b.user_id, b.status, l.user_id AS owner_id,
                    (b.created_at < NOW() - INTERVAL ${PENDING_TTL_HOURS} HOUR) AS expired
             FROM bookings b
             JOIN listings l ON l.id = b.listing_id
             WHERE b.id = ? FOR UPDATE`,
            [id]
        );
        const booking = rows[0];
        if (!booking) {
            return { error: errorResponse('Booking tidak ditemukan', statusCode.not_found) };
        }

        const isOwner = booking.owner_id === req.id_user;
        const isRenter = booking.user_id === req.id_user;
        const allowed = who === 'owner' ? isOwner : (isOwner || isRenter);
        if (!allowed) {
            return { error: errorResponse('Anda tidak berhak mengubah booking ini', statusCode.forbidden) };
        }

        if (!from.includes(booking.status)) {
            return { error: errorResponse(message.badStatus, statusCode.conflict) };
        }

        if (checkExpiry && booking.status === 'pending' && Number(booking.expired) === 1) {
            await conn.query("UPDATE bookings SET status = 'cancelled', updated_at = NOW() WHERE id = ?", [id]);
            return { error: errorResponse('Permintaan sudah kedaluwarsa karena lewat 24 jam', statusCode.conflict) };
        }

        await conn.query('UPDATE bookings SET status = ?, updated_at = NOW() WHERE id = ?', [to, id]);
        return { ok: true };
    });

    if (outcome.error) {
        return next(outcome.error);
    }

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: message.success,
        data: toView(await findBookingRow(id), req.id_user)
    });
});

exports.confirmBooking = changeStatus({
    from: ['pending'],
    to: 'confirmed',
    who: 'owner',
    checkExpiry: true,
    message: {
        success: 'Booking berhasil dikonfirmasi.',
        badStatus: 'Hanya booking yang menunggu konfirmasi yang bisa dikonfirmasi'
    }
});

exports.cancelBooking = changeStatus({
    from: ['pending', 'confirmed'],
    to: 'cancelled',
    who: 'either',
    message: {
        success: 'Booking berhasil dibatalkan.',
        badStatus: 'Booking ini tidak bisa dibatalkan lagi'
    }
});

exports.completeBooking = changeStatus({
    from: ['confirmed'],
    to: 'completed',
    who: 'owner',
    message: {
        success: 'Booking ditandai selesai. Stok sudah dikembalikan.',
        badStatus: 'Hanya booking yang sudah dikonfirmasi yang bisa ditandai selesai'
    }
});
