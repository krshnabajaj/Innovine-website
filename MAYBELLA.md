# Maybella booking app

- `/maybella` is the scroll-driven 3D film and booking form. `/maybella/pass?t=…` is a boarding pass. `/maybella/crew` is the crew area.
- `maybella/app/booking.js` holds the timetable rules, shared by the page and the server.
- `netlify/functions/` holds the API, `netlify/lib/` the shared code, `netlify/database/migrations/` the tables. Netlify applies migrations on deploy; never edit one that has been applied.

## Settings in Netlify (Project configuration, Environment variables)

Mark every one as secret. Use Razorpay **test** keys for Deploy Previews and **live** keys for Production.

| Name | What it is |
|---|---|
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay Dashboard, Account & Settings, API keys |
| `RAZORPAY_WEBHOOK_SECRET` | A long random text, entered both here and on the Razorpay webhook |
| `MAYBELLA_CREW_PASSWORD` | Password for `/maybella/crew`, at least 12 characters |
| `SMTP_USER`, `SMTP_PASS` | The sending mailbox and its Google app password |
| `MAIL_FROM` | Optional, for example `Maybella <bookings@innovinetechnologies.com>` |
| `DATABASE_URL` | Optional. Only if you use a Postgres database other than Netlify Database |

Razorpay webhook: `https://innovinetechnologies.com/api/maybella/webhook`, events `payment.authorized`, `payment.captured`, `order.paid`.

Fares, hours, limits, contact details and cancellation terms are set on `/maybella/crew`. Online booking stays closed until they are filled in.

## Payments

A time is held for 12 minutes while the guest pays. The page, the webhook and a 15 minute timer can each confirm a payment, and only the first one counts. If a payment arrives after the time was resold, it is refunded in full automatically.

## Tests

`TEST_DATABASE_URL=postgres://… npm test` with an empty Postgres database, which is wiped. Razorpay and email are replaced by local stand-ins.
