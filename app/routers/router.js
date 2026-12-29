const express = require('express');
const router = express.Router();
const auth = require("../middlewares/auth.js");
const { authLimiter, getLimiter, exploreLimiter, otpVerifyLimiter, otpResendLimiter } = require('../middlewares/rateLimiter');
// const upload = require("../middleware/upload.js");

// const version = require('../controllers/versionController.js');
// router.post('/api/version', version.getVersion);

const authController = require('../controllers/authController.js');
router.post('/login', authLimiter, authController.login);
router.post('/register', authController.register);
router.post('/verify-email', otpVerifyLimiter, authController.verifyEmail);

const otpController = require('../controllers/otpController.js');
router.post('/resend-otp', otpResendLimiter, otpController.resendOtp);

const user = require('../controllers/userController.js');
router.get('/user', getLimiter, auth.verifyToken, user.getUser);
router.get('/user/detail', auth.verifyToken, user.getUserDetail);
router.post('/user/update', auth.verifyToken, user.updateUser);
router.post('/user/update-password', auth.verifyToken, user.updatePassword);
router.post('/user/update-photo', auth.verifyToken, user.updatePhoto);
router.post('/user/update-role', auth.verifyToken, user.updateRole);
router.delete('/user/delete', auth.verifyToken, user.deleteUser);

// const post = require('../controllers/postController.js');
// router.post('/api/post', auth.verifyToken, post.createPost);
// router.get('/api/post', getLimiter, post.getAllPosts);
// router.get('/api/my-post', getLimiter, auth.verifyToken, post.getUserPosts);
// router.put('/api/post/:postId', auth.verifyToken, post.updatePost);
// router.delete('/api/post/:postId', auth.verifyToken, post.deletePost);

// const comment = require('../controllers/commentController.js');
// router.post('/api/post/:postId/comment', auth.verifyToken, comment.createComment);
// router.get('/api/post/:postId/comment', getLimiter, comment.getCommentsByPost);
// router.get('/api/my-comment', getLimiter, comment.getUserComments);
// router.put('/api/comment/:commentId', auth.verifyToken, comment.updateComment);
// router.delete('/api/comment/:commentId', auth.verifyToken, comment.deleteComment);

const property = require('../controllers/propertyController.js');
// `/property/mine` and `/property/cities` must stay above `/property/:id`
router.get('/property/mine', auth.verifyToken, property.getMyProperties);
// Jelajah & detail bisa dibuka tanpa login (token opsional)
router.get('/property', exploreLimiter, auth.optionalToken, property.getProperties);
router.get('/property/cities', exploreLimiter, property.getCities);
router.post('/property', auth.verifyToken, property.createProperty);
router.get('/property/:id', exploreLimiter, auth.optionalToken, property.getPropertyDetail);
router.post('/property/:id/update', auth.verifyToken, property.updateProperty);
router.post('/property/:id/status', auth.verifyToken, property.updatePropertyStatus);
router.delete('/property/:id', auth.verifyToken, property.deleteProperty);

const saved = require('../controllers/savedController.js');
router.get('/saved', auth.verifyToken, saved.getSaved);
router.post('/property/:id/save', auth.verifyToken, saved.saveProperty);
router.delete('/property/:id/save', auth.verifyToken, saved.unsaveProperty);

const tenant = require('../controllers/tenantController.js');
router.get('/tenant', auth.verifyToken, tenant.getTenants);
router.post('/tenant', auth.verifyToken, tenant.createTenant);
router.post('/tenant/:id/update', auth.verifyToken, tenant.updateTenant);
router.post('/tenant/:id/end', auth.verifyToken, tenant.endTenant);
router.delete('/tenant/:id', auth.verifyToken, tenant.deleteTenant);

const uploadController = require('../controllers/uploadController.js');
router.post('/upload/signature', auth.verifyToken, uploadController.getUploadSignature);

// Barang (listing). `/listing/mine` must stay above `/listing/:id`
const listing = require('../controllers/listingController.js');
router.get('/listing', exploreLimiter, listing.getListings);
router.get('/listing/mine', auth.verifyToken, listing.getMyListings);
router.post('/listing', auth.verifyToken, listing.createListing);
router.get('/listing/:id/availability', exploreLimiter, listing.getAvailability);
router.get('/listing/:id', exploreLimiter, auth.optionalToken, listing.getListing);
router.post('/listing/:id/update', auth.verifyToken, listing.updateListing);
router.post('/listing/:id/status', auth.verifyToken, listing.updateListingStatus);
router.delete('/listing/:id', auth.verifyToken, listing.deleteListing);

// Booking (permintaan sewa)
const booking = require('../controllers/bookingController.js');
router.post('/booking', auth.verifyToken, booking.createBooking);
router.get('/booking/mine', auth.verifyToken, booking.getMyBookings);
router.get('/booking/incoming', auth.verifyToken, booking.getIncomingBookings);
router.post('/booking/:id/confirm', auth.verifyToken, booking.confirmBooking);
router.post('/booking/:id/cancel', auth.verifyToken, booking.cancelBooking);
router.post('/booking/:id/complete', auth.verifyToken, booking.completeBooking);

module.exports = router;