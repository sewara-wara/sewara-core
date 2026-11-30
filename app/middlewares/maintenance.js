const statusCode = require('../config/statusCode.js');

// Set env MAINTENANCE_MODE=true (lalu redeploy) untuk menutup API sementara.
// Pesan bisa diganti lewat MAINTENANCE_MESSAGE.
module.exports = (req, res, next) => {
    if (process.env.MAINTENANCE_MODE !== 'true') {
        return next();
    }

    res.status(statusCode.service_not_available).json({
        code: statusCode.service_not_available,
        message: process.env.MAINTENANCE_MESSAGE ||
            'Server sedang dalam perbaikan. Silakan coba beberapa saat lagi.',
        maintenance: true
    });
};
