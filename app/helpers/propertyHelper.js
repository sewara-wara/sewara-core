const { isOwnPropertyPhotoUrl } = require('./cloudinaryHelper.js');

exports.PROPERTY_TYPES = ['house', 'shophouse'];
exports.VEHICLE_ACCESS = ['motorcycle', 'car'];
exports.MIN_RENT_MONTHS = [6, 12, 24];
exports.WATER_SOURCES = ['pdam', 'well'];
exports.FURNISHINGS = ['unfurnished', 'semi', 'furnished'];
exports.PROPERTY_STATUSES = ['available', 'rented'];
exports.MAX_PHOTOS = 8;

const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';

const toInt = (value) => {
    const number = Number(value);
    return Number.isInteger(number) ? number : NaN;
};

const intInRange = (value, min, max) => {
    const number = toInt(value);
    return number >= min && number <= max ? number : null;
};

// Validates the full listing body (create and update both send every field).
// Returns { error } with a user-facing message, or { values } ready for the DB.
exports.validateProperty = (body, userId) => {
    const b = body || {};

    if (!exports.PROPERTY_TYPES.includes(b.type)) {
        return { error: 'Tipe properti harus house atau shophouse' };
    }

    const title = typeof b.title === 'string' ? b.title.trim() : '';
    if (title.length < 5 || title.length > 150) {
        return { error: 'Judul wajib diisi, 5 sampai 150 karakter' };
    }

    const buildingArea = intInRange(b.building_area, 1, 65535);
    if (buildingArea === null) {
        return { error: 'Luas bangunan tidak valid' };
    }

    const floors = intInRange(b.floors, 1, 20);
    if (floors === null) {
        return { error: 'Jumlah lantai tidak valid' };
    }

    const bedrooms = isBlank(b.bedrooms) ? 0 : intInRange(b.bedrooms, 0, 50);
    const bathrooms = isBlank(b.bathrooms) ? 0 : intInRange(b.bathrooms, 0, 50);
    if (bedrooms === null || bathrooms === null) {
        return { error: 'Jumlah kamar tidak valid' };
    }

    if (!exports.VEHICLE_ACCESS.includes(b.vehicle_access)) {
        return { error: 'Akses kendaraan harus motorcycle atau car' };
    }

    if (isBlank(b.address) || isBlank(b.province) || isBlank(b.city) || isBlank(b.district)) {
        return { error: 'Alamat, provinsi, kota, dan kecamatan wajib diisi' };
    }

    // Kode wilayah BPS: provinsi 2 digit, kab/kota 4 digit, kecamatan 7 digit,
    // dan setiap kode harus berada di dalam kode induknya.
    const provinceId = String(b.province_id ?? '');
    const cityId = String(b.city_id ?? '');
    const districtId = String(b.district_id ?? '');
    if (!/^\d{2}$/.test(provinceId) || !/^\d{4}$/.test(cityId) || !/^\d{7}$/.test(districtId) ||
        !cityId.startsWith(provinceId) || !districtId.startsWith(cityId)) {
        return { error: 'Kode wilayah tidak valid' };
    }

    const latitude = Number(b.latitude);
    const longitude = Number(b.longitude);
    if (isBlank(b.latitude) || isBlank(b.longitude) ||
        !(latitude >= -90 && latitude <= 90) || !(longitude >= -180 && longitude <= 180)) {
        return { error: 'Titik lokasi wajib dipilih' };
    }

    const photos = Array.isArray(b.photos) ? b.photos : [];
    if (photos.length === 0 || photos.length > exports.MAX_PHOTOS) {
        return { error: `Foto wajib diisi, 1 sampai ${exports.MAX_PHOTOS} foto` };
    }
    if (!photos.every((url) => isOwnPropertyPhotoUrl(url, userId))) {
        return { error: 'URL foto tidak valid' };
    }

    const pricePerYear = toInt(b.price_per_year);
    if (!(pricePerYear > 0) || !Number.isSafeInteger(pricePerYear)) {
        return { error: 'Harga sewa per tahun tidak valid' };
    }

    const minRentMonths = toInt(b.min_rent_months);
    if (!exports.MIN_RENT_MONTHS.includes(minRentMonths)) {
        return { error: 'Minimal sewa harus 6, 12, atau 24 bulan' };
    }

    // Optional fields: blank = not specified
    const electricityVa = isBlank(b.electricity_va) ? null : intInRange(b.electricity_va, 1, 16777215);
    if (electricityVa === null && !isBlank(b.electricity_va)) {
        return { error: 'Daya listrik tidak valid' };
    }

    const waterSource = isBlank(b.water_source) ? null : b.water_source;
    if (waterSource !== null && !exports.WATER_SOURCES.includes(waterSource)) {
        return { error: 'Sumber air harus pdam atau well' };
    }

    const furnishing = isBlank(b.furnishing) ? null : b.furnishing;
    if (furnishing !== null && !exports.FURNISHINGS.includes(furnishing)) {
        return { error: 'Perabot harus unfurnished, semi, atau furnished' };
    }

    const description = isBlank(b.description) ? null : String(b.description).trim();

    return {
        values: {
            type: b.type,
            title,
            building_area: buildingArea,
            floors,
            bedrooms,
            bathrooms,
            vehicle_access: b.vehicle_access,
            address: String(b.address).trim(),
            province: String(b.province).trim(),
            province_id: provinceId,
            city: String(b.city).trim(),
            city_id: cityId,
            district: String(b.district).trim(),
            district_id: districtId,
            latitude,
            longitude,
            photos: JSON.stringify(photos),
            price_per_year: pricePerYear,
            min_rent_months: minRentMonths,
            electricity_va: electricityVa,
            water_source: waterSource,
            furnishing,
            description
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

// Shape returned by the API. `owner` is included when the row was joined with users.
exports.sanitizeProperty = (row) => {
    const property = {
        id: row.id,
        user_id: row.user_id,
        type: row.type,
        title: row.title,
        building_area: row.building_area,
        floors: row.floors,
        bedrooms: row.bedrooms,
        bathrooms: row.bathrooms,
        vehicle_access: row.vehicle_access,
        address: row.address,
        province: row.province,
        province_id: row.province_id,
        city: row.city,
        city_id: row.city_id,
        district: row.district,
        district_id: row.district_id,
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
        photos: parsePhotos(row.photos),
        price_per_year: Number(row.price_per_year),
        min_rent_months: row.min_rent_months,
        electricity_va: row.electricity_va,
        water_source: row.water_source,
        furnishing: row.furnishing,
        description: row.description,
        status: row.status,
        created_at: row.created_at,
        updated_at: row.updated_at
    };

    if (row.owner_name !== undefined) {
        property.owner = {
            id: row.user_id,
            name: row.owner_name,
            phone: row.owner_phone
        };
    }

    // Ada saat query di-join dengan saved_properties milik user yang login
    if (row.is_saved !== undefined) {
        property.is_saved = Boolean(Number(row.is_saved));
    }

    return property;
};
