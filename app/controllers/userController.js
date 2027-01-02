const db = require('../config/dbConfig.js');
const statusCode = require('../config/statusCode.js');
const bcrypt = require("bcryptjs");
const { errorResponse } = require('../helpers/errorHelper.js');
const { sanitizeUser, normalizePhone, isValidEmail, MIN_PASSWORD_LENGTH } = require('../helpers/userHelper');
const { isOwnProfilePhotoUrl } = require('../helpers/cloudinaryHelper.js');

exports.getUser = async (req, res, next) => {
    try {
        const [users] = await db.query('SELECT * FROM users');

        res.status(statusCode.success).json({
            code: statusCode.success,
            message: 'Mengambil data user berhasil.',
            data: users.map(sanitizeUser)
        });
    } catch (error) {
        next(error);
    }
};

exports.getUserDetail = async (req, res, next) => {
    try {
        const id = req.id_user;

        if (!id) {
            return res.status(statusCode.bad_request).json({
                code: statusCode.bad_request,
                message: 'Parameter ID wajib disertakan.',
                data: null
            });
        }

        const [user] = await db.query('SELECT * FROM users WHERE id = ?', [id]);

        if (user.length === 0) {
            return res.status(statusCode.not_found).json({
                code: statusCode.not_found,
                message: 'User tidak ditemukan.',
                data: null
            });
        }

        res.status(statusCode.success).json({
            code: statusCode.success,
            message: 'Mengambil detail user berhasil.',
            data: sanitizeUser(user[0])
        });
    } catch (error) {
        next(error);
    }
};

exports.updateUser = async (req, res, next) => {
    try {
        const id = req.id_user;
        const { name, email, phone } = req.body;

        if (!name || !email) {
            return next(errorResponse('Nama dan email wajib diisi', statusCode.bad_request));
        }

        if (!isValidEmail(email)) {
            return next(errorResponse('Format email tidak valid', statusCode.bad_request));
        }

        const [emailOwners] = await db.query(
            'SELECT id FROM users WHERE email = ? AND id <> ?',
            [email, id]
        );
        if (emailOwners.length > 0) {
            return next(errorResponse('Email sudah digunakan akun lain', statusCode.conflict));
        }

        const fields = ['name = ?', 'email = ?'];
        const values = [name, email];

        // phone is optional: omit it to keep the current number, send null or "" to remove it
        if (phone !== undefined) {
            const normalizedPhone = phone ? normalizePhone(phone) : null;
            if (phone && !normalizedPhone) {
                return next(errorResponse('Nomor HP tidak valid', statusCode.bad_request));
            }
            // Pemilik wajib punya nomor WhatsApp supaya penyewa bisa menghubungi
            if (!normalizedPhone) {
                const [current] = await db.query('SELECT role FROM users WHERE id = ?', [id]);
                if (current[0]?.role === 'owner') {
                    return next(errorResponse('Nomor WhatsApp wajib diisi untuk pemilik barang', statusCode.bad_request));
                }
            }
            fields.push('phone = ?');
            values.push(normalizedPhone);
        }

        const [updateResult] = await db.query(
            `UPDATE users SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`,
            [...values, id]
        );

        if (updateResult.affectedRows === 0) {
            return next(errorResponse('User tidak ditemukan', statusCode.not_found));
        }

        const [users] = await db.query('SELECT * FROM users WHERE id = ?', [id]);
        const user = users[0];

        res.status(statusCode.success).json({
            code: statusCode.success,
            message: 'Data user berhasil diperbarui.',
            data: sanitizeUser(user)
        });
    } catch (error) {
        next(error);
    }
};

