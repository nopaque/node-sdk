import { Nopaque } from '@nopaque/sdk';

// Saving an eval generates speech (billed, and counted against the monthly
// character cap); running it places a real, billed call. The `evals` feature
// must be enabled for the workspace.
const PHONE_NUMBER = process.env.TARGET_PHONE_NUMBER;
const VOICE_ID = process.env.VOICE_ID; // from client.testing.listVoices()
if (!PHONE_NUMBER || !VOICE_ID) throw new Error('set TARGET_PHONE_NUMBER and VOICE_ID');

const client = new Nopaque();

const saved = await client.evals.create({
  name: 'Balance check',
  phoneNumber: PHONE_NUMBER,
  voiceId: VOICE_ID,
  turns: [
    {
      gate: { expected: 'How can I help you today?' },
      say: "I'd like to check my balance.",
      assertions: { maxResponseLatencyMs: 2500 },
    },
    {
      gate: { expected: 'Please say your account number.', timeout: 20 },
      say: 'One two three four five six.',
    },
  ],
  finalGate: { expected: 'Your balance is' },
});
if (!saved.ready) {
  // Save it again (update with the same turns and `version`) to retry these.
  console.log('Turns without a clip:', saved.failedTurns);
  process.exit(1);
}

const { run } = await client.evals.run(saved.id);
console.log(`Started run ${run.id}; waiting for the verdict...`);

const settled = await client.evals.waitForRun(saved.id, run.id, {
  onUpdate: (r) => console.log(`  status=${r.status} verdict=${r.verdict.result}`),
});
console.log(`Verdict: ${settled.verdict.result}`);
if (settled.verdict.failedChecks[0]) {
  console.log('First failed check:', settled.verdict.failedChecks[0]);
}
