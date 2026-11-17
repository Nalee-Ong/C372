const Pet = require('../models/petModel');
const Service = require('../models/serviceModel');
const ServiceBooking = require('../models/serviceBookingModel');

function getTodayString() {
  const now = new Date();
  const local = new Date(now.getTime() - (now.getTimezoneOffset() * 60000));
  return local.toISOString().split('T')[0];
}

function isPositiveInteger(value) {
  if (value === undefined || value === null || value === '') return false;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0;
}

function isValidDateInput(dateString) {
  if (typeof dateString !== 'string') return false;

  const trimmed = dateString.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;

  const [year, month, day] = trimmed.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);

  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return false;
  }

  const today = getTodayString();
  return trimmed >= today;
}

function listServices(req, res) {
  const userId = req.session.user.id;
  const requestedPetId = req.query.petId;

  Pet.getByOwner(userId, (petErr, pets) => {
    if (petErr) {
      console.error('Error loading pets:', petErr);
      return res.status(500).send('Unable to load pets.');
    }

    Service.getActiveServices((serviceErr, services) => {
      if (serviceErr) {
        console.error('Error loading services:', serviceErr);
        return res.status(500).send('Unable to load services.');
      }

      let selectedPetId = '';
      if (requestedPetId && pets.some((pet) => String(pet.id) === String(requestedPetId))) {
        selectedPetId = String(requestedPetId);
      }

      res.render('services', {
        pets,
        services,
        selectedPetId,
        today: getTodayString(),
        messages: req.flash('success'),
        errors: req.flash('error'),
        session: req.session
      });
    });
  });
}

function createBooking(req, res) {
  const ownerId = req.session.user.id;
  const petId = req.body.petId;
  const serviceId = req.body.serviceId;
  const bookingDate = req.body.bookingDate;

  if (!isPositiveInteger(petId) || !isPositiveInteger(serviceId) || !isValidDateInput(bookingDate)) {
    req.flash('error', 'Choose a pet, service, and valid booking date.');
    return res.redirect('/services');
  }

  ServiceBooking.createPendingBooking(ownerId, Number(petId), Number(serviceId), bookingDate, (err, result) => {
    if (err) {
      console.error('Error creating booking:', err);
      req.flash('error', 'Unable to create the booking. Please try again.');
      return res.redirect(`/services?petId=${petId}`);
    }

    if (!result) {
      req.flash('error', 'That pet or service is unavailable for booking.');
      return res.redirect('/services');
    }

    req.flash('success', 'Booking created. Payment is pending; no payment has been processed.');
    return res.redirect('/bookings');
  });
}

function listBookings(req, res) {
  const ownerId = req.session.user.id;

  ServiceBooking.getBookingsByOwner(ownerId, (err, bookings) => {
    if (err) {
      console.error('Error loading booking history:', err);
      return res.status(500).send('Unable to load booking history.');
    }

    res.render('bookings', {
      bookings: bookings || [],
      messages: req.flash('success'),
      errors: req.flash('error'),
      session: req.session
    });
  });
}

module.exports = {
  listServices,
  createBooking,
  listBookings
};
