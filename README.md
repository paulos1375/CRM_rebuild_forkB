# CRM · Fork B

A passphrase-protected CRM prototype for sales, delivery and staffing. The app opens on the opportunity list with the current seller's opportunities selected. Use the profile menu to switch between the four demo sellers.

## Run locally

Use Node.js 24 and install dependencies with npm.

    npm ci
    npm run dev

The development server reads its server configuration from the ignored .env.local file. Open http://localhost:3000 and use the site passphrase as the password. The username can be crm.

Provide SUPABASE_URL and SUPABASE_SERVICE_KEY for the dedicated CRM database. SITE_PASSPHRASE is required. SUPABASE_DB_URL is for local migration commands. AKTA_API_KEY and LOGO_DEV_TOKEN enable the corresponding server-side integrations. AKTA_MONTHLY_CREDIT_LIMIT defaults to 95.

## Verification

    npm test
    npm run typecheck
    npm run build
    npx playwright install chromium
    npm run test:browser

The browser test uses a memory-backed workspace and a local AKTA fixture. It produces screenshots in the ignored screenshots directory.

The Supabase migrations live in supabase/migrations. The first authenticated request seeds a fresh workspace with fictional demo records. The project-start, proposal-review, lost-deal and RFP workflows run through the CRM's own process rules. Stage changes, process updates and their timeline entries are saved in a single revisioned database write.

GitHub feeds the Vercel deployment and SonarCloud automatic analysis. Production and Preview use server-only Vercel environment variables for the application.
