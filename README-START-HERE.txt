# A&T — Hiring Services

## Setup & Deployment Steps

1. **Add Product Images (`product-images/`):** Place all 20 product photographs inside `./product-images/` using lowercase hyphenated filenames matching the 20-item catalogue (for example `product-images/table-runners.jpg`).
2. **Supabase Project & Owner Account:**
   - Create a project in Supabase and disable public sign-ups.
   - Create your owner account under **Authentication → Users** using your owner email.
   - Update `window.AT_OWNER_EMAIL` in `config.js` and `public.is_at_owner()` in `supabase/migrations/0001_initial_schema.sql` to match your owner email.
   - Run `supabase/migrations/0001_initial_schema.sql` in the SQL Editor.
3. **Server Secrets & Edge Functions:**
   - Set server secrets using the Supabase CLI (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_NOTIFICATION_EMAIL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`). Never put secrets in `config.js` or `index.html`.
   - Deploy `submit-public-request` and `send-customer-message` via `supabase functions deploy`.
4. **GitHub & TrebEdit:** Push the project folder to GitHub or edit `index.html` directly on mobile in TrebEdit while keeping relative `./product-images/...` and `./config.js` paths intact.