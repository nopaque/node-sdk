import { describe, it, expect } from 'vitest';
import { Nopaque } from '../../src/index.js';

// Places a real, billed call. Skipped unless both the key and the number to
// call are set, so the nightly smoke (which sets only NOPAQUE_API_KEY) never
// runs it. Needs the `evals` feature on for the key's workspace and a key with
// `testing:write`.
const apiKey = process.env.NOPAQUE_API_KEY;
const phoneNumber = process.env.NOPAQUE_EVAL_PHONE_NUMBER;

describe.skipIf(!apiKey || !phoneNumber)('evals (live dev API, places a call)', () => {
  it('create, get, run, wait for the verdict, delete', async () => {
    const voiceId = process.env.NOPAQUE_EVAL_VOICE_ID;
    const gate = process.env.NOPAQUE_EVAL_GATE;
    const finalGate = process.env.NOPAQUE_EVAL_FINAL_GATE;
    if (!voiceId || !gate || !finalGate) {
      throw new Error('set NOPAQUE_EVAL_VOICE_ID, NOPAQUE_EVAL_GATE and NOPAQUE_EVAL_FINAL_GATE');
    }

    const client = new Nopaque();
    const saved = await client.evals.create({
      name: `sdk-integration-${Date.now()}`,
      phoneNumber: phoneNumber as string,
      voiceId,
      turns: [{ gate: { expected: gate }, say: 'Hello, I would like some help please.' }],
      finalGate: { expected: finalGate },
    });
    try {
      expect(saved.failedTurns).toEqual([]);
      expect(saved.ready).toBe(true);

      const got = await client.evals.get(saved.id);
      expect(got.id).toBe(saved.id);

      const { run } = await client.evals.run(saved.id);
      const settled = await client.evals.waitForRun(saved.id, run.id, { timeout: 600_000 });
      expect(settled.verdict.result).not.toBe('PENDING');
      expect(settled.verdict.result).not.toBe('ERROR');
    } finally {
      await client.evals.delete(saved.id);
    }
  }, 660_000);
});
