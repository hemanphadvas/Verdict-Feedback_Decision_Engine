-- Private storage bucket for uploaded KB documents. Uploads and deletes go
-- through /api/kb with the service role; these policies additionally let an
-- allowlisted vendor read/manage objects directly. Customers and anon: no access.
insert into storage.buckets (id, name, public) values ('kb-uploads', 'kb-uploads', false)
on conflict (id) do nothing;

drop policy if exists "kb uploads: vendors read" on storage.objects;
drop policy if exists "kb uploads: vendors write" on storage.objects;
drop policy if exists "kb uploads: vendors delete" on storage.objects;

create policy "kb uploads: vendors read" on storage.objects for select to authenticated
  using (bucket_id = 'kb-uploads' and public.is_vendor());
create policy "kb uploads: vendors write" on storage.objects for insert to authenticated
  with check (bucket_id = 'kb-uploads' and public.is_vendor());
create policy "kb uploads: vendors delete" on storage.objects for delete to authenticated
  using (bucket_id = 'kb-uploads' and public.is_vendor());
