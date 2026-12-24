# Deploying chrisneddys.com

The site runs on Vercel as a standard Next.js app (`next build` / `next start`):
storefront pages are static with revalidation, `/admin` and `/api` are server
routes. The domain, chrisneddys.com, is registered at GoDaddy and points at
Vercel through two DNS records — see **Vercel** below for the go-live steps.

Two of these are SEO-critical and have to be right on day one, because both are
expensive to correct later:

1. **One canonical host.** If both `chrisneddys.com` and `www.chrisneddys.com`
   answer with 200, the entire site exists twice. Link equity splits across the
   pair, and so does analytics. The canonical tags in the HTML all point at
   `https://www.chrisneddys.com`, so **www is the canonical host** — the apex
   must 301 to it, not the other way round.
2. **Correct cache headers.** Everything under `/_next/static/` is
   content-hashed and safe to cache forever. HTML must not be, or a price change
   takes a week to reach anyone.

---

## Cache policy

| Path                                         | Header                                | Why                                                                                                     |
| -------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `/_next/static/*`                            | `public, max-age=31536000, immutable` | Filenames contain a content hash. A new build produces new names, so these can never go stale.          |
| `/*.webp`, `/*.jpg`, `/*.png`, `/*.svg`      | `public, max-age=604800`              | Photography and the generated map base change rarely, but the filenames are not hashed, so not forever. |
| `*.html`, `/`, `/sitemap.xml`, `/robots.txt` | `public, max-age=0, must-revalidate`  | The menu and its prices live here. A stale price is a support call.                                     |

---

## Security headers

On Vercel all of these ship from `headers()` in `next.config.mjs`. The set
below is the whole policy; the other host sections further down say where it
would go on a host that cannot run that config.

| Header                      | Value                                                                              | Why                                                                                                                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload`                                     | The apex 301 is a redirect a network can strip. This is what makes the _second_ visit unstrippable.                                                                                      |
| `X-Content-Type-Options`    | `nosniff`                                                                          | `out/` is served straight from a bucket. Without this a file whose `Content-Type` S3 guessed wrong can be re-guessed by the browser into something executable.                           |
| `Referrer-Policy`           | `strict-origin-when-cross-origin`                                                  | Every order button leaves for Otter with the full path in the referrer otherwise. The UTM tags already say where the click came from; the path does not need repeating to a third party. |
| `X-Frame-Options`           | `DENY`                                                                             | Redundant with `frame-ancestors` below, kept for the browsers that never learned the CSP directive.                                                                                      |
| `Permissions-Policy`        | `camera=(), microphone=(), geolocation=(), interest-cohort=(), payment=(), usb=()` | The site asks for none of these. Saying so means a script that someday does gets denied rather than prompting.                                                                           |
| `Content-Security-Policy`   | see below                                                                          | The origin allow-list.                                                                                                                                                                   |

### The CSP, and the one concession in it

```
default-src 'self';
base-uri 'self';
object-src 'none';
frame-ancestors 'none';
form-action 'self';
script-src 'self' 'unsafe-inline' https://www.googletagmanager.com;
style-src 'self' 'unsafe-inline';
img-src 'self' data: https://www.google-analytics.com https://www.googletagmanager.com;
font-src 'self';
connect-src 'self' https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com;
upgrade-insecure-requests
```

Written as one line, no newlines, in whichever config the host reads.

Every origin in it was read off a built `out/`, not assumed:

- **`script-src`** — `googletagmanager.com` is gtag.js, appended by the snippet in
  `Analytics.tsx`. It is the only third-party script origin the site needs.
- **`connect-src`** — both forms post to this site's own server (a server
  action that emails through Resend), so they need nothing beyond `'self'`. The
  `google-analytics.com` wildcards cover GA4's regional collection endpoints
  (`region1.`, `region2.`, …), which are not optional and are not on the bare
  hostname.
- **`font-src 'self'`** — `next/font` downloads Google's fonts at build time and
  serves them from `/_next/static/media/`. There are 14 `.woff2` files in `out/`
  and no request to `fonts.gstatic.com`, so the font origins are deliberately
  absent. If a face is ever loaded by URL instead, this line is what breaks.
- **`img-src data:`** — the inlined SVG markers.

`script-src` carries **`'unsafe-inline'`**, which is worth being honest about: it
is the directive that would otherwise stop an injected `<script>`, and with it
the CSP's script rule is an origin allow-list rather than an XSS defence. The
alternatives were both checked and neither survives this architecture. A nonce
has to be minted per response, and there is no server to mint one. Hashes are
possible in principle, but `out/index.html` carries **31 inline `<script>`
blocks**, 25 of them Next's own RSC payload (`self.__next_f.push(...)`), whose
contents differ per page and change on every build — so the hash list would have
to be regenerated and re-pasted into host config on each deploy, and would fail
closed, sitewide, the first time someone forgot.

What the directive still buys, and the reason to ship it: an injected script
cannot _load_ from an origin that is not listed, `connect-src` means exfiltration
has nowhere to POST to, `object-src 'none'` and `base-uri 'self'` close two
injection routes outright, and `frame-ancestors 'none'` makes the site
un-iframeable. The real mitigation for inline XSS on this site is upstream and
already holds — see the audit note in `JsonLd.tsx`: nothing user-supplied reaches
an HTML sink, because there is no user-supplied anything. The site renders only
data committed to this repo.

### Roll it out in report-only first

A CSP mistake does not degrade, it blanks the page — and on a static site the
blank is cached. So ship it once as `Content-Security-Policy-Report-Only` with
the same value, walk the site (home, menu, an item sheet, contact, the shop bag,
locations), and confirm the console logs nothing. Then rename the header and
invalidate. The other five headers can go straight in; none of them can break a
page that was not already broken.

### Verify

```sh
curl -sI https://www.chrisneddys.com/ | grep -iE \
  'strict-transport|content-security|x-content-type|referrer-policy|x-frame|permissions-policy'
