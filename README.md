# STI Campus Store

## What you need
- Hosting: GitHub Pages
- Database and login: Supabase (check its age rules, or ask an adult to own the project)
- Email: your own SMTP provider in Supabase before many people sign up
- Payment: the owner's or cashier's GCash QR code

## Setup
1. Create a **new** Supabase project and run `schema.sql`, `upgrade.sql` then `features.sql` once each in SQL Editor.
2. Put the Project URL and anon public key in `config.js`. Never use the service_role key.
3. Upload the files to GitHub and enable Settings > Pages.
4. In Supabase > Authentication > URL Configuration, set Site URL to your Pages link. Keep email confirmation on.
5. Sign up on your site, then make yourself the first administrator:

       update profiles set role = 'admin' where email = 'you@example.com';

6. Sellers and cashiers sign up normally. The administrator then changes their role under Accounts.
7. Optional, school emails only:

       insert into allowed_domains values ('your-campus-domain.edu.ph');

## GCash
Upload the QR image to the repository as `gcash-qr.png`. Log in as administrator, open Settings, and enter `gcash-qr.png`, the account name and number. While the QR field is empty the site shows a demo payment.

Anyone who can see the site's files can see the QR image.

**Verification is manual.** A reference number or screenshot is not proof. Staff must find the same amount and reference in the shop's GCash history before pressing Verify payment. Refunds are done in person.

Automatic verification needs a payment provider that supports GCash (such as PayMongo or Xendit), a registered business account, and a server function that checks the provider's signed webhook. Secret keys must never go in this repository.

## Test before launch
1. Order as a buyer and submit a reference.
2. As seller, verify, prepare, mark ready and complete.
3. Cancel an unpaid order and check that stock returns.
4. Confirm a buyer cannot see another buyer's orders.
5. Deactivate a test account and check it is blocked.

This site is not production-ready until these tests pass on your real Supabase project and the school approves it.

## Tests
Run `tests.sql` in SQL Editor before adding a school email rule. It should show "All tests passed" and saves nothing.

## Security notes
- Prices, stock, discounts and roles are enforced in the database.
- Supabase handles password hashing. Review its rate limits and enable CAPTCHA under Authentication.
- Sessions use browser storage, not cookies. This is why user text is never inserted as HTML.
- Keep the pinned Supabase library in `index.html` updated.

## Not included
Product size options (add one product per size), push notifications (alerts show only while My orders is open), and creating accounts from the admin screen. Favorites are saved on one device.

## December update (account-update.sql)

Run `account-update.sql` once in the Supabase SQL Editor. It adds opening hours, pickup codes, activity logs, reports, the bad word filter, profile photos and the `avatars` storage bucket. It is safe to run twice. The site still works before you run it, but the new features show a "needs the latest database update" message.

After running it:

1. Sign in as admin, open Settings, and set the opening hours. Orders are only blocked outside the hours when "Block orders outside opening hours" is ticked.
2. Optional: put the pill GIF at `assets/pills.gif`. Without it the site loads the GIF from Tenor.
3. To block more words, run `insert into blocked_words (word, whole) values ('word', true);` (`whole` false also matches inside other text).

## Fixing permissions and starting fresh

- `fix-grants.sql`: run once if a page says "permission denied for table". It gives logged-in users read access to the new tables.
- `fresh-start.sql`: run when you are ready to launch. It makes `automatebotfill@gmail.com` an administrator (sign up with that email and confirm it first) and clears all orders, logs, reports, reviews, strikes and alerts. Change `wipe_other_accounts` to `true` first if you also want every other account deleted. Stalls, products and settings stay. This cannot be undone.
