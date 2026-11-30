const { normalizePhone } = require('./userHelper.js');

exports.DURATION_MONTHS = [6, 12, 24, 36, 48, 60];
exports.TENANT_STATUSES = ['active', 'ended'];

const pad = (n) => String(n).padStart(2, '0');

// "2026-02-31" and other impossible dates are rejected.
const parseDate = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
};

// Adds whole months; a day that doesn't exist in the target month is clamped
// to its last day (31 Jan + 1 month = 28/29 Feb).
exports.addMonths = (dateString, months) => {
    const [y, m, d] = dateString.split('-').map(Number);
    const target = new Date(Date.UTC(y, m - 1 + months, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(Math.min(d, lastDay))}`;
};

// Validates name, phone, start_date and duration_months.
// Returns { error } or { values } with end_date already computed.
exports.validateTenant = (body) => {
    const b = body || {};

    const name = typeof b.name === 'string' ? b.name.trim() : '';
    if (name.length === 0 || name.length > 100) {
        return { error: 'Nama penyewa wajib diisi, maksimal 100 karakter' };
    }

    const phone = normalizePhone(b.phone);
    if (!phone) {
        return { error: 'Nomor WhatsApp penyewa tidak valid' };
    }

    if (!parseDate(b.start_date)) {
        return { error: 'Tanggal mulai sewa tidak valid, gunakan format YYYY-MM-DD' };
    }

    const durationMonths = Number(b.duration_months);
    if (!exports.DURATION_MONTHS.includes(durationMonths)) {
        return { error: 'Lama sewa harus 6, 12, 24, 36, 48, atau 60 bulan' };
    }

    return {
        values: {
            name,
            phone,
            start_date: b.start_date,
            duration_months: durationMonths,
            end_date: exports.addMonths(b.start_date, durationMonths)
        }
    };
};

const parsePhotos = (photos) => {
    if (Array.isArray(photos)) return photos;
    try {
        const parsed = JSON.parse(photos);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

// Row from TENANT_SELECT (tenant joined with its property).
exports.sanitizeTenant = (row) => ({
    id: row.id,
    property_id: row.property_id,
    name: row.name,
    phone: row.phone,
    start_date: row.start_date,
    duration_months: row.duration_months,
    end_date: row.end_date,
    status: row.status,
    ended_at: row.ended_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    property: {
        id: row.property_id,
        title: row.property_title,
        type: row.property_type,
        city: row.property_city,
        district: row.property_district,
        cover_photo: parsePhotos(row.property_photos)[0] ?? null,
        status: row.property_status
    }
});
