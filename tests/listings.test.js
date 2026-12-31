import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readListing, buyEnabled, registerBuyPublic, registerBuyAdmin, readPrice, readPage, previewPage } from '../api/shopPage.js';

const good = { name: 'Used fridge', price: 350000, place: 'Ntinda', seller: 'Sam', phone: '0772 123456' };

test('a listing needs a name, price, place, seller and Ugandan number', () => {
  assert.equal(readListing(good).listing.phone, '256772123456');
  for (const [key, value] of [['name', 'x'], ['price', 0], ['price', 'abc'], ['place', ' '], ['seller', ''], ['phone', '123']]) {
    assert.ok(readListing({ ...good, [key]: value }).error, `${key}=${value}`);
  }
});

test('a shop is on BOSS Buy only if its owner said so', () => {
  assert.equal(readPage('{"on":true}').buy, false);
  assert.equal(readPage('{"on":true,"buy":true}').buy, true);
});

test('BOSS Buy is closed unless the server switches it on', async () => {
  const before = process.env.BUY_ENABLED;
  delete process.env.BUY_ENABLED;
  assert.equal(buyEnabled(), false);
  const routes = {};
  const app = { get: (p, h) => { routes[`GET ${p}`] = h; }, post: (p, h) => { routes[`POST ${p}`] = h; } };
  const none = () => { throw new Error('the database must not be touched'); };
  registerBuyPublic(app, { mainSql: none, asHandler: (h) => h, shopItems: none });
  for (const handler of Object.values(routes)) {
    let status = 0;
    await handler({ params: {}, body: {} }, { status: (s) => { status = s; return { json() {} }; } });
    assert.equal(status, 404);
  }
  if (before !== undefined) process.env.BUY_ENABLED = before;
});

test('an unknown category or condition is not stored', () => {
  const { listing } = readListing({ ...good, category: 'weapons', condition: 'stolen', negotiable: 'yes' });
  assert.deepEqual([listing.category, listing.condition, listing.negotiable], ['other', '', false]);
});

test('a link preview cannot carry markup from a seller', () => {
  const page = previewPage({ title: '"><script>alert(1)</script>', text: 'x', image: 'https://a.test/p', url: 'https://a.test' });
  assert.ok(!page.includes('<script>'));
});

test('a changed price follows the same rules as a new one', () => {
  assert.equal(readPrice('120000'), 120000);
  for (const bad of ['', 'abc', 0, 99, -5, 1e11, Infinity, undefined]) assert.equal(readPrice(bad), 0, String(bad));
});

test('nothing is approved until the seller’s number is checked', async () => {
  const before = process.env.BUY_ENABLED;
  process.env.BUY_ENABLED = '1';
  const routes = {}, ran = [];
  const app = { get() {}, post: (p, _guard, h) => { routes[p] = h; } };
  const mainSql = async (parts) => { ran.push(parts.join('?')); return [{ id: 'a' }]; };
  registerBuyAdmin(app, { mainSql, asHandler: (h) => h, requireSuperAdmin: null });
  const decide = async (body) => {
    let status = 200;
    const res = { status: (s) => { status = s; return res; }, json() {} };
    await routes['/api/admin/listings/:id']({ params: { id: 'a' }, body }, res);
    return status;
  };
  assert.equal(await decide({ status: 'approved' }), 400);
  assert.equal(await decide({ status: 'approved', phoneOk: 'yes' }), 400);
  assert.ok(!ran.some((q) => q.startsWith('UPDATE')));
  assert.equal(await decide({ status: 'approved', phoneOk: true }), 200);
  assert.equal(await decide({ status: 'rejected' }), 200);
  if (before === undefined) delete process.env.BUY_ENABLED; else process.env.BUY_ENABLED = before;
});

test('the admin can post for a seller only after talking to them', async () => {
  const before = process.env.BUY_ENABLED;
  process.env.BUY_ENABLED = '1';
  const routes = {}, saved = [];
  const app = { get() {}, post: (p, _guard, h) => { routes[p] = h; } };
  const mainSql = async (parts, ...values) => { if (parts[0].startsWith('INSERT INTO listings ')) saved.push(values); return []; };
  registerBuyAdmin(app, { mainSql, asHandler: (h) => h, requireSuperAdmin: null, renderPhoto: async (b) => b });
  const put = async (body) => {
    const out = { status: 200 };
    const res = { status: (s) => { out.status = s; return res; }, json: (b) => { out.body = b; } };
    await routes['/api/admin/listings']({ params: {}, body }, res);
    return out;
  };
  const item = { ...good, photos: ['data:image/jpeg;base64,aGk='] };
  assert.equal((await put(item)).status, 400);
  assert.equal((await put({ ...item, phoneOk: true, photos: [] })).body.field, 'photos');
  assert.equal(saved.length, 0);
  const made = await put({ ...item, phoneOk: true });
  assert.equal(made.status, 201);
  assert.equal(made.body.phone, '256772123456');
  assert.ok(saved[0].includes('approved') && saved[0].includes(true));
  assert.ok(!saved[0].includes(made.body.key), 'only the hash of the key is kept');
  if (before === undefined) delete process.env.BUY_ENABLED; else process.env.BUY_ENABLED = before;
});
