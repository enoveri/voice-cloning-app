// Run with Node after installing @electric-sql/pglite as a development dependency.
const { PGlite } = require("@electric-sql/pglite"),
  fs = require("fs");
(async () => {
  const db = new PGlite();
  await db.waitReady;
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema private;create schema voice_tools;
create function auth.uid() returns uuid language sql as $$select current_setting('app.actor',true)::uuid$$;
create table public.profiles(id uuid primary key,suspended boolean default false);
create table auth.users(id uuid primary key,email text);
create table public.voices(id uuid primary key,user_id uuid references profiles,relationship text,status text,consent_method text);
create table private.admins(user_id uuid primary key);
create table private.admin_log(admin_id uuid,target uuid,action text);
create function private.need_admin() returns void language plpgsql as $$begin if not exists(select from private.admins where user_id=auth.uid()) then raise exception 'Not an admin';end if;end$$;
grant usage on schema voice_tools to authenticated;
create table voice_tools.listings(id uuid primary key,voice uuid references voices,alias text,locale text,bio text);`);
  await db.exec(
    fs.readFileSync(
      "supabase/migrations/20261231060000_voice_licensing.sql",
      "utf8",
    ),
  );
  await db.exec(
    fs.readFileSync(
      "supabase/migrations/20261231061000_licence_placements.sql",
      "utf8",
    ),
  );
  await db.exec(`create schema storage;
 create table storage.buckets(id text,name text, public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant usage on schema storage,auth to authenticated;
 grant insert,select on storage.objects to authenticated;`);
  await db.exec(
    fs.readFileSync("supabase/migrations/20261231120000_business.sql", "utf8"),
  );
  console.log("schema ok");

  await db.exec(fs.readFileSync("tests/licensing.sql", "utf8"));
  await db.exec(fs.readFileSync("tests/business.sql", "utf8"));
  console.log("workflows ok");
  await db.close();
})().catch((e) => {
  console.error(e.message, e.where, e.detail, e.hint, e.position);
  process.exitCode = 1;
});
