const crypto = require('crypto');

exports.BOOKING_TERMS_VERSION = 'booking-v1';
exports.PENDING_TTL_HOURS = 24;
exports.MAX_PENDING_PER_USER = 3;
exports.MIN_DURATION_HOURS = 1;
// Longest period a single booking can cover. Properties are rented for years.
exports.MAX_DURATION_HOURS = 3 * 365 * 24;

const HOUR_MS = 60 * 60 * 1000;

// Hours in each price unit. A month is 30 days, a week is 7 days, a year is 365 days.
const UNIT_HOURS = { hour: 1, day: 24, week: 168, month: 720, year: 8760 };
// Order used to break ties: the smaller unit wins
const UNIT_ORDER = ['hour', 'day', 'week', 'month', 'year'];

// Estimate for the renter. Each unit is rounded up, and the cheapest option wins.
// Returns null when no price is set. Multiplication uses BigInt, so large values stay exact.
exports.estimate = ({ startMs, endMs, quantity, prices }) => {
    const durationMs = endMs - startMs;
    let best = null;

    for (const unit of UNIT_ORDER) {
        const price = prices[unit];
        if (!price) continue;

        const count = Math.ceil(durationMs / (UNIT_HOURS[unit] * HOUR_MS));
        const total = BigInt(price) * BigInt(count) * BigInt(quantity);

        if (!best || total < best.totalBig) {
            best = { unit, count, price, totalBig: total };
        }
    }
    if (!best) return null;

    return {
        unit: best.unit,
        count: best.count,
        price: best.price,
        total: Number(best.totalBig)
    };
};

// Date -> "YYYY-MM-DD HH:MM:SS" in UTC, the format stored in DATETIME columns
exports.toSqlUtc = (date) => date.toISOString().slice(0, 19).replace('T', ' ');

// Parses and checks a requested rental period. Returns { error } or the range.
exports.parseRange = (startInput, endInput) => {
    if (typeof startInput !== 'string' || typeof endInput !== 'string') {
        return { error: 'Tanggal mulai dan selesai wajib diisi' };
    }

    const start = new Date(startInput);
    const end = new Date(endInput);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        return { error: 'Format tanggal tidak valid' };
    }
    // Small allowance for clock differences between client and server
    if (start.getTime() < Date.now() - 5 * 60 * 1000) {
        return { error: 'Tanggal mulai sudah lewat' };
    }

    const durationHours = (end.getTime() - start.getTime()) / HOUR_MS;
    if (durationHours < exports.MIN_DURATION_HOURS) {
        return { error: 'Durasi sewa minimal 1 jam' };
    }
    if (durationHours > exports.MAX_DURATION_HOURS) {
        return { error: 'Durasi sewa maksimal 3 tahun' };
    }

    return {
        startMs: start.getTime(),
        endMs: end.getTime(),
        startSql: exports.toSqlUtc(start),
        endSql: exports.toSqlUtc(end)
    };
};

// Units already held in [start, end). Pending requests count only while they are
// still within the TTL. Works with the pool or a transaction connection.
exports.bookedQuantity = async (queryable, listingId, startSql, endSql) => {
    const [rows] = await queryable.query(
        `SELECT COALESCE(SUM(quantity), 0) AS booked
         FROM bookings
         WHERE listing_id = ?
           AND (status = 'confirmed'
                OR (status = 'pending' AND created_at > NOW() - INTERVAL ${exports.PENDING_TTL_HOURS} HOUR))
           AND start_at < ?
           AND end_at > ?`,
        [listingId, endSql, startSql]
    );
    return Number(rows[0].booked);
};

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0, O, 1, I

// e.g. "SWR-7F3K2A9Q"
exports.generateBookingCode = () => {
    let code = 'SWR-';
    for (let i = 0; i < 8; i++) {
        code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
    }
    return code;
};

const WIB_FORMAT = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
});

exports.formatWib = (date) => `${WIB_FORMAT.format(date)} WIB`;

// wa.me link with a prefilled message. Phone is stored as 62xxxxxxxxxx.
exports.buildWaUrl = ({ phone, title, quantity, startMs, endMs, code }) => {
    const text = `Halo, saya tertarik menyewa "${title}" untuk ${quantity} unit, ` +
        `${exports.formatWib(new Date(startMs))} sampai ${exports.formatWib(new Date(endMs))}. ` +
        `Kode booking: ${code}. Mohon konfirmasinya ya.`;
    return `https://wa.me/${String(phone).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
};
