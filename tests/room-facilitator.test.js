import test from 'node:test';
import assert from 'node:assert/strict';
import { facilitateRoomWithModel } from '../lib/room-facilitator.js';

test('the retired model facilitator fails closed regardless of legacy key', async () => {
  const previous = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  await assert.rejects(
    () => facilitateRoomWithModel({ topic: 'Machine ethics', messages: [] }),
    /retired/i
  );
  if (previous === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previous;
});
