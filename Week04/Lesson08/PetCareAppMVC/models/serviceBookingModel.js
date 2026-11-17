const connection = require('../config/db');

function createPendingBooking(ownerId, petId, serviceId, bookingDate, callback) {
  connection.beginTransaction((transactionErr) => {
    if (transactionErr) {
      return callback(transactionErr);
    }

    const verifySql = `
      SELECT p.id, p.owner_id, s.id AS service_id, s.price, s.is_active
      FROM pets p
      JOIN services s ON s.id = ?
      WHERE p.id = ? AND p.owner_id = ?
    `;

    connection.query(verifySql, [serviceId, petId, ownerId], (verifyErr, matches) => {
      if (verifyErr) {
        return connection.rollback(() => callback(verifyErr));
      }

      if (!matches || matches.length === 0 || Number(matches[0].is_active) !== 1) {
        return connection.rollback(() => callback(null, null));
      }

      const servicePrice = matches[0].price;
      const insertBookingSql = `
        INSERT INTO service_bookings (pet_id, service_id, booking_status, booked_price, booking_date)
        VALUES (?, ?, 'pending', ?, ?)
      `;

      connection.query(insertBookingSql, [petId, serviceId, servicePrice, bookingDate], (bookingErr, bookingResult) => {
        if (bookingErr) {
          return connection.rollback(() => callback(bookingErr));
        }

        const bookingId = bookingResult && bookingResult.insertId;
        const insertPaymentSql = `
          INSERT INTO payments (booking_id, amount, payment_status, payment_reference)
          VALUES (?, ?, 'pending', NULL)
        `;

        connection.query(insertPaymentSql, [bookingId, servicePrice], (paymentErr, paymentResult) => {
          if (paymentErr) {
            return connection.rollback(() => callback(paymentErr));
          }

          connection.commit((commitErr) => {
            if (commitErr) {
              return connection.rollback(() => callback(commitErr));
            }

            callback(null, {
              bookingId,
              paymentId: paymentResult && paymentResult.insertId
            });
          });
        });
      });
    });
  });
}

function getBookingsByOwner(ownerId, callback) {
  const sql = `
    SELECT
      sb.id AS booking_id,
      sb.booking_date,
      p.name AS pet_name,
      s.name AS service_name,
      sb.booked_price,
      sb.booking_status,
      pay.payment_status
    FROM service_bookings sb
    JOIN pets p ON p.id = sb.pet_id
    JOIN services s ON s.id = sb.service_id
    LEFT JOIN payments pay ON pay.booking_id = sb.id
    WHERE p.owner_id = ?
    ORDER BY sb.created_at DESC, sb.id DESC
  `;

  connection.query(sql, [ownerId], callback);
}

module.exports = {
  createPendingBooking,
  getBookingsByOwner
};
