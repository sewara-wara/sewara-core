const crypto = require('crypto');

const ALLOWED_FORMATS = 'jpg,jpeg,png,webp';

// Cloudinary signature: SHA-1 of the params sorted by name, followed by the API secret
const sign = (params, apiSecret) => {
    const payload = Object.keys(params)
        .sort()
        .map((key) => `${key}=${params[key]}`)
        .join('&');

    return crypto.createHash('sha1').update(payload + apiSecret).digest('hex');
};

const getCredentials = () => {
    const {
        CLOUDINARY_CLOUD_NAME: cloudName,
        CLOUDINARY_API_KEY: apiKey,
        CLOUDINARY_API_SECRET: apiSecret
    } = process.env;

    if (!cloudName || !apiKey || !apiSecret) {
        // statusCode diisi supaya pesan ini tetap terlihat di production
        const error = new Error('Konfigurasi Cloudinary belum lengkap');
        error.statusCode = 500;
        throw error;
    }

    return { cloudName, apiKey, apiSecret };
};

const profilePublicId = (userId) => `profiles/user_${userId}`;
const propertyFolder = (userId) => `properties/user_${userId}`;
const listingFolder = (userId) => `listings/user_${userId}`;

const buildUploadParams = (params) => {
    const { cloudName, apiKey, apiSecret } = getCredentials();

    return {
        upload_url: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        fields: {
            ...params,
            api_key: apiKey,
            signature: sign(params, apiSecret)
        }
    };
};

// Path of a delivery URL on our account without the version, e.g. "profiles/user_1.jpg".
// Returns null for other hosts or transformed URLs.
const deliveryPath = (url) => {
    if (typeof url !== 'string') {
        return null;
    }

    const { cloudName } = getCredentials();
    const prefix = `https://res.cloudinary.com/${cloudName}/image/upload/`;

    if (!url.startsWith(prefix)) {
        return null;
    }

    return url.slice(prefix.length).replace(/^v\d+\//, '');
};

// Everything the client needs to upload a profile photo directly to Cloudinary.
// The public_id is fixed per user, so a new photo overwrites the previous one.
exports.createProfileUploadParams = (userId) => buildUploadParams({
    allowed_formats: ALLOWED_FORMATS,
    invalidate: 'true',
    overwrite: 'true',
    public_id: profilePublicId(userId),
    timestamp: Math.floor(Date.now() / 1000),
    transformation: 'c_limit,w_800'
});

// One signature per listing photo. Each photo gets a random public_id inside the
// owner's folder, so photos never overwrite each other.
exports.createPropertyUploadParams = (userId) => buildUploadParams({
    allowed_formats: ALLOWED_FORMATS,
    public_id: `${propertyFolder(userId)}/${crypto.randomBytes(8).toString('hex')}`,
    timestamp: Math.floor(Date.now() / 1000),
    transformation: 'c_limit,w_1600'
});

// One signature per rental listing photo, in the owner's listings folder
exports.createListingUploadParams = (userId) => buildUploadParams({
    allowed_formats: ALLOWED_FORMATS,
    public_id: `${listingFolder(userId)}/${crypto.randomBytes(8).toString('hex')}`,
    timestamp: Math.floor(Date.now() / 1000),
    transformation: 'c_limit,w_1600'
});

// Accepts only an untransformed delivery URL of a rental listing photo in this user's folder
exports.isOwnListingPhotoUrl = (url, userId) => {
    const path = deliveryPath(url);
    return path !== null &&
        new RegExp(`^${listingFolder(userId)}/[a-f0-9]{16}\\.(jpg|jpeg|png|webp)$`).test(path);
};

// Accepts only an untransformed delivery URL of a listing photo in this user's folder
exports.isOwnPropertyPhotoUrl = (url, userId) => {
    const path = deliveryPath(url);
    return path !== null &&
        new RegExp(`^${propertyFolder(userId)}/[a-f0-9]{16}\\.(jpg|jpeg|png|webp)$`).test(path);
};

// Accepts only an untransformed delivery URL of this user's own photo on our account
exports.isOwnProfilePhotoUrl = (url, userId) => {
    const path = deliveryPath(url);
    return path !== null &&
        new RegExp(`^${profilePublicId(userId)}\\.(jpg|jpeg|png|webp)$`).test(path);
};
