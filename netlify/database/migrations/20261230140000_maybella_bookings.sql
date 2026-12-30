-- Maybella speedboat bookings. Times are minutes after midnight, India time. Money is in paise.
CREATE TABLE maybella_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO maybella_settings (id) VALUES (1);

CREATE TABLE maybella_bookings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ref TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('held', 'confirmed', 'expired', 'late', 'cancelled')),
  origin TEXT NOT NULL CHECK (origin IN ('MUM', 'MAN')),
  trip_date DATE NOT NULL,
  depart INT NOT NULL CHECK (depart BETWEEN 0 AND 1439),
  adults INT NOT NULL CHECK (adults >= 1),
  children INT NOT NULL DEFAULT 0 CHECK (children >= 0),
  pets INT NOT NULL DEFAULT 0 CHECK (pets >= 0),
  luggage INT NOT NULL DEFAULT 0 CHECK (luggage >= 0),
  mobile TEXT NOT NULL,
  email TEXT NOT NULL,
  amount INT NOT NULL CHECK (amount >= 0),
  source TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'crew')),
  note TEXT NOT NULL DEFAULT '',
  hold_until TIMESTAMPTZ,
  order_id TEXT UNIQUE,
  payment_id TEXT UNIQUE,
  refund_amount INT NOT NULL DEFAULT 0,
  refund_state TEXT CHECK (refund_state IN ('due', 'done', 'released')),
  refund_id TEXT,
  mail TEXT CHECK (mail IN ('confirmed', 'cancelled', 'late')),
  mail_state TEXT CHECK (mail_state IN ('due', 'sending', 'sent')),
  mail_at TIMESTAMPTZ,
  boarded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (adults + children <= 12)
);
CREATE INDEX maybella_bookings_day ON maybella_bookings (trip_date);
CREATE INDEX maybella_bookings_email ON maybella_bookings (lower(email));

CREATE TABLE maybella_blocks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_date DATE NOT NULL,
  from_min INT NOT NULL CHECK (from_min BETWEEN 0 AND 1440),
  to_min INT NOT NULL CHECK (to_min BETWEEN 0 AND 1440),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (to_min > from_min)
);
CREATE INDEX maybella_blocks_day ON maybella_blocks (trip_date);
