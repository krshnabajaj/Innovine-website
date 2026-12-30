-- The boat carries at most 10 guests.
ALTER TABLE maybella_bookings ADD CONSTRAINT maybella_bookings_ten_guests CHECK (adults + children <= 10);
