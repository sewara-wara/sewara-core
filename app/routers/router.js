const express = require('express');
const router = express.Router();
const auth = require("../middlewares/auth.js");
const { authLimiter, getLimiter, exploreLimiter, otpVerifyLimiter, otpResendLimiter } = require('../middlewares/rateLimiter');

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
router.post('/user/upgrade-owner', auth.verifyToken, user.upgradeToOwner);
router.delete('/user/delete', auth.verifyToken, user.deleteUser);

const uploadController = require('../controllers/uploadController.js');
router.post('/upload/signature', auth.verifyToken, uploadController.getUploadSignature);

// Barang (item). Posting, update, dan hapus per kategori.
const item = require('../controllers/itemController.js');
router.post('/item', auth.verifyToken, item.createItem);
router.post('/item/:id/update', auth.verifyToken, item.updateItem);
router.delete('/item/:id', auth.verifyToken, item.deleteItem);

// Properti (property). Posting, update, dan hapus per kategori.
const property = require('../controllers/propertyController.js');
router.post('/property', auth.verifyToken, property.createProperty);
router.post('/property/:id/update', auth.verifyToken, property.updateProperty);
router.delete('/property/:id', auth.verifyToken, property.deleteProperty);

// Listing untuk semua kategori. `/listing/mine` harus di atas `/listing/:id`.
const listing = require('../controllers/listingController.js');
router.get('/listing', exploreLimiter, listing.getListings);
router.get('/listing/mine', auth.verifyToken, listing.getMyListings);
router.get('/listing/:id/availability', exploreLimiter, listing.getAvailability);
router.get('/listing/:id', exploreLimiter, auth.optionalToken, listing.getListing);
router.post('/listing/:id/status', auth.verifyToken, listing.updateListingStatus);

// Favorit (saved_listings)
const saved = require('../controllers/savedController.js');
router.get('/saved', auth.verifyToken, saved.getSaved);
router.post('/listing/:id/save', auth.verifyToken, saved.saveListing);
router.delete('/listing/:id/save', auth.verifyToken, saved.unsaveListing);

// Booking (permintaan sewa)
const booking = require('../controllers/bookingController.js');
router.post('/booking', auth.verifyToken, booking.createBooking);
router.get('/booking/mine', auth.verifyToken, booking.getMyBookings);
router.get('/booking/incoming', auth.verifyToken, booking.getIncomingBookings);
router.post('/booking/:id/confirm', auth.verifyToken, booking.confirmBooking);
router.post('/booking/:id/cancel', auth.verifyToken, booking.cancelBooking);
router.post('/booking/:id/complete', auth.verifyToken, booking.completeBooking);

module.exports = router;
