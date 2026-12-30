import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readListing, buyEnabled, registerBuyPublic } from '../api/listings.js';
import { readPage } from '../api/shopPage.js';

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
