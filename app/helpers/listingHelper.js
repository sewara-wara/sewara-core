const { isOwnListingPhotoUrl } = require('./cloudinaryHelper.js');

exports.CATEGORIES = ['item', 'property'];
exports.PRICE_UNITS = ['hour', 'day', 'week', 'month', 'year'];
exports.LISTING_STATUSES = ['active', 'inactive'];
exports.TERMS_VERSION = 'listing-v1';
exports.MAX_PHOTOS = 8;
exports.MAX_PRICE = 1000000000; // 1 miliar per unit
exports.MAX_STOCK = 1000;

const PRICE_COLUMNS = {
    hour: 'price_hour',
    day: 'price_day',
    week: 'price_week',
    month: 'price_month',
    year: 'price_year'
};
const PRICE_LABELS = { hour: 'jam', day: 'hari', week: 'minggu', month: 'bulan', year: 'tahun' };

const ITEM_CONDITIONS = ['new', 'good', 'fair'];
const DEPOSIT_TYPES = ['none', 'money', 'id_card'];
const DELIVERY_OPTIONS = ['pickup', 'delivery', 'both'];
const PROPERTY_TYPES = ['house', 'shophouse'];
const VEHICLE_ACCESS = ['motorcycle', 'car'];
const WATER_SOURCES = ['pdam', 'well'];
const FURNISHINGS = ['unfurnished', 'semi', 'furnished'];
const MIN_RENT_MONTHS = [6, 12, 24];

const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';

const toInt = (value) => {
    const number = Number(value);
    return Number.isInteger(number) ? number : NaN;
};

const intInRange = (value, min, max) => {
    const number = toInt(value);
    return number >= min && number <= max ? number : null;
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

// Common fields for every category. Returns { error } or { values } with DB column names.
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

    // Each unit price is optional, but at least one must be set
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
        return { error: 'Isi minimal satu harga: per jam, harian, mingguan, bulanan, atau tahunan' };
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

    // Titik peta (opsional di level umum; barang mewajibkannya lewat checkCommon)
    const hasLat = !isBlank(b.latitude);
    const hasLng = !isBlank(b.longitude);
    if (hasLat !== hasLng) {
        return { error: 'Latitude dan longitude harus diisi bersama' };
    }
    if (hasLat) {
        const latitude = Number(b.latitude);
        const longitude = Number(b.longitude);
        if (!(latitude >= -90 && latitude <= 90) || !(longitude >= -180 && longitude <= 180)) {
            return { error: 'Titik lokasi tidak valid' };
        }
        values.latitude = latitude;
        values.longitude = longitude;
    } else {
        values.latitude = null;
        values.longitude = null;
    }

    return { values };
};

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

