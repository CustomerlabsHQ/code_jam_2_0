import assert from 'node:assert/strict';
import { test } from 'node:test';
import { api, getTarget } from '../test-support/target.mjs';
import { startApp } from './helpers.ts';

const EVENT = {
  name: 'Friday Jazz Night',
  startsAt: '2027-03-12T19:30:00.000Z',
  capacity: 5,
  priceMinor: 2500,
  currency: 'INR',
};

test('getTarget starts this repository\'s server with test support on', async () => {
  delete process.env.BOXOFFICE_URL;
  const target = await getTarget();
  try {
    assert.match(target.baseUrl, /^http:\/\/127\.0\.0\.1:\d+$/);

    const created = await api(target.baseUrl, 'POST', '/api/organisers/org_a/events', {
      headers: { 'X-Organiser-Id': 'org_a' },
      body: EVENT,
    });
    assert.equal(created.status, 201);

    const ledger = await api(target.baseUrl, 'GET', '/_providers/payment/ledger');
    assert.deepEqual(ledger, { status: 200, body: { charges: [], refunds: [] } });
  } finally {
    await target.stop();
  }
  await assert.rejects(fetch(`${target.baseUrl}/api/events/evt_1`), 'the server is gone after stop()');
});

test('getTarget uses BOXOFFICE_URL when it is set and leaves that server running', async () => {
  const running = await startApp();
  process.env.BOXOFFICE_URL = `${running.baseUrl}/`;
  try {
    const target = await getTarget();
    assert.equal(target.baseUrl, running.baseUrl);
    await target.stop();

    const stillThere = await api(running.baseUrl, 'GET', '/api/events/evt_missing');
    assert.equal(stillThere.status, 404);
  } finally {
    delete process.env.BOXOFFICE_URL;
    await running.close();
  }
});
