// Row Level Security, tested against the real migrations on a local Postgres
// with a minimal Supabase shim (tests/db/supabase-shim.sql). Requires
// TEST_DATABASE_URL; skipped otherwise. Run: npm run test:db
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DB_URL, asUser, freshDatabase } from './db/harness';

describe.skipIf(!DB_URL)('Row Level Security', () => {
  let db: Awaited<ReturnType<typeof freshDatabase>>;
  const ids: Record<string, string> = {};
  const claims = (who: string) => ({ sub: ids[who], email: `${who}@example.test`, role: 'authenticated' });

  beforeAll(async () => {
    db = await freshDatabase();
    const c = db.client;
    await c.query(`insert into vendor_allowlist (email) values ('vendor@example.test')`);
    // Invite two customers by email (seed customers cust_01 and cust_02).
    await c.query(`update customers set contact_email = 'alice@example.test' where id = 'cust_01'`);
    await c.query(`update customers set contact_email = 'bob@example.test' where id = 'cust_02'`);
    for (const who of ['vendor', 'alice', 'bob', 'mallory']) {
      const r = await c.query(`insert into auth.users (email) values ($1) returning id`, [`${who}@example.test`]);
      ids[who] = r.rows[0].id;
    }
  });
  afterAll(async () => {
    await db?.drop();
  });

  const q = async (who: string | null, sql: string, params: unknown[] = []) =>
    asUser(db.client, who ? claims(who) : null, async () => (await db.client.query(sql, params)).rows);

  it('links invited customers on sign-up and reports roles', async () => {
    expect((await q('alice', 'select * from claim_workspace_access()'))[0]).toMatchObject({ role: 'customer', customer_id: 'cust_01' });
    expect((await q('vendor', 'select * from claim_workspace_access()'))[0]).toMatchObject({ role: 'vendor' });
    expect((await q('mallory', 'select * from claim_workspace_access()'))[0]).toMatchObject({ role: 'none', customer_id: null });
  });

  it('a customer reads only their own customer row and requests', async () => {
    const custs = await q('alice', 'select id from customers');
    expect(custs.map((r) => r.id)).toEqual(['cust_01']);
    const reqs = await q('alice', 'select id, customer_id from requests');
    expect(reqs.length).toBeGreaterThan(0);
    expect(new Set(reqs.map((r) => r.customer_id))).toEqual(new Set(['cust_01']));
  });

  it("a customer cannot read another customer's rows, even by id", async () => {
    const bobReq = (await db.client.query(`select id from requests where customer_id = 'cust_02' limit 1`)).rows[0].id;
    expect(await q('alice', 'select * from requests where id = $1', [bobReq])).toEqual([]);
    expect(await q('alice', `select * from customers where id = 'cust_02'`)).toEqual([]);
    expect(await q('alice', 'select * from request_events where request_id = $1', [bobReq])).toEqual([]);
  });

  it('a customer cannot change status or tier, and cannot insert requests', async () => {
    const own = (await db.client.query(`select id from requests where customer_id = 'cust_01' limit 1`)).rows[0].id;
    const updated = await q('alice', `update requests set status = 'shipped' where id = $1 returning id`, [own]);
    expect(updated).toEqual([]);
    expect(await q('alice', `update customers set tier = 1 where id = 'cust_01' returning id`)).toEqual([]);
    await expect(q('alice', `insert into requests (customer_id, subject, description) values ('cust_01', 's', 'd')`)).rejects.toThrow(/permission denied/);
    await expect(q('alice', `update requests set value = 10 where id = $1`, [own])).rejects.toThrow(/permission denied/);
  });

  it('invited customers and vendors read the knowledge base (6 seed articles)', async () => {
    expect((await q('alice', 'select count(*)::int as n from kb_documents'))[0].n).toBe(6);
    expect((await q('vendor', 'select count(*)::int as n from kb_chunks'))[0].n).toBe(6);
    await expect(q('alice', `delete from kb_documents`)).rejects.toThrow(/permission denied/);
  });

  it('nobody but the service role reads the allowlist or the scoring log', async () => {
    await expect(q('alice', 'select * from vendor_allowlist')).rejects.toThrow(/permission denied/);
    await expect(q('vendor', 'select * from scoring_log')).rejects.toThrow(/permission denied/);
  });

  it('an uninvited Google account and anon see nothing', async () => {
    expect(await q('mallory', 'select id from requests')).toEqual([]);
    expect(await q('mallory', 'select id from customers')).toEqual([]);
    expect(await q('mallory', 'select id from kb_documents')).toEqual([]);
    await expect(q(null, 'select id from requests')).rejects.toThrow(/permission denied/);
  });

  it('a vendor reads everything and can change status and tier (only those columns)', async () => {
    const all = await q('vendor', 'select count(*)::int as n from requests');
    expect(all[0].n).toBe(30);
    const r = (await db.client.query(`select id from requests where customer_id = 'cust_02' limit 1`)).rows[0].id;
    await asUser(db.client, claims('vendor'), async () => {
      const u = await db.client.query(`update requests set status = 'planned' where id = $1 returning status`, [r]);
      expect(u.rows[0].status).toBe('planned');
      const ev = await db.client.query(`select actor from request_events where request_id = $1 and status = 'planned'`, [r]);
      expect(ev.rows[0].actor).toBe('Vendor');
      const t = await db.client.query(`update customers set tier = 3 where id = 'cust_02' returning tier`);
      expect(t.rows[0].tier).toBe(3);
    });
    await expect(q('vendor', `update requests set subject = 'x' where id = $1`, [r])).rejects.toThrow(/permission denied/);
  });

  it('a customer sees the vendor’s status change on their own request', async () => {
    const r = (await db.client.query(`select id from requests where customer_id = 'cust_01' and status = 'under_review' limit 1`)).rows[0].id;
    await db.client.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(claims('vendor'))]);
    await db.client.query(`update requests set status = 'shipped' where id = $1`, [r]);
    await db.client.query(`select set_config('request.jwt.claims', '', false)`);
    const rows = await q('alice', 'select status from requests where id = $1', [r]);
    expect(rows[0].status).toBe('shipped');
  });
});
