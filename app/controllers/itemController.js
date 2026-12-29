// Barang (alat, kamera, scaffolding, dan sejenisnya). Stored in listings + item_details.
const statusCode = require('../config/statusCode.js');
const asyncHandler = require('../helpers/asyncHandler.js');
const { createListing, updateListing, deleteListing } = require('../helpers/listingService.js');

const CATEGORY = 'item';

exports.createItem = asyncHandler(async (req, res) => {
    const data = await createListing(req, CATEGORY, req.body || {});

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Barang berhasil diterbitkan.',
        data
    });
});

exports.updateItem = asyncHandler(async (req, res) => {
    const data = await updateListing(req, CATEGORY);

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Barang berhasil diperbarui.',
        data
    });
});

exports.deleteItem = asyncHandler(async (req, res) => {
    await deleteListing(req, CATEGORY);

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Barang berhasil dihapus.'
    });
});
