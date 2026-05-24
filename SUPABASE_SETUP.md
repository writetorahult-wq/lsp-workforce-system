# Connect the app to a real Supabase project

1. Create a new project at https://app.supabase.com/. Note your project `URL` and `anon` public key.

2. Open the SQL editor in the Supabase dashboard and run the SQL in `supabase/setup.sql` to create tables.

3. Copy `.env.example` to `.env` in the repository root and replace the placeholders:

   VITE_SUPABASE_URL=https://<your-project>.supabase.co
   VITE_SUPABASE_ANON_KEY=<your-anon-public-key>

4. Install dependencies and run the dev server from the project root (use `pnpm`, `npm`, or `yarn` as appropriate):

```bash
pnpm install
pnpm dev
```

5. Open the app in your browser (usually http://localhost:5173) and sign in using Supabase auth or seed a user record in the `employees` table.

Notes:
- The app reads `import.meta.env.VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` via Vite. Ensure `.env` is at the project root where you run `pnpm dev`.
- If you prefer automated seeding, use the Supabase CLI or `psql` to run `supabase/setup.sql` against your database.
