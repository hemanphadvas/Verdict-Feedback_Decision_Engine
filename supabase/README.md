# Supabase (Live workspace)

The Live workspace is an invite-only beta on one shared Supabase project.
Demo mode never touches it, except that `/api/score` keeps its rate-limit
counters in `scoring_log`.

## Set up a project

1. Create a Supabase project. Enable the `vector` extension (Database → Extensions).
2. Run the migrations in order in the SQL editor (or `supabase db push`):
   - `0001_scoring_log.sql` – rate limits / scoring log for `/api/score` and `/api/requests`
   - `0002_core_schema.sql` – profiles, customers, requests, request_events, kb_documents,
     kb_chunks (pgvector 768), vendor_allowlist, RLS on every table, realtime publication
   - `0003_seed_data.sql` – the 15 synthetic customers and 30 synthetic requests (source = seed)
   - `0004_kb_storage.sql` – private `kb-uploads` storage bucket + vendor-only policies
   - `0005_seed_kb.sql` – the 6 seed KB articles (source = seed); embeddings are filled in
     by the server on first use
3. Authentication → Providers → Google: enable it with the OAuth client from Google Cloud
   (the consent screen can stay in Testing mode; add invitees as test users there too).
   Authentication → URL configuration: add `https://<your-domain>/?live=1` to the redirect URLs.
4. In Vercel, set the environment variables listed in the top-level README.

## Invite people

```sql
-- a vendor (sees everything, changes status and tier)
insert into vendor_allowlist (email) values ('someone@example.com');

-- a customer: link an account row to the email they will sign in with
update customers set contact_email = 'buyer@example.com' where id = 'cust_04';
-- or a new customer account (tier defaults to 5)
insert into customers (name, contact_email) values ('Acme Corp', 'buyer@acme.example');
```

Anyone else who signs in with Google sees the "invite-only beta" screen and no data.

## Access model

| Table | anon | customer | vendor | service role (web/api only) |
|---|---|---|---|---|
| customers | – | own row | all; update `tier` | all |
| requests | – | own rows | all; update `status` | insert + score |
| request_events | – | own requests | all | all |
| kb_documents / kb_chunks | – | read | read | write (upload pipeline) |
| vendor_allowlist, scoring_log | – | – | – | all |

`tests/rls.test.ts` (in `web/`) applies every migration to a throwaway local
Postgres with a small Supabase shim and checks these rules, including that a
customer cannot read another customer's rows.
