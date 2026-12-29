// Properti (rumah dan ruko). Stored in listings + property_details.
// Rented by the year, with a minimum of 6, 12, or 24 months.
const statusCode = require('../config/statusCode.js');
const asyncHandler = require('../helpers/asyncHandler.js');
const { createListing, updateListing, deleteListing } = require('../helpers/listingService.js');

const CATEGORY = 'property';

exports.createProperty = asyncHandler(async (req, res) => {
    const data = await createListing(req, CATEGORY, req.body || {});

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Properti berhasil diterbitkan.',
        data
    });
});

exports.updateProperty = asyncHandler(async (req, res) => {
    const data = await updateListing(req, CATEGORY);

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Properti berhasil diperbarui.',
        data
    });
});

exports.deleteProperty = asyncHandler(async (req, res) => {
    await deleteListing(req, CATEGORY);

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Properti berhasil dihapus.'
    });
});
