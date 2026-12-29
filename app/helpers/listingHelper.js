const { isOwnListingPhotoUrl } = require('./cloudinaryHelper.js');

exports.CATEGORIES = ['item'];
exports.PRICE_UNITS = ['hour', 'day', 'week', 'month'];
exports.LISTING_STATUSES = ['active', 'inactive'];
exports.TERMS_VERSION = 'listing-v1';
exports.MAX_PHOTOS = 8;
exports.MAX_PRICE = 1000000000; // 1 miliar per unit. Keeps estimates within safe integer range
exports.MAX_STOCK = 1000;

const PRICE_COLUMNS = {
    hour: 'price_hour',
    day: 'price_day',
    week: 'price_week',
    month: 'price_month'
};
const PRICE_LABELS = { hour: 'jam', day: 'hari', week: 'minggu', month: 'bulan' };

const ITEM_CONDITIONS = ['new', 'good', 'fair'];
const DEPOSIT_TYPES = ['none', 'money', 'id_card'];
const DELIVERY_OPTIONS = ['pickup', 'delivery', 'both'];

const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';

const toInt = (value) => {
    const number = Number(value);
    return Number.isInteger(number) ? number : NaN;
};

const optionalText = (value, max) => {
    if (isBlank(value)) return { value: null };
    const text = String(value).trim();
    return text.length > max ? { error: `Maksimal ${max} karakter` } : { value: text };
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

const numberOrNull = (value) => (value === null || value === undefined ? null : Number(value));

// Validates the common listing fields. Create and update send the full body.
// Returns { error } or { values } with DB column names.
exports.validateListing = (body, userId) => {
    const b = body || {};

    const title = typeof b.title === 'string' ? b.title.trim() : '';
    if (title.length < 5 || title.length > 150) {
        return { error: 'Judul wajib diisi, 5 sampai 150 karakter' };
    }

    const description = optionalText(b.description, 2000);
    if (description.error) return { error: `Deskripsi: ${description.error}` };

    const photos = Array.isArray(b.photos) ? b.photos : [];
    if (photos.length === 0 || photos.length > exports.MAX_PHOTOS) {
        return { error: `Foto wajib diisi, 1 sampai ${exports.MAX_PHOTOS} foto` };
    }
    if (!photos.every((url) => isOwnListingPhotoUrl(url, userId))) {
        return { error: 'URL foto tidak valid' };
    }

    const values = { title, description: description.value, photos: JSON.stringify(photos) };

    // Per unit price is optional, but at least one must be set
    const prices = {};
    for (const unit of exports.PRICE_UNITS) {
        const raw = b[PRICE_COLUMNS[unit]];
        if (isBlank(raw)) {
            prices[unit] = null;
            continue;
        }
        const number = toInt(raw);
        if (!(number > 0 && number <= exports.MAX_PRICE)) {
            return { error: `Harga per ${PRICE_LABELS[unit]} tidak valid` };
        }
        prices[unit] = number;
    }
    if (Object.values(prices).every((price) => price === null)) {
        return { error: 'Isi minimal satu harga: per jam, harian, mingguan, atau bulanan' };
    }
    for (const unit of exports.PRICE_UNITS) {
        values[PRICE_COLUMNS[unit]] = prices[unit];
    }

    const stock = isBlank(b.stock) ? 1 : toInt(b.stock);
    if (!(stock >= 1 && stock <= exports.MAX_STOCK)) {
        return { error: `Jumlah unit harus antara 1 dan ${exports.MAX_STOCK}` };
    }
    values.stock = stock;

    // Kode wilayah BPS: provinsi 2 digit, kab/kota 4 digit, kecamatan 7 digit
    const provinceId = String(b.province_id ?? '');
    const cityId = String(b.city_id ?? '');
    const districtId = String(b.district_id ?? '');
    if (!/^\d{2}$/.test(provinceId) || !/^\d{4}$/.test(cityId) || !/^\d{7}$/.test(districtId) ||
        !cityId.startsWith(provinceId) || !districtId.startsWith(cityId)) {
        return { error: 'Kode wilayah tidak valid' };
    }
    if (isBlank(b.address) || isBlank(b.province) || isBlank(b.city) || isBlank(b.district)) {
        return { error: 'Alamat, provinsi, kota, dan kecamatan wajib diisi' };
    }
    Object.assign(values, {
        address: String(b.address).trim(),
        province: String(b.province).trim(),
        province_id: provinceId,
        city: String(b.city).trim(),
        city_id: cityId,
        district: String(b.district).trim(),
        district_id: districtId
    });

    return { values };
};

// Details for category "item"
const validateItemDetails = (details) => {
    const d = details || {};

    const brand = optionalText(d.brand, 100);
    if (brand.error) return { error: `Merek: ${brand.error}` };
    const model = optionalText(d.model, 100);
    if (model.error) return { error: `Model: ${model.error}` };
    const notes = optionalText(d.notes, 1000);
    if (notes.error) return { error: `Catatan: ${notes.error}` };

    if (!ITEM_CONDITIONS.includes(d.item_condition)) {
        return { error: 'Kondisi barang harus new, good, atau fair' };
    }
    if (!DELIVERY_OPTIONS.includes(d.delivery)) {
        return { error: 'Pengambilan harus pickup, delivery, atau both' };
    }

    const depositType = isBlank(d.deposit_type) ? 'none' : d.deposit_type;
    if (!DEPOSIT_TYPES.includes(depositType)) {
        return { error: 'Jenis deposit harus none, money, atau id_card' };
    }

    let depositAmount = null;
    if (depositType === 'money') {
        const amount = toInt(d.deposit_amount);
        if (!(amount > 0 && amount <= exports.MAX_PRICE)) {
            return { error: 'Nominal deposit tidak valid' };
        }
        depositAmount = amount;
    }

    return {
        values: {
            brand: brand.value,
            model: model.value,
            item_condition: d.item_condition,
            deposit_type: depositType,
            deposit_amount: depositAmount,
            delivery: d.delivery,
            notes: notes.value
        }
    };
};

const sanitizeItemDetails = (row) => ({
    brand: row.brand,
    model: row.model,
    item_condition: row.item_condition,
    deposit_type: row.deposit_type,
    deposit_amount: numberOrNull(row.deposit_amount),
    delivery: row.delivery,
    notes: row.notes
});

// Registry of category-specific detail tables. Adding a category = adding an entry here.
exports.CATEGORY_DETAILS = {
    item: {
        table: 'item_details',
        columns: ['brand', 'model', 'item_condition', 'deposit_type', 'deposit_amount', 'delivery', 'notes'],
        validate: validateItemDetails,
        sanitize: sanitizeItemDetails
    }
};

exports.pricesOf = (row) => ({
    hour: numberOrNull(row.price_hour),
    day: numberOrNull(row.price_day),
    week: numberOrNull(row.price_week),
    month: numberOrNull(row.price_month)
});

// Shape returned by the API. Owner phone and bank details are never included here.
exports.sanitizeListing = (row, details) => {
    const listing = {
        id: row.id,
        user_id: row.user_id,
        category: row.category,
        title: row.title,
        description: row.description ?? null,
        photos: parsePhotos(row.photos),
        prices: exports.pricesOf(row),
        stock: row.stock,
        location: {
            province: row.province ?? null,
            province_id: row.province_id ?? null,
            city: row.city ?? null,
            city_id: row.city_id ?? null,
            district: row.district ?? null,
            district_id: row.district_id ?? null,
            address: row.address ?? null
        },
        status: row.status,
        details: details ?? null,
        created_at: row.created_at,
        updated_at: row.updated_at
    };

    if (row.owner_name !== undefined) {
        listing.owner = { id: row.user_id, name: row.owner_name };
    }

    return listing;
};

exports.sanitizeDetails = (category, row) => {
    const config = exports.CATEGORY_DETAILS[category];
    return config ? config.sanitize(row) : null;
};