```

All six should come back. They must be on the **HTML** responses, not only on
`/_next/static/*` — a policy attached to one cache behaviour does not apply to
the other.

---

## Contact form spam

The contact form (`/contact/`) has four screens. Two block, two only sort:

- **Honeypot** (`botcheck`) — a hidden box only a bot fills. Quiet success, no email.
- **Send cap** — 5 sends per IP per 15 minutes across both forms.
- **Typing check** — the form records how many keys were pressed in the message
  box and how long the page was open. A message pasted in whole and sent within
  15 seconds of the page opening, or a submission without that record at all,
  arrives with **`[Likely bot]`** at the front of the subject. Tagged, never
  dropped: phone keyboards, autofill and voice typing look like pasting.
- **Sales-pitch tag** — a message with phrases like "qualify for", "funding",
  "SEO" or "10 minutes" (list in `src/lib/contactScreening.ts`) arrives with
  **`[Sales pitch]`** at the front of the subject. Never applied to the "Order
  issue" topic.

A Gmail or Outlook rule on the subject starting `[Sales pitch]` or `[Likely bot]`
files them; nothing is ever thrown away.

## Database

The shop's catalogue lives in Postgres (Neon), read through `src/lib/catalog.ts`.
Set `DATABASE_URL` (the Neon connection string) as an environment variable on the
Vercel project — Production, and any Preview that should read and write the real
catalogue.

`pnpm build`'s `prebuild` step (`scripts/db-prepare.mjs`) runs on every build: with
`DATABASE_URL` set it applies any pending migrations in `drizzle/` and upserts the
seed catalogue (`src/db/seed.ts`), both idempotent, so this is safe on every
deploy. A Preview deploy with no `DATABASE_URL` configured — or a `pnpm build` run
anywhere else without one, CI included — prints a message and skips both, and the
site falls back to the in-repo catalogue in `src/data/merch.ts` instead of failing
the build.

With `DATABASE_URL` unset outside of Vitest (`pnpm dev`, or the e2e suite),
`src/db/client.ts` instead opens a file-persisted PGlite database at
`.pglite/dev`, overridable via `PGLITE_DATA_DIR` (relative to the repo root) —
the e2e suite points it at `.pglite/e2e` so it never touches your own dev
database. `hasDatabase()` (`src/db/client.ts`) treats a set `PGLITE_DATA_DIR`
the same as `DATABASE_URL` regardless of `NODE_ENV`, so the e2e suite's
`next start -p ... ` with `NODE_ENV=production` and no `DATABASE_URL` still
reads and writes that PGlite database instead of falling back to
`src/data/merch.ts`, which is how it proves admin writes reach `/shop/`.

---

## Menu prices

Menu prices come from Otter, never from the code. The "Menu Prices" workflow
(`.github/workflows/menu-prices.yml`) reads all three stores' Otter menus every
three hours. When a price changed, it commits the new
`src/data/menuPrices.json` to `main`, and that commit deploys the site.

- Change a price in Otter; the site follows within about three hours. To have it
  right away, run the workflow by hand (Actions, Menu Prices, Run workflow).
- A price more than 3x higher or lower than before is not published, and the run
  fails so GitHub emails about it. If the price is right, run the workflow by
  hand with "Accept big price jumps" ticked.
- If the stores charge different prices for an item, the site shows the one most
  stores charge and the run carries a warning.

## Payments

The shop is "open" — the bag's CHECKOUT button live, `POST /api/checkout`
answering instead of 503ing — only once both `STRIPE_SECRET_KEY` and
`STRIPE_WEBHOOK_SECRET` are set (`src/lib/shopStatus.ts`). Order confirmation
/ shipping / pickup-ready email additionally needs `RESEND_API_KEY` and
`EMAIL_FROM`; without them an order email is logged instead of sent, and
never fails the checkout or webhook it's attached to. All four are listed
under **Environment variables** below.

The contact form and the opening-list signups use the same Resend sender
(`src/lib/siteForms.ts`): each submission is emailed to `brand.email` (the
address the site shows) with the visitor as reply-to, from `Chris N Eddy's
Website <website@…>` on `EMAIL_FROM`'s domain so it can be filtered apart
from order mail (no mailbox needed at that address). Two sets of DNS records
have to exist for that mail to arrive, both in Vercel's DNS tab since the
nameservers moved there: Resend's domain records from resend.com/domains, so
`EMAIL_FROM` on `@chrisneddys.com` can send at all, and the MX records of
whichever service hosts the `brand.email` mailbox, so it can receive.

**Test mode first.** Use Stripe's test-mode keys end to end — a real Checkout
Session, a real webhook delivery, a real (test) card — before ever setting
live keys in Production. Use a restricted key (`rk_...`), not the full
secret key, for `STRIPE_SECRET_KEY` in both modes: this app only calls
`checkout.sessions.create` (write on Checkout Sessions) and verifies webhook
signatures locally (no permission needed), and Stripe Tax calculation
happens inside that same session-create call — so write on Checkout
Sessions plus read on Tax, and nothing else, covers everything it does.
Store it on Vercel as a sensitive environment variable.

**Stripe Tax must be turned on — and registered, not just enabled.** Every
Checkout Session this app creates sets `automatic_tax: { enabled: true }`,
with an explicit product tax code (`txcd_30011000`, Clothing & Footwear) and
shipping tax code (`txcd_92010001`, Shipping) at `tax_behavior: "exclusive"`,
so the tax treatment no longer depends on the account's preset defaults.

Activation comes first, and it is not the same as enabling it in code. Stripe
Tax stays inert until a head office address is set under Dashboard → Tax →
Settings; until then the Tax Settings status reads `pending`, no tax is
calculated, and the Tax Calculation API rejects a request outright with
"Stripe Tax isn't active for this account". Verified against the sandbox on
2026-09-14: status `pending`, no head office, no preset product tax code, no
default tax behaviour and zero registrations.

Once it is active the failure mode inverts and gets much quieter. Stripe Tax
does not error when a jurisdiction has no active registration —
it silently calculates and collects zero tax, the session still succeeds,
and checkout looks completely normal. This is the single most common Stripe
Tax mistake. Before the first real transaction, every jurisdiction this
store owes tax in must show **Collecting** under Dashboard → Tax →
Locations: adding a registration in Stripe only records that you're already
registered with that tax authority, it does not register you with them. A
registration created in the sandbox does not carry over to live mode and
must be re-created there. Nexus threshold monitoring only counts live-mode
transactions too, so test-mode volume gives no signal — the clock starts at
the first live sale. Whether this store is obliged to register anywhere is
a question for a tax advisor, not something this document decides.

**Invoices are on, but customer emails are opt-in.** Every Checkout Session
this app creates sets `invoice_creation: { enabled: true }`, so Stripe
generates an invoice for each order rather than only for subscriptions.
Whether the customer actually receives that invoice by email depends on a
Dashboard setting, not this code: "Successful payments" must be ticked under
"Email customers about" in the Stripe Dashboard's customer emails settings.
That setting lives per environment, so ticking it in the sandbox does
nothing for live mode — it has to be turned on again there.

**Webhook endpoint.** In the Stripe dashboard → Developers → Webhooks, add
an endpoint at:

```
https://www.chrisneddys.com/api/stripe/webhook
```

subscribed to exactly these five event types:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.expired`
- `checkout.session.async_payment_failed`
- `charge.refunded`

(Stripe's UI lists these as a flat set to check, not five separate
endpoints — one endpoint, five event types.) Copy the endpoint's "Signing
secret" into `STRIPE_WEBHOOK_SECRET`. The route verifies every delivery
against this secret and 400s a bad signature; it never trusts an
unauthenticated POST to mark an order paid.

**Idempotency.** Every webhook delivery's Stripe event id is recorded before
it's processed and checked again before anything happens, so a duplicate
delivery — Stripe retries a slow or failed response — never double-marks an
order paid or double-assigns an edition number. If the handler itself throws
partway through, the id's claim is rolled back before the 500 goes out, so
Stripe's automatic retry gets a real attempt rather than being silently
skipped as "already seen."

---

## Owner accounts

`/admin` sign-in is per-owner accounts on Better Auth, not a shared password.
Each owner has their own email and password, stored in the database (`user`
and `account` tables) rather than in an environment variable.

**First sign-in seeds the first account.** With no rows in the `user` table
yet, signing in with an email from `OWNER_EMAILS` and the password matching
`OWNER_PASSWORD_HASH` creates that owner's account with that password. After
that first sign-in, both env vars are ignored — the database is the source of
truth, and changing them does nothing until `user` is empty again.
`AUTH_SECRET` is unrelated to that seeding step and is still required always:
Better Auth signs sessions with it.

**Inviting an owner.** From `/admin/settings`, an existing owner invites a new
one by email; the invitee gets a link to set their own password. There is no
env var to edit and nothing to redeploy. That link is always a full URL, not
a path — it has to work from inside an email client, which has no page to
resolve a relative link against. It points at `SITE_ORIGIN` if set, or
otherwise at this site's own canonical domain — `SITE_ORIGIN` only matters
when the site is being served somewhere other than that canonical domain,
such as a Vercel preview that needs its emailed link to point back at
itself.

**Removing an owner.** Also from Settings — removing an owner revokes their
sessions immediately. You can't remove the last owner or yourself.

**Sessions** last 12 hours and are stored server-side, so they can be revoked
rather than only outliving a cleared cookie. Changing your password (from
Settings, or via a reset link) signs out every other device — a stolen laptop
or an old, still-logged-in browser stops working the moment the password
changes.

**Forgot password** sends a one-hour, single-use reset link, which needs
`RESEND_API_KEY` and `EMAIL_FROM` configured (see **Environment variables**
below). Without them, the sign-in page says emailing isn't set up rather than
pretending a link went out.

**Break-glass: locked out with no working sign-in.** If the reset email can't
reach you either, set the owner's password directly from a machine that can
reach the database:

```
DATABASE_URL='...' pnpm owner:password --apply owner@example.com 'a-new-password'
```

This connects to the database named in `DATABASE_URL` and overwrites that
owner's stored password — no redeploy, no email. It refuses if `DATABASE_URL`
is unset, if no `user` row matches that email (invite them first), or if the
password is under 12 characters. Run it with the **production** `DATABASE_URL`
if that's the account you're locked out of — pointing it at your local
database only fixes sign-in there.

To print a hash for the _first-sign-in seeding_ path above instead of writing
to the database, run the same script without `--apply`:

```
pnpm owner:password 'a-new-password'
```

This only prints — see the `$`-escaping gotcha below before pasting the
result into a `.env` file.

---

## Environment variables

Set these on the Vercel project (Production, and any Preview that should read
and write real data). Locally they go in `.env.local`, which is gitignored.

| Variable                   | Needed for                                                                                                                                                                                                                                                                              | Unset means                                                                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`             | The catalogue, orders and editions — the Neon connection string. Check the **database name** at the end of it: one Neon endpoint can host several.                                                                                                                                      | `pnpm dev` uses a file-persisted PGlite database at `.pglite/dev`; a production build falls back to the in-repo catalogue in `src/data/merch.ts`   |
| `AUTH_SECRET`              | Signing `/admin` owner sessions — Better Auth signs with it. Generate with `openssl rand -base64 32`                                                                                                                                                                                    | No owner can sign in                                                                                                                               |
| `OWNER_EMAILS`             | Comma-separated allowlist that seeds the _first_ owner account(s) on first sign-in — see **Owner accounts** above. Ignored once the `user` table has rows                                                                                                                               | Nothing to seed — with no owner accounts yet, nobody can sign in. Once accounts exist, unset has no effect                                         |
| `OWNER_PASSWORD_HASH`      | The password those seeded accounts get, as `scrypt$<cost>$<salt>$<hash>`. Generate with `pnpm owner:password <password>`. Not read after that first sign-in — owners change their own password from Settings afterwards                                                                 | Nothing to seed — with no owner accounts yet, nobody can sign in. Once accounts exist, unset has no effect                                         |
| `SITE_ORIGIN`              | Overrides the origin used for the emailed reset/invite link (see **Owner accounts** above) — only matters when the site is served somewhere other than its canonical domain, e.g. a Vercel preview                                                                                      | The link uses this site's own canonical domain                                                                                                     |
| `BLOB_READ_WRITE_TOKEN`    | Product photo uploads. The store must be **public** — the storefront links the images directly and the CSP only allows `*.public.blob.vercel-storage.com`                                                                                                                               | The admin's photo-upload card is disabled; it never writes into `public/`                                                                          |
| `STRIPE_SECRET_KEY`        | Creating Checkout Sessions. Use a restricted key (`rk_...`) scoped to write on Checkout Sessions and read on Tax — see **Payments** above                                                                                                                                               | Checkout stays closed; `POST /api/checkout` 503s                                                                                                   |
| `STRIPE_WEBHOOK_SECRET`    | Verifying the webhook that marks an order paid and assigns edition numbers                                                                                                                                                                                                              | Checkout stays closed — half a Stripe setup is not enough                                                                                          |
| `RESEND_API_KEY`           | Order confirmation / shipping / pickup emails, and the contact form and opening-list signups (sent to `brand.email`)                                                                                                                                                                    | Emails are logged, never sent; a missing key never fails a checkout. The two forms say they aren't wired up yet and point to email and phone       |
| `EMAIL_FROM`               | The verified "from" address, e.g. `Chris N Eddy's <orders@chrisneddys.com>`                                                                                                                                                                                                             | As above                                                                                                                                           |
| `OPENAI_API_KEY`           | Writing a new product's search-engine fields the moment it is created — the page title, the meta description, the keywords and the share picture's alt text. Get one from the [OpenAI dashboard](https://platform.openai.com/api-keys). Server-side only; it is never sent to a browser | Nothing breaks: the fields are worked out from the product instead, and an owner can still write or rewrite every one of them by hand in the admin |
| `OPENAI_MODEL`             | Overrides which model writes those fields. The default is a small fast one, which is what four short lines of copy needs; point this at another if you would rather                                                                                                                     | `gpt-5.4-mini` is used                                                                                                                             |
| `NEXT_PUBLIC_GA_ID`        | Overrides the GA4 measurement ID — see **Analytics before launch**                                                                                                                                                                                                                      | The repo default in `Analytics.tsx` is used                                                                                                        |
| `GA4_API_SECRET`           | GA4 Measurement Protocol secret for confirmed Stripe purchases from the webhook. Create it under the same GA4 web stream as `NEXT_PUBLIC_GA_ID`. Server-side only; never prefix it with `NEXT_PUBLIC_`                                                                                  | The thank-you page still reports purchases, but a buyer who never returns from Stripe cannot be counted in GA4                                     |
| `SHOP_INTERNAL_API_SECRET` | Lets the restaurant dashboard run the shop through `/api/internal/shop/*` — see **Internal shop API** below. 32 characters or more; generate with `openssl rand -base64 32`. Set the same value on the dashboard. Server-side only                                                      | Every internal route answers 503 `Internal API not configured`; nothing else is affected                                                           |

Two traps worth knowing, both of which have already cost an afternoon:

- **Escape `$` as `\$` in a `.env` file.** Next expands `$NAME` in env values, so
  an unescaped `OWNER_PASSWORD_HASH=scrypt$131072$abc$def` silently becomes
  `scrypt`. That only bites during the first-sign-in seeding described in
  **Owner accounts** above, and it fails with the deliberately unhelpful "That
  email or password isn't right." Quoting does not help; only the backslash
  does.
- **Check the database name in `DATABASE_URL`.** Neon's connection snippet
  defaults to `neondb`, which may not be the database you created for this
  project. Pointing at the wrong one lets `prebuild` create this app's ten
  tables inside somebody else's database.

### Internal shop API

`/api/internal/shop/*` is a private JSON API for the restaurant dashboard: the
summary, orders (list, detail, ship, ready, picked up, refund), products (list,
detail, create, status, quantity, fields), customers and settings. It calls the
same functions as `/admin` and has no session, so it is guarded by a signed
request instead. It is not linked from anywhere and `src/proxy.ts` does not
match it.

Set `SHOP_INTERNAL_API_SECRET` (32+ characters) to the same value here and on the
dashboard. Each request carries two headers:

- `x-shop-timestamp`: unix milliseconds now (requests more than 5 minutes off are refused).
- `x-shop-signature`: lowercase hex HMAC-SHA256, keyed with the secret, of
  `${timestamp}.${METHOD}.${pathnameWithSearch}.${rawBody}` — METHOD upper-case,
  the path plus `?query` if there is one, and the exact body text (`""` for a GET).
  The path ends in a slash (`/api/internal/shop/orders/?filter=open`) because this
  site runs with `trailingSlash: true`: an unslashed path is a 308 to the slashed
  one, and the slashed one is what is checked. The exception is a last segment that
  looks like a file name, such as an email-keyed customer path, which has no slash.
  `signInternalRequest` in `src/lib/internalApi.ts` is the reference implementation.

Unset or too-short secret: 503. Missing, stale or wrong signature: 401. Rotate it by
changing both apps; there is no second slot.

---

---

## Vercel

The app has a server (`next build` / `next start`), so this is a standard
Next.js deployment. The security headers and cache policy above ship from
`headers()` in `next.config.mjs` — one source for every host, Vercel included.
`vercel.json` holds only cron jobs: `/api/opening` re-renders the storefront
at the start of Glendale's opening day and at its 6 PM doors (2026-10-30), so
the store opens on the site with no deploy. The route does nothing outside
those moments and checks `CRON_SECRET` when one is set. If it ever misses,
Admin → Settings → Save re-renders every storefront page the same way. `img-src` in that CSP also allows Vercel
Blob (`https://*.public.blob.vercel-storage.com`), where product photos live.
The same `headers()` sends `X-Robots-Tag: noindex, nofollow` on any
`*.vercel.app` host, so the Vercel address never gets indexed as a second copy
of the site.

Vercel Web Analytics (`<Analytics />` from `@vercel/analytics/next` in
`src/app/(site)/layout.tsx`) runs next to GA4. It only records once
**Analytics** is enabled on the project in the Vercel dashboard; its script and
beacons are same-origin (`/_vercel/insights/*`), so the CSP needs no change.

### Pointing chrisneddys.com at Vercel (GoDaddy)

Every canonical tag, the sitemap, robots, structured data, `/llms.txt`, the
Stripe return links and the emailed links already use
`https://www.chrisneddys.com` (`brand.siteUrl`, `src/data/brand.ts`). That is
also the host the old site is indexed under, so **www stays the primary
domain** and the apex redirects to it.

1. **Vercel → project → Settings → Domains.** Add `www.chrisneddys.com` and
   `chrisneddys.com`. Make **www the primary**, and set `chrisneddys.com` to
   _Redirect to_ `www.chrisneddys.com` (308/301). Vercel's own suggestion when
   you add the apex is the reverse (www → apex) — do not accept that one, or
   every canonical tag points at a URL that redirects.
2. **GoDaddy → the domain → DNS.** Enter the records the Domains panel shows.
   Normally that is an `A` record for `@` and a `CNAME` for `www`; Vercel now
   shows a project-specific value (for example `…vercel-dns-0xx.com`) rather
   than the old `76.76.21.21` / `cname.vercel-dns.com`, so copy what it says.
   Delete the old `A`/`CNAME` records for `@` and `www` (they point at the old
   CloudFront host). **Leave every `MX` and `TXT` record alone** — that is the
   `chris@chrisneddys.com` mailbox.
3. Vercel issues the certificates itself once DNS resolves.

Do not also add a host redirect in `next.config.mjs`: if Vercel's primary ever
got flipped, the two would redirect into each other.

### After the switch

```sh
# apex -> www, path kept
curl -sI https://chrisneddys.com/menu/            | grep -iE '^(HTTP|location)'
#   HTTP/2 308 … location: https://www.chrisneddys.com/menu/

# no trailing slash -> trailing slash (next.config.mjs `trailingSlash: true`)
curl -sI https://www.chrisneddys.com/menu         | grep -iE '^(HTTP|location)'
#   HTTP/2 308 … location: /menu/

# unknown path -> a real 404
curl -s -o /dev/null -w "%{http_code}\n" https://www.chrisneddys.com/does-not-exist/
#   404

# the security headers are on HTML, and www is indexable
curl -sI https://www.chrisneddys.com/ | grep -iE 'strict-transport|content-security|x-robots'
#   strict-transport-security and content-security-policy; no x-robots-tag
```

Then, in order: sign in again at `https://www.chrisneddys.com/admin` (a
session from the `.vercel.app` address does not carry over, and passkeys only
work on www); remove `SITE_ORIGIN` from Production if it was ever set to the
Vercel address; point the Stripe webhook at
`https://www.chrisneddys.com/api/stripe/webhook` (see **Payments**); and work
through **Launch checklist** below.

The sections from here to **Analytics before launch** describe other hosts
(including the S3 + CloudFront setup the old site ran on). None of them apply
on Vercel.

## Netlify / Cloudflare Pages

`public/_redirects` and `public/_headers` are **in the repo** and are copied into
`out/` by the build, so this path needs no config written by hand — check that
both came through (`ls out/_headers out/_redirects`) and that the host is
actually reading them. Neither file does anything on S3 + CloudFront; they are
inert there, which is why they can live in `public/` unconditionally.

Both are commented at the top. `_headers` carries the cache rules from the table
above _and_ the six security headers, because on this host the two are set in the
same place.

## S3 + CloudFront

This is what the previous site ran on, so it is the likely path.

- Serve `out/` from a **private** bucket behind an Origin Access Control, with
  S3 **static-website hosting turned off**. It matters: the bucket serving
  `chrisneddys.com` today has website hosting on with redirect rules, and those
  rules answer `https://chrisneddys.com/contact` with a `302` to
  `/chrisneddys/deployment_20260312131414/contact/` — a dead URL that also
  publishes the deployment key prefix to anyone with `curl`. Delete the routing
  rules and switch the origin to the REST endpoint (`…s3.us-east-1.amazonaws.com`,
  not `…s3-website-…`) so CloudFront, and only CloudFront, decides what a URL
  means.
- Both `chrisneddys.com` and `www.chrisneddys.com` must be alternate domain
  names on the distribution, with a certificate covering both, or the apex never
  reaches the function that redirects it.
- Set the two cache behaviours from the table above: one for `/_next/static/*`
  with a long TTL, the default behaviour short.
- **Invalidate `/*` on every deploy**, or the old HTML is served from cache.

### Response-headers policy

The six headers from **Security headers** above are attached here, not in the
viewer-request function — a CloudFront _function_ cannot add headers to a
response it did not generate, and the 301s it does generate are not the
responses that need them.

Create one **response headers policy** (CloudFront → Policies → Response
headers) and attach it to **both** cache behaviours, the default and
`/_next/static/*`. A policy attached to one does not apply to the other, and the
HTML is the half that matters.

Most of it is fill-in-the-blanks in the console's _Security headers_ panel:

| Console field             | Value                                                         |
| ------------------------- | ------------------------------------------------------------- |
| Strict-Transport-Security | `max-age=31536000`, include subdomains **on**, preload **on** |
| X-Content-Type-Options    | `nosniff` — tick "Override"                                   |
| Referrer-Policy           | `strict-origin-when-cross-origin`                             |
| X-Frame-Options           | `DENY`                                                        |
| Content-Security-Policy   | the one-line CSP from above                                   |

`Permissions-Policy` has no field in that panel — add it under **Custom
headers**, name `Permissions-Policy`, value
`camera=(), microphone=(), geolocation=(), interest-cohort=(), payment=(), usb=()`.

Or, as CLI:

```sh
aws cloudfront create-response-headers-policy \
  --response-headers-policy-config file://response-headers-policy.json
```

Tick **Override** on each one. Without it CloudFront defers to whatever the
origin sent, and S3 sends some of these as empty strings rather than not at all.

One interaction worth knowing before you turn on HSTS `preload`: it is a
commitment, and `includeSubDomains` covers every subdomain including any that
only speaks HTTP today. Check there is no such host before submitting the domain
to the preload list — the header alone is safe and reversible, the list is
neither.

### Viewer-request function

Every URL has exactly one correct spelling — `https://www.chrisneddys.com/menu/`
— and this function is what enforces it. Four rules, in this order:

1. Apex → www, **301**, path and query preserved.
2. `/menu` → **301** `/menu/`. Not a silent rewrite to `/menu/index.html`: a
   rewrite leaves both spellings answering 200 and duplicates all 19 pages.
3. `/menu/index.html` → **301** `/menu/`, for the same reason. `/index.html`
   → `/`.
4. Only then, `/menu/` → origin request for `/menu/index.html`.

The path is normalised _before_ the host is checked, so a request for
`http://chrisneddys.com/menu` costs one redirect rather than two.

Attach it to the default cache behaviour on **viewer request**, runtime
`cloudfront-js-2.0`:

```js
function handler(event) {
  var req = event.request;
  var canonical = "www.chrisneddys.com";
  var host = req.headers.host ? req.headers.host.value.toLowerCase() : "";
  var uri = req.uri;

  // ACME HTTP-01 challenges (cert issuance/renewal) live under this path and
  // must reach the origin exactly as requested — untouched by the host or
  // trailing-slash rules below, which would 301 the validator instead of
  // answering it.
  if (uri.indexOf("/.well-known/") === 0) return req;

  // --- normalise the path ------------------------------------------------
  var target = uri;

  if (target.slice(-11) === "/index.html") {
    // /menu/index.html -> /menu/ ; /index.html -> /
    target = target.slice(0, -10);
  } else if (target.slice(-1) !== "/" && target.lastIndexOf(".") <= target.lastIndexOf("/")) {
    // extensionless, so it is a page, not a file: /menu -> /menu/
    target += "/";
  }

  // --- one canonical URL -------------------------------------------------
  if (host !== canonical || target !== uri) {
    return {
      statusCode: 301,
      statusDescription: "Moved Permanently",
      headers: {
        location: { value: "https://" + canonical + target + querystring(req) },
        "cache-control": { value: "public, max-age=3600" },
      },
    };
  }

  // --- and only now, the rewrite ----------------------------------------
  if (target.slice(-1) === "/") req.uri = target + "index.html";

  return req;
}

/** Rebuilds ?a=1&b=2 from the request, so a redirect never drops UTM tags. */
function querystring(req) {
  var q = req.querystring;
  var parts = [];
  for (var key in q) {
    var v = q[key];
    if (v.multiValue) {
      for (var i = 0; i < v.multiValue.length; i++) {
        parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(v.multiValue[i].value));
      }
    } else if (v.value === "") {
      parts.push(encodeURIComponent(key));
    } else {
      parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(v.value));
    }
  }
  return parts.length ? "?" + parts.join("&") : "";
}
```

Anything that is not the canonical host lands in the same 301 — including the
`d111111abcdef8.cloudfront.net` domain, which otherwise gets indexed as a third
copy of the site.

### Custom error responses

A private bucket behind OAC answers a missing key with **403**, not 404, so both
have to be mapped. In the distribution's _Error pages_ tab, add two:

| HTTP error code | Response page path | HTTP response code | Error caching TTL |
| --------------- | ------------------ | ------------------ | ----------------- |
| 403             | `/404.html`        | **404**            | 60                |
| 404             | `/404.html`        | **404**            | 60                |

The response code has to be **404, not 200**. A 200 makes every typo a soft 404:
Google indexes the not-found page, reports "Submitted URL not found (soft 404)",
and the page itself is `noindex` — so it is neither found nor indexable, which is
the worst of both. `out/404.html` is emitted by the build; nothing else is needed.

### Verify

After the first deploy, before submitting anything to Search Console:

```sh
# apex -> www, path kept
curl -sI https://chrisneddys.com/menu/            | grep -iE '^(HTTP|location)'
#   HTTP/2 301 … location: https://www.chrisneddys.com/menu/

