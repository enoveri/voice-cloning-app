const { PGlite } = require("@electric-sql/pglite");
const fs = require("node:fs"),
  assert = require("node:assert/strict");
(async () => {
  const db = new PGlite();
  try {
    await db.exec(`create schema auth; create role authenticated; create role anon;
create function auth.uid() returns uuid language sql as $$select current_setting('app.actor',true)::uuid$$;
create table public.profiles(id uuid primary key,suspended boolean default false);
insert into profiles values('00000000-0000-0000-0000-000000000001',false), ('00000000-0000-0000-0000-000000000002',true);`);
    await db.exec(
      fs.readFileSync(
        "supabase/migrations/20270102180000_studio_free_limits.sql",
        "utf8",
      ),
    );
    const reserve = async (provider) =>
      (
        await db.query("select public.reserve_studio_request($1) as ok", [
          provider,
        ])
      ).rows[0].ok;
    await db.exec("set role anon");
    await assert.rejects(() => reserve("gemini"));
    await db.exec(
      "set role authenticated; set app.actor='00000000-0000-0000-0000-000000000001'",
    );
    assert.equal(await reserve("invalid"), false);
    assert.equal(await reserve("gemini"), true);
    assert.equal(await reserve("gemini"), false);
    assert.equal(await reserve("groq"), true);
    await assert.rejects(() => db.query("select * from studio_free_limits"));
    await db.exec(
      "reset role; update studio_free_limits set calls=12,last_used=now()-interval '3 seconds';set role authenticated",
    );
    assert.equal(await reserve("gemini"), false);
    await db.exec(
      "reset role;update studio_free_limits set used_on=used_on-1;set role authenticated",
    );
    assert.equal(await reserve("gemini"), true);
    await db.exec("set app.actor='00000000-0000-0000-0000-000000000002'");
    assert.equal(await reserve("groq"), false);
    console.log("Limits, privacy, UTC reset and account suspension verified");
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
