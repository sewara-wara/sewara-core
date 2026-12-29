const nodemailer = require('nodemailer');

let transporter;

// Sends an email if MAIL_USER and MAIL_PASS are set. Does nothing otherwise,
// so local tests run without sending mail.
exports.sendMail = async ({ to, subject, text }) => {
    const user = process.env.MAIL_USER;
    const pass = process.env.MAIL_PASS;
    if (!user || !pass || !to) return;

    transporter ||= nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass }
    });

    await transporter.sendMail({ from: `Sewara <${user}>`, to, subject, text });
};

// Notification must never fail the request that triggered it
exports.notify = (options) => {
    exports.sendMail(options).catch((error) => {
        console.error('Gagal mengirim email notifikasi:', error.message);
    });
};
