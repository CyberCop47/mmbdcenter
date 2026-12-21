This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

### Migrate existing uploads to Vercel Blob

Configure `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN` for the private store, and `BLOB_READ_WRITE_TOKEN_PUBLIC` for the public store in the local environment, then run `npm run migrate:blob` before deploying. The migration uploads existing vehicle images and report evidence, verifies their Blob responses, and updates the database only after verification succeeds.

Vehicle media uses the public store. Report evidence uses the private store and is served only to authorized users through the app's authenticated report-file route.

### Sold-vehicle retention

The database stores `soldAt` when a vehicle is marked sold and clears it when the vehicle is relisted. Sold vehicles become eligible for permanent deletion after seven days. The authenticated endpoint `GET /api/cron/prune-sold-vehicles` performs the cleanup when called with `Authorization: Bearer $CRON_SECRET`. Configure `CRON_SECRET` on the app and have the VPS scheduler call this endpoint (for example, every minute). No Vercel Cron schedule is configured; automatic cleanup will not run until a scheduler calls the endpoint.

Vehicles hidden for review (`isRemoved`) or with a pending report are not automatically deleted. After a report is resolved, a sold vehicle is eligible if its original `soldAt` is already at least seven days old. Manual deletion is immediate and leaves only a minimal audit summary with the brand, model, chassis number, owner phone, and showroom.

### Website settings and vehicle modes

Administrators can change the site name, logo, public price and mileage bounds, and available vehicle modes in **Dashboard → Website settings**. Public range controls and vehicle create/edit validation use the configured bounds. A vehicle has one mode; removing a mode marks its vehicles `UNSPECIFIED` and hides them from public inventory without changing their visibility preference or creation order. Owners can restore a vehicle by choosing an available mode in the edit form.