const validatePropertyDetails = (details) => {
    const d = details || {};

    if (!PROPERTY_TYPES.includes(d.type)) {
        return { error: 'Tipe properti harus house atau shophouse' };
    }
    const buildingArea = intInRange(d.building_area, 1, 65535);
    if (buildingArea === null) return { error: 'Luas bangunan tidak valid' };

    const floors = isBlank(d.floors) ? 1 : intInRange(d.floors, 1, 20);
    if (floors === null) return { error: 'Jumlah lantai tidak valid' };

    const bedrooms = isBlank(d.bedrooms) ? 0 : intInRange(d.bedrooms, 0, 50);
    const bathrooms = isBlank(d.bathrooms) ? 0 : intInRange(d.bathrooms, 0, 50);
    if (bedrooms === null || bathrooms === null) return { error: 'Jumlah kamar tidak valid' };

    if (!VEHICLE_ACCESS.includes(d.vehicle_access)) {
        return { error: 'Akses kendaraan harus motorcycle atau car' };
    }

    const latitude = Number(d.latitude);
    const longitude = Number(d.longitude);
    if (isBlank(d.latitude) || isBlank(d.longitude) ||
        !(latitude >= -90 && latitude <= 90) || !(longitude >= -180 && longitude <= 180)) {
        return { error: 'Titik lokasi wajib dipilih' };
    }

    const minRentMonths = isBlank(d.min_rent_months) ? 6 : toInt(d.min_rent_months);
    if (!MIN_RENT_MONTHS.includes(minRentMonths)) {
        return { error: 'Minimal sewa harus 6, 12, atau 24 bulan' };
    }

    const electricityVa = isBlank(d.electricity_va) ? null : intInRange(d.electricity_va, 1, 16777215);
    if (electricityVa === null && !isBlank(d.electricity_va)) {
        return { error: 'Daya listrik tidak valid' };
    }

    const waterSource = isBlank(d.water_source) ? null : d.water_source;
    if (waterSource !== null && !WATER_SOURCES.includes(waterSource)) {
        return { error: 'Sumber air harus pdam atau well' };
    }

    const furnishing = isBlank(d.furnishing) ? null : d.furnishing;
    if (furnishing !== null && !FURNISHINGS.includes(furnishing)) {
        return { error: 'Perabot harus unfurnished, semi, atau furnished' };
    }

    return {
        values: {
            type: d.type,
            building_area: buildingArea,
            floors,
            bedrooms,
            bathrooms,
            vehicle_access: d.vehicle_access,
            latitude,
            longitude,
            min_rent_months: minRentMonths,
            electricity_va: electricityVa,
            water_source: waterSource,
            furnishing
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

const sanitizePropertyDetails = (row) => ({
    type: row.type,
    building_area: row.building_area,
    floors: row.floors,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    vehicle_access: row.vehicle_access,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    min_rent_months: row.min_rent_months,
    electricity_va: row.electricity_va,
    water_source: row.water_source,
    furnishing: row.furnishing
});

// Registry of categories. Each entry describes what is stored in its detail table
// and what extra rules apply. Adding a category means adding an entry here.
exports.CATEGORY_DETAILS = {
    item: {
        table: 'item_details',
        columns: ['brand', 'model', 'item_condition', 'deposit_type', 'deposit_amount', 'delivery', 'notes'],
        validate: validateItemDetails,
        sanitize: sanitizeItemDetails,
        // Extra rules applied to the common values: every item must be pinned on the map
        checkCommon: (values) => (values.latitude === null ? 'Titik lokasi wajib dipilih di peta' : null),
        // Read by booking: deposit and minimum rental length
        bookingRules: async (conn, listingId) => {
            const [rows] = await conn.query('SELECT deposit_type FROM item_details WHERE listing_id = ?', [listingId]);
            return { depositType: rows[0]?.deposit_type ?? 'none', minHours: 1 };
        }
    },
    property: {
        table: 'property_details',
        columns: ['type', 'building_area', 'floors', 'bedrooms', 'bathrooms', 'vehicle_access', 'latitude', 'longitude',
            'min_rent_months', 'electricity_va', 'water_source', 'furnishing'],
        validate: validatePropertyDetails,
        sanitize: sanitizePropertyDetails,
        // A property is one unit, and is rented yearly, so price_year is required
        checkCommon: (values) => {
            if (values.price_year === null) return 'Harga sewa per tahun wajib diisi';
            if (values.stock !== 1) return 'Properti hanya bisa disewa satu unit';
            return null;
        },
        bookingRules: async (conn, listingId) => {
            const [rows] = await conn.query('SELECT min_rent_months FROM property_details WHERE listing_id = ?', [listingId]);
            // Month = 30 days, so minimum hours = months x 30 x 24
            return { depositType: 'none', minHours: (rows[0]?.min_rent_months ?? 6) * 30 * 24 };
        }
    }
};

exports.pricesOf = (row) => ({
    hour: numberOrNull(row.price_hour),
    day: numberOrNull(row.price_day),
    week: numberOrNull(row.price_week),
    month: numberOrNull(row.price_month),
    year: numberOrNull(row.price_year)
});

// Shape returned by the API. Owner phone and bank details are never included.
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
            address: row.address ?? null,
            latitude: numberOrNull(row.latitude),
            longitude: numberOrNull(row.longitude)
        },
        status: row.status,
        details: details ?? null,
        created_at: row.created_at,
        updated_at: row.updated_at
    };

    if (row.owner_name !== undefined) {
        listing.owner = { id: row.user_id, name: row.owner_name };
    }
    if (row.is_saved !== undefined) {
        listing.is_saved = Boolean(Number(row.is_saved));
    }

    return listing;
};

exports.sanitizeDetails = (category, row) => {
    const config = exports.CATEGORY_DETAILS[category];
    return config ? config.sanitize(row) : null;
};