# extensionless -> trailing slash
curl -sI https://www.chrisneddys.com/menu         | grep -iE '^(HTTP|location)'
#   HTTP/2 301 … location: https://www.chrisneddys.com/menu/

# index.html -> directory
curl -sI https://www.chrisneddys.com/index.html   | grep -iE '^(HTTP|location)'
#   HTTP/2 301 … location: https://www.chrisneddys.com/

# a URL that does not exist is a 404, not a 200
curl -s -o /dev/null -w "%{http_code}\n" https://www.chrisneddys.com/does-not-exist/
#   404

# and the real page still answers directly
curl -s -o /dev/null -w "%{http_code}\n" https://www.chrisneddys.com/menu/
#   200
```

No `Location` header may contain `deployment_` anywhere in it. If one does, the
S3 website redirect rules are still live.

---

## Analytics before launch

The live site and repo use `G-9WECB13653` by default; `NEXT_PUBLIC_GA_ID`
overrides it. Confirm that the dashboard property being reviewed contains
this exact web stream. Create `GA4_API_SECRET` in that stream and set it only
on the server to report confirmed Stripe purchases when a buyer does not
return to the site. The thank-you page sends the same transaction ID as a
browser fallback; GA4 deduplicates purchases by transaction ID.

In the same property, GA4 Enhanced Measurement → "Page changes based on
browser history events" must stay **ON**. This site's `Analytics.tsx` never
calls `gtag('config', …)` again after the first load, so every client-side
route change is a `history.pushState` this setting is what turns into a
`page_view` — turn it off and every SPA navigation after the first stops
being counted.

In GA4, exclude `checkout.stripe.com` and `order.tryotter.com` from unwanted
referrals. Register the event-scoped custom dimensions `surface`, `location`,
`platform`, `topic`, `item_id`, `reason`, `missing_path` and `came_from` to use
them in standard reports. `location` is always a location's URL slug
(`van-nuys`), read from the Otter store ID or the store's own phone number in
the link when it has one (`src/lib/clickLocation.ts`). Mark `purchase`,
`generate_lead`, `notify_signup`, `order_click`, `call_click`,
`directions_click`, `delivery_click` and `catering_click` as key events (owner's
call, 2026-09-26): Otter cannot report where its orders came from or take a GA4
tag, so the order tap is the closest measure of a food sale the site has. The
names keep their `_click` suffix so nobody reads them as revenue. For completed
food orders, compare Otter's order totals with `order_click`.

Both 404 pages send `page_not_found` with `missing_path` and `came_from`, so
dead links (old addresses from the previous Fisherman site included) show up
in GA4 and can be redirected.

---

## Launch checklist

Ordered so that nothing is measured after the fact.

- [ ] Walk the site with `?ga_debug=1` and confirm `page_view` fires once per
      navigation, plus `order_click`, `delivery_click`, `catering_click`,
      `call_click`, `directions_click`, `menu_item_open`, `contact_submit`,
      `generate_lead` (for catering or partnership enquiries), and `notify_signup`.
- [ ] With a Stripe test payment, confirm one `purchase` per transaction ID,
      with matching item IDs from `view_item`, merchandise `value`, `shipping`,
      and `tax`. Check a buyer who closes Checkout without returning to the site.
- [ ] `pnpm check:links`, and open the two bot-blocked delivery URLs by hand.
- [ ] Run the `curl` checks in **Vercel → After the switch**: apex → www,
      `/menu` → `/menu/`, and an unknown path → `404`.
- [ ] `curl -sI https://www.chrisneddys.com/_next/static/...` → expect
      `immutable`.
