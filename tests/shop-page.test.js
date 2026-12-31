import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicProduct, publicService, readPage, slugFor } from '../api/shopPage.js';

test('a shop page never carries stock or buying price', () => {
  const out = publicProduct({ id: 'p1', name: 'Pen', category: 'Shop', price: 500, cost: 300, stockqty: 9, variants: '[{"price":700},{"price":400}]', imageurl: '/uploads/s0123456789abcdef-x.jpg' }, 'mama-joy');
  assert.deepEqual(Object.keys(out).sort(), ['category', 'from', 'name', 'photo', 'price']);
  assert.equal(out.price, 400);
  assert.equal(out.from, true);
  // The upload's own address holds the shop id, so it is never handed out.
  assert.equal(out.photo, '/api/public/shop/mama-joy/photo/p1');
});

test('a shop address comes from its name', () => {
  assert.equal(slugFor("Mama Joy's Stationery!"), 'mama-joy-s-stationery');
  assert.equal(slugFor('??'), 'shop');
});

test('a shop page starts switched off', () => {
  assert.equal(readPage(undefined).on, false);
  assert.equal(readPage('rubbish').on, false);
  assert.equal(readPage('{"call":false}').call, false);
});

test('a shop service is cleaned before it is kept or shown', () => {
  const services = [
    { id: 'abc123', name: '  Sew   a uniform ', price: '35000', photo: '/uploads/x-1.jpg', cost: 9 },
    { id: 'abc123', name: 'Same id' }, { id: '../x', name: 'Bad id' }, { id: 'abc124', name: ' ' },
    { id: 'abc125', name: 'Repairs', price: -5, photo: 'https://evil.test/x.jpg' },
  ];
  const page = readPage(JSON.stringify({ services, about: 'a'.repeat(900) }));
  assert.deepEqual(page.services, [
    { id: 'abc123', name: 'Sew a uniform', price: 35000, photo: '/uploads/x-1.jpg' },
    { id: 'abc125', name: 'Repairs', price: 0, photo: '' },
  ]);
  assert.equal(page.about.length, 400);
  assert.deepEqual(readPage('{}').services, []);
  // Like a product, the upload's own address is never handed out.
  assert.equal(publicService(page.services[0], 'mama').photo, '/api/public/shop/mama/photo/service-abc123');
});
