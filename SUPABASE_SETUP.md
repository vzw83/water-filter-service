# Supabase setup for reviews and the owner admin

Clients do not create accounts. They can submit a name, a 1–10 rating, a comment, and an optional photo. Reviews remain pending until an admin approves them.

Without Supabase configuration, the form uses IndexedDB in the current browser for local testing. Those local records are not shared with other devices.

## 1. Create the Supabase project

Create a project at [supabase.com](https://supabase.com/). In **Project Settings → API**, copy the Project URL and the public publishable key (or legacy `anon` key). These values are safe to expose when the database policies below are applied. Never put a `service_role` or secret key in the website.

## 2. Create the database, client registry, photo bucket, and visit statistics

Open **SQL Editor** in the Supabase dashboard and run the files from `supabase/migrations/` in filename order:

1. `20261103000000_reviews_and_admin.sql`
2. `20261103001000_site_visits.sql`
3. `20261212000000_client_registry.sql`
4. `20261213000000_confirm_client_visits.sql`
5. `20261215000000_force_next_week.sql`
6. `20261216000000_record_service_results.sql`

The second migration adds the visit counter and admin-only statistics function. It counts one visit per browser tab session and does not store IP addresses. The third migration creates the admin-only client database and service schedule; it depends on the `is_admin()` function from the first migration. The fourth adds the appointment-confirmation flag used by the weekly schedule. The fifth adds a per-client flag in the registry to force the client into the next week's list; completing service clears the flag. The sixth adds saved recommendations for the next service and an admin-only function that records completed work, updates the recommendation, and clears the force-next-week flag together.

After deploying the site, manage clients at `/clients/admin`; the weekly due and overdue lists are at `/clients/admin/next-week`.

## 3. Configure local development

Copy `.env.example` to `.env.local`, replace both example values with your project values, then restart `npm run dev`.

Open `/reviews/admin`, choose **Создать аккаунт владельца**, and register using your email and a strong password. Confirm the email if Supabase asks you to.

## 4. Grant the first admin account

In the SQL Editor, run this query after replacing the address with the email used during registration:

```sql
insert into public.admin_users (user_id)
select id from auth.users where email = lower('owner@example.com')
on conflict do nothing;
```

Sign in at `/reviews/admin`. Only accounts listed in `public.admin_users` can read pending reviews or moderate them. Registration by itself never grants admin access.

After the owner account is ready, turn off public sign-ups in **Authentication → Settings** if you do not need to create more accounts. Client reviews do not use Supabase Auth.

## 5. Configure GitHub Pages

Add repository Actions secrets named `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, using the same Project URL and public key. The GitHub Pages workflow reads these during the static build.

In **Authentication → URL Configuration**, set the production **Site URL** to your GitHub Pages address, including the repository base path, for example `https://<owner>.github.io/water-filter-service/`. Add these exact paths to **Redirect URLs** (replace `<owner>` with your GitHub account or organization):

- `https://<owner>.github.io/water-filter-service/reviews/admin/` — email confirmation
- `https://<owner>.github.io/water-filter-service/reviews/admin/update-password/` — password recovery

For local development, also allow `http://localhost:3000/reviews/admin` and `http://localhost:3000/reviews/admin/update-password`. The recovery link should be opened in the same browser where the request was made.

The public key is included in the site bundle by design. Security comes from Row Level Security policies in the SQL migration, not from hiding that key.
