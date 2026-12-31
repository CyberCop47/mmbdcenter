# Caralog

Vehicle inventory and dealership management built with Next.js, Prisma, and PostgreSQL.

## Local development

1. Copy `.env.example` to `.env` and configure `DATABASE_URL` and `ACTIVATION_CODE_ENCRYPTION_KEY`.
2. Install dependencies with `npm install`.
3. Generate the Prisma client and apply migrations with `npx prisma generate --config prisma7.config.ts` and `npx prisma migrate deploy --config prisma7.config.ts`.
4. Start the app with `npm run dev`.

The local media directory defaults to `data/car-images/originals`. In development, `/api/media/<filename>` serves files from that directory directly. Production expects the app and Caddy to share the same originals directory.

## VPS deployment

1. Clone the repository on the VPS, create a private `.env` from `.env.example`, and fill in the database and signing secrets. `.env` is gitignored; never commit it or use `NEXT_PUBLIC_` for secrets.
2. Ensure PostgreSQL is running and the database/user in `DATABASE_URL` exist. Create `/var/www/car-images/originals` and grant the Next.js service write access and Caddy read access.
3. Set `IMGPROXY_KEY`, `IMGPROXY_SALT`, and `IMGPROXY_ALLOWED_SOURCES` in the VPS `.env`. From the repository root, start imgproxy with `docker compose --env-file .env -f deploy/imgproxy/docker-compose.yml up -d`.
4. Configure Caddy using [Caddyfile.example](./deploy/Caddyfile.example) and make `DOMAIN=b2bcar.store` available to the Caddy service.
5. Install dependencies and apply the committed schema migrations:

   ```sh
   npm ci
   npx prisma migrate deploy --config prisma7.config.ts
   npm run build
   ```

6. If the VPS database has no admin account, set `INITIAL_ADMIN_PHONE` and a strong `INITIAL_ADMIN_PASSWORD` temporarily in `.env`, run `npm run db:create-admin`, then remove those temporary values.
7. Run `npm start` under a process manager bound to localhost:3000, behind Caddy.

The app stores generated filenames in PostgreSQL and writes uploaded originals to `CAR_IMAGE_STORAGE_DIR`. The browser requests `/api/media/<filename>`; production generates an HMAC-signed imgproxy URL on the server and redirects to it. Report PDFs are served from the originals path; images, including report evidence, are transformed by imgproxy.

Set these production values in `.env`:

```dotenv
CAR_IMAGE_STORAGE_DIR=/var/www/car-images/originals
IMGPROXY_BASE_URL=https://b2bcar.store/img
ORIGINALS_BASE_URL=https://b2bcar.store/originals
IMGPROXY_ALLOWED_SOURCES=b2bcar.store
DOMAIN=b2bcar.store
```

Generate separate random 64-character hexadecimal values for `IMGPROXY_KEY` and `IMGPROXY_SALT`, and configure the same values in the imgproxy container and the Next.js environment. The included Docker Compose file binds port 8080 to localhost only. Caddy exposes `/img/*` and `/originals/*` on the same HTTPS domain. Do not deploy with missing signing configuration; production image requests return an explicit configuration error rather than use unsigned imgproxy URLs. Signed URLs remain reusable and original media is public by design.

## Initial admin account

`npm run db:create-admin` reads `INITIAL_ADMIN_PHONE` and `INITIAL_ADMIN_PASSWORD` from the environment, hashes the password, and refuses to overwrite an existing phone number. Use a unique, strong password and remove the temporary values after creation.

## Inventory behavior

- Vehicle photos and auction sheets are required for new listings. Images are limited to 20 per vehicle; each uploaded file is limited to 10 MB.
- A private listing records whether the vehicle owner is the listing account or someone else. For another owner, showroom and phone are required. Publishing that listing transfers the vehicle to the publishing account and uses that account's showroom and phone.
- Private listings do not support sale actions.
- Sold vehicles are eligible for permanent deletion after seven days. The authenticated `GET /api/cron/prune-sold-vehicles` endpoint requires `Authorization: Bearer $CRON_SECRET`; configure a VPS scheduler to call it. Vehicles under review are not automatically deleted.
- The site name, search bounds, and available vehicle modes are editable in **Dashboard → Website settings**. The logo is served only from the local `public/logo.png` file.

Set a random `CRON_SECRET` in the app environment and configure a VPS scheduler to call the cleanup endpoint if sold-vehicle cleanup is required.