- [ ] Ship the CSP as `Content-Security-Policy-Report-Only` first, walk the site
      (home, menu, an item sheet, contact, the shop bag, locations) with the
      console open, and only then rename the header. See **Security headers**.
- [ ] Confirm all six security headers come back on an **HTML** response, not
      just on `/_next/static/*`:
      `curl -sI https://www.chrisneddys.com/ | grep -iE 'strict-transport|content-security|x-content-type|referrer-policy|x-frame|permissions-policy'`
- [ ] Read `/privacy/` against what the site actually does before it goes out —
      it is written from the code, so a new form, a new analytics tool or a
      payment processor in the shop each make it wrong. Confirm the two business
      claims in it hold: that we do not sell personal information, and that
      `chris@chrisneddys.com` is where data requests should land.
- [ ] Verify **both** hosts in Search Console, submit
      `https://www.chrisneddys.com/sitemap.xml`.
- [ ] Google Rich Results Test against `/`, `/menu/`, `/order/` and
      `/locations/hollywood/` — expect Restaurant, Menu, FAQ and Breadcrumb.
- [ ] Google Business Profile: primary category _Hamburger restaurant_, exact
      late-night hours, menu URL `/menu/`, order URL the Otter storefront,
      20–30 photos. **Do not** create listings for Glendale or Van Nuys until
      they open — a premature listing is hard to undo.
- [ ] Once GBP is right, sweep Yelp, Grubhub, Tripadvisor and Apple Maps to the
      same hours. Several currently understate the closing time by an hour or two.
