const rateLimit = require('express-rate-limit');

// IP asli client. Di Netlify Functions, `req.ip` bisa kosong karena request
// lewat proxy; tanpa ini semua user bisa berbagi satu kuota rate limit.
const clientIp = (req) =>
    req.headers['x-nf-client-connection-ip'] ||
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.ip ||
    'unknown';

const limiter = ({ windowMs, max, message, keyGenerator = clientIp }) => rateLimit({
    windowMs,
    max,
    keyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    // Kunci dibuat sendiri dari header Netlify, jadi validasi IP bawaan dimatikan
    validate: false,
    message: { code: 429, message }
});

const getLimiter = limiter({
    windowMs: 1 * 60 * 1000, // 1 menit
    max: 20, // maksimal 20 request per IP per menit
    message: 'Terlalu banyak permintaan. Coba lagi nanti.'
});

const authLimiter = limiter({
    windowMs: 15 * 60 * 1000, // 15 menit
    max: 10,
    message: 'Terlalu banyak percobaan login. Coba lagi nanti.'
});

// Per IP + email: cegah tebak OTP 6 digit secara brute force
const otpVerifyLimiter = limiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Terlalu banyak percobaan kode OTP. Coba lagi dalam 15 menit.',
    keyGenerator: (req) => `${clientIp(req)}:${String(req.body?.email || '').toLowerCase()}`
});

// Cegah spam email OTP
const otpResendLimiter = limiter({
    windowMs: 15 * 60 * 1000,
    max: 3,
    message: 'Terlalu sering meminta kode OTP. Coba lagi dalam 15 menit.',
    keyGenerator: (req) => `${clientIp(req)}:${String(req.body?.email || '').toLowerCase()}`
});

module.exports = {
    getLimiter,
    authLimiter,
    otpVerifyLimiter,
    otpResendLimiter
};
