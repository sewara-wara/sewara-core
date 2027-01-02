const db = require('../config/dbConfig.js');

// Runs fn inside one transaction on a single connection.
// fn receives the connection. Throwing rolls everything back.
exports.withTransaction = async (fn) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const result = await fn(conn);
        await conn.commit();
        return result;
    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        conn.release();
    }
};
