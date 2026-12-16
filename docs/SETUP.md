# STI Campus Store: technical setup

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
Upload the QR image to the repository as `gcash-qr.png`. Log in as administrator, open Settings, and enter `gcash-qr.png`, the account name and number. A stall with no QR and no GCash number cannot take orders.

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

## Round 3 update (december-update.sql)

Run `december-update.sql` once in the Supabase SQL Editor, after `account-update.sql`. It is safe to run twice. It adds:

- `rate_order()` for ratings on completed orders.
- `respond_order_problem()`, so an administrator's or staff member's answer to an order problem is saved where the buyer can read it (My orders and Account).
- The `announcements` table with `send_announcement()` and `delete_announcement()`. Only the administrator can send.
- A rule that a GCash reference number must be exactly 13 digits.
- A looser upload rule for profile photos in the `avatars` bucket.

New files in the site: `announce.js`, `neworders.js` (new order alert box, checks every 12 seconds while a seller, helper, staff member or administrator is logged in), `decor.js` (snow and floating decorations).

## Publish update (publish-update.sql)

Run `publish-update.sql` once, after `december-update.sql`. It is safe to run twice. It makes payment come first:

- Buyers can no longer create an unpaid order. Checkout sends the order and the 13-digit GCash reference together, in one step. If anything is wrong, nothing is ordered and no stock is held.
- One stall per order, so each stall gets its own payment.
- A stall without a QR or GCash number cannot take orders. There is no demo mode.
- A reference number can be used only once.
- The total is checked on the server. A discount code must be checked before paying.
- A stall cannot start preparing an order until the payment is verified.

## Sections update (sections-update.sql)

Run `sections-update.sql` once, after `publish-update.sql`. It is safe to run twice. It adds sections (groups of students). The administrator and school staff create sections and put students in them under Accounts. Each new order remembers the buyer's section, so stalls can filter their orders by section.

## Language filter update (filter-update.sql)

Run `filter-update.sql` once, after `sections-update.sql`. It is safe to run twice. It replaces the word check with a much stricter one. It sees through capital letters in the middle of a word (LeonardNegga), spaces and symbols between letters, number and symbol swaps (n1gga, $hit), repeated letters, look-alike letters from other alphabets, and accents. It adds a larger English, Filipino and Bisaya word list, and patterns for common spellings. Words that look bad but are fine (Nigeria, snigger) are in the `allowed_words` table.

The administrator can add or remove blocked words in Settings, under Language filter, and can find existing accounts whose names break the rules and rename them. The filter only checks text when it is saved, so old names have to be renamed there.

## Checkout fix (fix-checkout.sql)

Run `fix-checkout.sql` once, after `publish-update.sql`. It makes checkout read the real argument types of your `place_preorder` and `submit_payment` functions instead of guessing them.
