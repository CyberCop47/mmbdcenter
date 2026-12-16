# Nitrous Auto project handoff

## What this project is

Nitrous Auto is an internal dealership-management web app with authenticated
vehicle inventory and admin tools. Keep backend behavior and data contracts
independent of the current page styling.

## Stack and commands

- Next.js 16.4.6 App Router, React 19.3, TypeScript (strict), Tailwind CSS 4.
- Prisma ORM 7.10 with PostgreSQL and the `@prisma/adapter-pg` driver adapter.
- `bcryptjs` hashes account passwords.
- Biome is the configured formatter/linter.

```powershell
npm install
npm run dev
npm run lint
npx tsc --noEmit
npm run build
```

Set `DATABASE_URL` to the PostgreSQL connection string before starting the app
or running Prisma commands. `prisma7.config.ts` loads `.env` using
`dotenv/config`; Prisma 7 reads its datasource URL from this config. Login
sessions are opaque random tokens stored as hashes in the database. Set
`ACTIVATION_CODE_ENCRYPTION_KEY` to a base64-encoded random 32-byte key so
authorized administrators can reveal issued activation codes until they expire.
Keep this key stable and secret; losing it means pending codes must be reissued.

Do not commit `.env` or paste secret values into handoff notes. After changing
`prisma/schema.prisma`, validate and generate the client, then create and review
a migration:

```powershell
npx prisma validate --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
npx prisma migrate dev --name <short_migration_name> --create-only --config prisma7.config.ts
```

Apply reviewed migrations to the configured database with
`npx prisma migrate deploy --config prisma7.config.ts`. Avoid `migrate dev`
against a production database; it may request a reset when it detects drift.
The auth hardening migration expires any existing device sessions immediately,
so existing users must log in again once.

`src/generated/prisma` is generated and git-ignored; regenerate it after schema
changes. There is no test script/test suite configured yet.

## Source map

- `src/app/(auth)/login/page.tsx`, `activate/page.tsx`, `forget/page.tsx`:
  phone/password login, first-time account activation, and manual password-reset
  instructions.
- `src/app/api/auth/login/route.ts`, `activate/route.ts`: auth API handlers.
- `src/app/api/auth/logout/route.ts`: revokes the current device session.
- `src/app/api/admin/whitelist/route.ts`: admin-only authorized-account listing
  and phone/dealership provisioning with one-time activation-code issuance and
  optional code reveal for authorized admins.
- `src/app/api/admin/users/[id]/route.ts`: admin-only member profile and role
  updates, soft deletion/restoration, permanent deletion with a phone-number
  tombstone, and session revocation.
- `src/app/api/vehicles/route.ts`: authenticated vehicle creation, including
  unique chassis-number validation, showroom assignment, and vehicle/auction
  sheet image uploads.
- `src/app/dashboard/`: protected dashboard overview, shared navigation, vehicle
  management, and admin user management page.
- `src/components/homepage/vehicle-inventory.tsx` and `vehicle-list.tsx`:
  homepage filters, vehicle cards/table, and vehicle details.
- `src/components/dashboard/vehicle-management-panel.tsx` and
  `vehicle-image-upload.tsx`: vehicle creation, image paste/cropping, search,
  and admin showroom filtering. Vehicle creation uses a details/photos step
  followed by a required auction-sheet step.
- `src/app/settings/page.tsx`, `src/components/settings/user-settings-form.tsx`:
  signed-in account settings for changing the user's name and password.
- `src/app/api/user/settings/route.ts`: authenticated settings updates; password
  changes require the current password and store a bcrypt hash.
- `src/components/universal/header.tsx`: shared navigation, account menu, and
  sign-out control.
- `src/app/page.tsx`: authenticated home page with vehicle inventory.
- `src/proxy.ts`: Next.js 16 Proxy for optimistic route gating. It is not the
  authorization boundary; server components and future API handlers must
  validate the database-backed session and user permissions themselves.
- `src/lib/prisma.ts`: singleton Prisma client using the PostgreSQL adapter.
- `src/lib/session.ts`: opaque-token generation, hashing, and database session
  verification.
- `src/lib/session-config.ts`: cookie names, browser-cookie lifetime, and the
  absolute server-side session lifetime.
- `prisma/schema.prisma`: current data model; migrations live under
  `prisma/migrations/`.
- `src/app/globals.css` and the page-level Tailwind classes: current test UI.

`src/app/admin` and `filter` currently only contain pass-through layouts; there
is no automated password-reset API. The whitelist API exists, but the admin
account itself must be bootstrapped through a trusted
database-admin process; there is no public admin-registration path.

## Required account lifecycle

Activation is **not public self-registration**:

1. A person meets an administrator in person and is verified.
2. An authenticated `ADMIN` uses `GET /api/admin/whitelist` to review accounts
   or `POST /api/admin/whitelist` with `{ phone, dealership }` to provision a
   pending `STAFF` account. The API returns a random activation code and stores
   its SHA-256 hash plus authenticated ciphertext. The code expires after 24
   hours; reissuing a code invalidates the previous one. Admins can reveal valid
   activation links through the protected dashboard while they remain valid.
   Each link carries the phone and one-time code in the URL fragment; the
   activation page fills those fields and immediately removes the fragment
   from browser history. Give links directly to verified people in person.
3. The person visits `/activate`, enters the phone, activation code, name, and
   password. Activation accepts `{ phone, activationCode, name, password }`,
   verifies the stored code hash and expiry, then atomically consumes the code
   while saving the name and bcrypt-hashed password. Passwords must be at least
   8 characters and no more than 72 UTF-8 bytes.