exports.updatePassword = async (req, res, next) => {
    try {
        const id = req.id_user;
        const { old_password, new_password } = req.body;
        
        if (!old_password || !new_password) {
            return next(errorResponse('Kata sandi lama dan kata sandi baru wajib diisi', statusCode.bad_request));
        }

        if (String(new_password).length < MIN_PASSWORD_LENGTH) {
            return next(errorResponse(`Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter`, statusCode.bad_request));
        }
        
        const [users] = await db.query('SELECT password FROM users WHERE id = ?', [id]);
        if (users.length === 0) {
            return next(errorResponse('User tidak ditemukan', statusCode.not_found));
        }

        const user = users[0];

        
        const isMatch = await bcrypt.compare(old_password, user.password);
        if (!isMatch) {
            return next(errorResponse('Kata sandi lama tidak cocok', statusCode.bad_request));
        }

        const hashedNewPassword = await bcrypt.hash(new_password, 10);

        await db.query(
            'UPDATE users SET password = ?, updated_at = NOW() WHERE id = ?',
            [hashedNewPassword, id]
        );

        res.status(statusCode.success).json({
            code: statusCode.success,
            message: 'Kata sandi berhasil diperbarui.'
        });
    } catch (error) {
        next(error);
    }
};

exports.updatePhoto = async (req, res, next) => {
    try {
        const id = req.id_user;
        const { image_profile } = req.body;

        if (!image_profile) {
            return next(errorResponse('URL foto wajib diisi', statusCode.bad_request));
        }

        if (!isOwnProfilePhotoUrl(image_profile, id)) {
            return next(errorResponse('URL foto tidak valid', statusCode.bad_request));
        }

        const [updateResult] = await db.query(
            'UPDATE users SET image_profile = ?, updated_at = NOW() WHERE id = ?',
            [image_profile, id]
        );

        if (updateResult.affectedRows === 0) {
            return next(errorResponse('User tidak ditemukan', statusCode.not_found));
        }

        const [users] = await db.query('SELECT * FROM users WHERE id = ?', [id]);

        res.status(statusCode.success).json({
            code: statusCode.success,
            message: 'Foto profil berhasil diperbarui.',
            data: sanitizeUser(users[0])
        });
    } catch (error) {
        next(error);
    }
};

// Seeker naik menjadi pemilik barang. Satu arah: akun yang sudah pemilik tidak bisa kembali.
// Nomor WhatsApp wajib sudah terisi (diisi di profil sebelum memanggil ini).
exports.upgradeToOwner = async (req, res, next) => {
    try {
        const id = req.id_user;

        const [users] = await db.query('SELECT * FROM users WHERE id = ? AND status = 1', [id]);
        const current = users[0];
        if (!current) {
            return next(errorResponse('User tidak ditemukan', statusCode.not_found));
        }
        if (current.role === 'owner') {
            return next(errorResponse('Akun ini sudah menjadi pemilik barang', statusCode.conflict));
        }
        if (!current.phone) {
            return next(errorResponse('Lengkapi nomor WhatsApp sebelum menjadi pemilik barang', statusCode.bad_request));
        }

        // WHERE role = 'seeker' menjaga upgrade tidak bisa dijalankan dua kali
        const [updateResult] = await db.query(
            "UPDATE users SET role = 'owner', owner_upgraded_at = NOW(), updated_at = NOW() WHERE id = ? AND role = 'seeker'",
            [id]
        );
        if (updateResult.affectedRows === 0) {
            return next(errorResponse('Akun ini sudah menjadi pemilik barang', statusCode.conflict));
        }

        const [updated] = await db.query('SELECT * FROM users WHERE id = ?', [id]);

        res.status(statusCode.success).json({
            code: statusCode.success,
            message: 'Akun berhasil menjadi pemilik barang.',
            data: sanitizeUser(updated[0])
        });
    } catch (error) {
        next(error);
    }
};

exports.deleteUser = async (req, res, next) => {
    try {
        const id = req.id_user;

        await db.query(
            'UPDATE users SET status = ?, updated_at = NOW() WHERE id = ?',
            [0, id]
        );

        res.status(statusCode.success).json({
            code: statusCode.success,
            message: 'Akun Anda telah berhasil dihapus dari sistem kami. Terima kasih telah menggunakan layanan kami.'
        });
    } catch (error) {
        next(error);
    }
};