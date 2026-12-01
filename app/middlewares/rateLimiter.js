const rateLimit = require('express-rate-limit');

// IP asli client. Di Netlify Functions, `req.ip` bisa kosong karena request
// lewat proxy; tanpa ini semua user bisa berbagi satu kuota rate limit.
const clientIp = (req) =>
    req.headers['x-nf-client-connection-ip'] ||
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.ip ||
    'unknown';

// "45 detik", "12 menit", "1 jam 5 menit"
const formatWait = (seconds) => {
    if (seconds < 60) return `${seconds} detik`;
    const minutes = Math.ceil(seconds / 60);
    if (minutes < 60) return `${minutes} menit`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest === 0 ? `${hours} jam` : `${hours} jam ${rest} menit`;
};

// Saat kuota habis: beri tahu user kapan bisa mencoba lagi, dihitung dari
// waktu reset kuota miliknya (bukan selalu panjang window penuh).
const limiter = ({ windowMs, max, message, keyGenerator = clientIp }) => rateLimit({
    windowMs,
    max,
    keyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    // Kunci dibuat sendiri dari header Netlify, jadi validasi IP bawaan dimatikan
    validate: false,
    handler: (req, res) => {
        const resetTime = req.rateLimit?.resetTime;
        const seconds = resetTime instanceof Date
            ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
            : Math.ceil(windowMs / 1000);

        res.set('Retry-After', String(seconds));
        res.status(429).json({
            code: 429,
            message: `${message} Coba lagi dalam ${formatWait(seconds)}.`,
            retry_after: seconds
        });
    }
});

const getLimiter = limiter({
    windowMs: 1 * 60 * 1000, // 1 menit
    max: 20, // maksimal 20 request per IP per menit
    message: 'Terlalu banyak permintaan.'
});

// Jelajah properti bisa diakses tamu; lebih longgar karena ada infinite scroll
const exploreLimiter = limiter({
    windowMs: 1 * 60 * 1000,
    max: 60,
    message: 'Terlalu banyak permintaan.'
});

const authLimiter = limiter({
    windowMs: 15 * 60 * 1000, // 15 menit
    max: 10,
    message: 'Terlalu banyak percobaan login.'
});

// Per IP + email: cegah tebak OTP 6 digit secara brute force
const otpVerifyLimiter = limiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Terlalu banyak percobaan kode OTP.',
    keyGenerator: (req) => `${clientIp(req)}:${String(req.body?.email || '').toLowerCase()}`
});

// Cegah spam email OTP
const otpResendLimiter = limiter({
    windowMs: 15 * 60 * 1000,
    max: 3,
    message: 'Terlalu sering meminta kode OTP.',
    keyGenerator: (req) => `${clientIp(req)}:${String(req.body?.email || '').toLowerCase()}`
});

module.exports = {
    formatWait,
    getLimiter,
    exploreLimiter,
    authLimiter,
    otpVerifyLimiter,
    otpResendLimiter
};