4. Login is phone + password at `POST /api/auth/login`. It only succeeds for
   activated and enabled accounts. A 256-bit random opaque session token is
   stored as a hash in `DeviceSession`; only its matching browser-device cookie
   can use it. Logging in again from the same browser profile rotates and
   invalidates its prior token. Other browser profiles can have their own
   sessions.
5. Password resets are manual: the user must contact an administrator in
   person. There is no automated reset flow or public user creation flow.
6. Signed-in users can change their name or update their password at
   `/settings`. Password changes require the current password; new passwords
   must be at least 8 characters and no more than 72 UTF-8 bytes.
7. Activated staff can add and browse vehicle listings; each listing uses the
   uploader's assigned showroom, requires vehicle photos and at least one
   auction-sheet image, and stores originals alongside crops by default.
   Administrators can see all listings and filter them by showroom. The
   homepage supports vehicle search, price/mileage/hybrid filters, card and
   horizontally draggable list views, and vehicle/auction-sheet details. A
   chassis number is unique across listings.
   `/dashboard` shows the current listing count; sold totals remain unavailable
   until a sale workflow exists. Administrators also get `/dashboard/users`,
   where they can provision members, search by username or phone, filter by
   showroom, edit account fields, reveal unexpired activation codes in a popup,
   and delete or restore accounts. Deletion requires a reason, preserves the
   account record, and revokes all sessions. Permanent deletion is limited to
   already-deleted accounts and retains only a unique phone tombstone, deletion
   reason, and deletion date to prevent re-registration. Attempting to add either
   kind of deleted number asks for explicit admin confirmation. “Add anyway”
   creates a fresh pending account: it clears the old profile name, username,
   and password for a soft-deleted record, or removes the tombstone before
   creating a new record.

Each database-backed device session expires absolutely after 30 days and is
revoked by logout or by a new login in the same browser profile. The separate
device-identity cookie is renewed on protected requests and uses a 400-day
maximum lifetime. This identifies a browser profile, not physical hardware:
copying all browser data can copy the device identity and session cookie too.

Phone matching is an exact database match after trimming whitespace; provision
and activate numbers in the same format (including country code if used).
Name is required during activation and limited to 100 characters. The nullable
`username` column remains in the schema for compatibility with the earlier
prototype but is no longer collected or used for login.

For local provisioning, use Prisma Studio (`npx prisma studio`) or another
trusted database-admin method; do not expose an unauthenticated public
whitelist endpoint. Bootstrap the first `ADMIN` out of band using a trusted
database-admin process; never add a public endpoint for creating or elevating
administrators. The admin API returns activation codes only to an authenticated
administrator and marks the response `Cache-Control: no-store`.

For a one-time first-admin bootstrap, use a trusted workstation/terminal to
generate a code and hash:

```powershell
node -e "const c=require('node:crypto'); const code=c.randomBytes(32).toString('base64url'); console.log(JSON.stringify({code, hash:c.createHash('sha256').update(code).digest('hex')}))"
```

In Prisma Studio, create a pending `User` with the verified `phone`,
`dealership`, `role: ADMIN`, `isActivated: false`, `passwordHash: null`, the
printed hash as `activationCodeHash`, and an `activationExpiresAt` within 24
hours. Give the printed code only to the administrator who will activate this
account at `/activate`, then have them log in. Do not save or share the code.
Normal account provisioning must use the authenticated admin API; never use
this bootstrap procedure for routine staff accounts.

## Important implementation notes / follow-up

- Public auth pages and login, activation, logout, admin whitelist, and user
  settings API
  paths must bypass `src/proxy.ts`. Otherwise unauthenticated API requests are
  redirected to `/login` before their Route Handlers can run.
- The database-backed session must be checked together with the device cookie.
  Any future protected route or API must verify the database session and
  perform role/ownership authorization at its data boundary. Proxy presence
  checks alone are not authorization.
- `getCurrentUser()` calls Next.js `connection()` before accessing cookies,
  session data, and the database so routes that use it defer unstable session
  time checks to request time under Cache Components.
- Vehicle images are currently written to `public/uploads/vehicles/` and are
  served publicly. On the VPS, preserve and back up that directory across
  deployments with persistent storage; this local-disk approach is not suitable
  for ephemeral or multi-instance hosting. Use object storage/CDN before moving
  to that kind of deployment. The auth proxy excludes `/uploads/` because these
  image URLs are public listing assets and must not redirect Next's image loader
  to the login page.
- Images can be pasted directly into an upload area or cropped freely before
  upload. Upload validation recognizes common raster formats including PNG,
  JPEG, WebP, GIF, BMP, TIFF, ICO, AVIF, HEIC/HEIF, JPEG 2000, and JPEG XL;
  actual preview/cropping support depends on the browser's image decoder.
  SVG uploads are rasterized to WebP before being stored.
  Crops are stored as WebP and displayed; when an image is cropped, its original
  is retained in the corresponding original-image array for later editing.
  New uploads align original arrays by index with their display-image arrays;
  an uncropped image reuses its display path. The first vehicle image is the
  listing's main image; selecting another main image moves it to the first
  position. Vehicle listings allow up to 20 photos, and auction sheets allow up
  to 10 pages.
- The vehicle inventory, showroom, and auction-sheet migrations are applied to
  the configured database. Check `prisma migrate status` before deployment.
- The initial migration created `role` as `TEXT DEFAULT 'staff'`, while the
  Prisma schema uses the `Role` enum (`ADMIN`, `STAFF`). The follow-up
  `convert_role_text_to_enum` migration maps existing lowercase `admin`/`staff`
  values to the enum and aborts if other role values exist. Generated Prisma
  code is ignored; regenerate after schema changes. Do not reset or force-push
  the database to resolve schema differences.
- There is no built-in login rate limiter, password-reset endpoint, or admin UI
  yet; protect deployments with appropriate infrastructure controls and build
  those features before broad production use.
