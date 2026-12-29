const statusCode = require('../config/statusCode.js');
const { errorResponse } = require('../helpers/errorHelper.js');
const asyncHandler = require('../helpers/asyncHandler.js');
const {
    createProfileUploadParams,
    createListingUploadParams
} = require('../helpers/cloudinaryHelper.js');

// Items and properties both upload photos as "listing"
const UPLOAD_TYPES = {
    profile: createProfileUploadParams,
    listing: createListingUploadParams
};

exports.getUploadSignature = asyncHandler(async (req, res, next) => {
    const createParams = UPLOAD_TYPES[req.body.type];

    if (!createParams) {
        return next(errorResponse('Tipe upload tidak valid', statusCode.bad_request));
    }

    res.status(statusCode.success).json({
        code: statusCode.success,
        message: 'Signature upload berhasil dibuat.',
        data: createParams(req.id_user)
    });
});
