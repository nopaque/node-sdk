import { describe, it, expect } from 'vitest';
import { ConflictError, Nopaque, PermissionError } from '../../src/index.js';
import type {
  CreateEvalRequest,
  EvalRunDetail,
  EvalRunSummary,
  EvalVerdictResult,
} from '../../src/index.js';
import { makeQueuedFetch } from '../helpers/mockFetch.js';

function client(fetch: typeof globalThis.fetch) {
  return new Nopaque({ apiKey: 'k', fetch, maxRetries: 0 });
}

const gate = { expected: 'How can I help?', threshold: 90, timeout: 30 };

const evalFixture = {
  id: 'ev_1',
  workspaceId: 'ws_1',
  name: 'Balance check',
  phoneNumber: '+447700900000',
  voiceId: 'Telnyx.NaturalHD.astra',
  turns: [
    {
      id: 't_1',
      gate,
      say: 'I want my balance',
      clip: { audioId: 'aud_1', hash: 'h1', durationSecs: 1.4 },
    },
  ],
  finalGate: { expected: 'Goodbye', threshold: 90, timeout: 30 },
  ready: true,
  version: 1,
  createdAt: '2026-11-28T10:00:00.000Z',
  updatedAt: '2026-11-28T10:00:00.000Z',
  createdBy: 'usr_1',
  updatedBy: 'usr_1',
};

const body: CreateEvalRequest = {
  name: 'Balance check',
  phoneNumber: '+447700900000',
  voiceId: 'Telnyx.NaturalHD.astra',
  turns: [{ gate: { expected: 'How can I help?' }, say: 'I want my balance' }],
  finalGate: { expected: 'Goodbye' },
};

function runSummary(id: string, result: EvalVerdictResult): EvalRunSummary {
  return {
    id,
    evalId: 'ev_1',
    evalName: 'Balance check',
    evalVersion: 1,
    runType: 'eval',
    status: result === 'PENDING' ? 'running' : 'completed',
    verdict: { result, failedChecks: [], judge: null, checkedAt: '2026-11-28T10:01:00.000Z' },
    startedAt: '2026-11-28T10:00:00.000Z',
    totalSteps: 2,
  };
}

function runDetail(result: EvalVerdictResult): EvalRunDetail {
  return {
    ...runSummary('run_1', result),
    turns: [],
    finalGate: { ...gate, outcome: 'not_reached' },
  };
}

describe('EvalsResource', () => {
  it('list GETs /testing/evals and returns {evals, count}', async () => {
    const summary = {
      id: 'ev_1', name: 'Balance check', phoneNumber: '+447700900000', voiceId: 'v',
      turnCount: 1, ready: true, hasFinalGate: true, version: 1, createdAt: '', updatedAt: '',
    };
    const { fetch, calls } = makeQueuedFetch([{ body: { evals: [summary], count: 1 } }]);
    const out = await client(fetch).evals.list();
    expect(calls[0].init.method).toBe('GET');
    expect(new URL(calls[0].url).pathname).toBe('/testing/evals');
    expect(out.count).toBe(1);
    expect(out.evals[0].hasFinalGate).toBe(true);
  });

  it('create POSTs the body to /testing/evals and returns the eval with failedTurns', async () => {
    const { fetch, calls } = makeQueuedFetch([{ status: 201, body: { ...evalFixture, failedTurns: [] } }]);
    const saved = await client(fetch).evals.create(body);
    expect(calls[0].init.method).toBe('POST');
    expect(new URL(calls[0].url).pathname).toBe('/testing/evals');
    expect(JSON.parse(calls[0].init.body as string)).toEqual(body);
    expect(saved.id).toBe('ev_1');
    expect(saved.failedTurns).toEqual([]);
  });

  it('get GETs /testing/evals/{id}, encoding the id', async () => {
    const { fetch, calls } = makeQueuedFetch([{ body: evalFixture }, { body: evalFixture }]);
    const c = client(fetch);
    const e = await c.evals.get('ev_1');
    expect(calls[0].init.method).toBe('GET');
    expect(new URL(calls[0].url).pathname).toBe('/testing/evals/ev_1');
    expect(e.turns[0].clip?.audioId).toBe('aud_1');

    await c.evals.get('a/b?c');
    expect(calls[1].url).toContain('/testing/evals/a%2Fb%3Fc');
  });

  it('update PUTs the whole eval with its version', async () => {
    const { fetch, calls } = makeQueuedFetch([{ body: { ...evalFixture, version: 2, failedTurns: [] } }]);
    const saved = await client(fetch).evals.update('ev_1', {
      ...body,
      version: 1,
      turns: [{ id: 't_1', gate: { expected: 'How can I help?' }, say: 'I want my balance' }],
    });
    expect(calls[0].init.method).toBe('PUT');
    expect(new URL(calls[0].url).pathname).toBe('/testing/evals/ev_1');
    const sent = JSON.parse(calls[0].init.body as string) as Record<string, unknown>;
    expect(sent.version).toBe(1);
    expect((sent.turns as Array<{ id: string }>)[0].id).toBe('t_1');
    expect(saved.version).toBe(2);
  });

  it('delete DELETEs /testing/evals/{id} and returns the result', async () => {
    const { fetch, calls } = makeQueuedFetch([{ body: { id: 'ev_1', deleted: true, clipsDeleted: 3 } }]);
    const out = await client(fetch).evals.delete('ev_1');
    expect(calls[0].init.method).toBe('DELETE');
    expect(new URL(calls[0].url).pathname).toBe('/testing/evals/ev_1');
    expect(out).toEqual({ id: 'ev_1', deleted: true, clipsDeleted: 3 });
  });

  it('run POSTs /testing/evals/{id}/runs with no body', async () => {
    const { fetch, calls } = makeQueuedFetch([
      { status: 202, body: { message: 'Eval run started', run: runSummary('run_1', 'PENDING') } },
    ]);
    const out = await client(fetch).evals.run('ev_1');
    expect(calls[0].init.method).toBe('POST');
    expect(new URL(calls[0].url).pathname).toBe('/testing/evals/ev_1/runs');
    expect(calls[0].init.body ?? undefined).toBeUndefined();
    expect(out.run.id).toBe('run_1');
    expect(out.run.verdict.result).toBe('PENDING');
  });

  it('listRuns follows nextCursor across two pages and sends limit', async () => {
    const { fetch, calls } = makeQueuedFetch([
      { body: { runs: [runSummary('run_1', 'PASS')], nextCursor: 'C2' } },
      { body: { runs: [runSummary('run_2', 'FAIL')] } },
    ]);
    const ids: string[] = [];
    for await (const r of client(fetch).evals.listRuns('ev_1', { limit: 10 })) ids.push(r.id);
    expect(ids).toEqual(['run_1', 'run_2']);
    expect(calls).toHaveLength(2);
    expect(new URL(calls[0].url).pathname).toBe('/testing/evals/ev_1/runs');
    expect(new URL(calls[0].url).searchParams.get('limit')).toBe('10');
    expect(new URL(calls[0].url).searchParams.get('cursor')).toBeNull();
    expect(new URL(calls[1].url).searchParams.get('cursor')).toBe('C2');
  });

  it('listRunsPage returns one page with nextCursor as nextToken', async () => {
    const { fetch, calls } = makeQueuedFetch([
      { body: { runs: [runSummary('run_3', 'PASS')], nextCursor: 'C3' } },
    ]);
    const page = await client(fetch).evals.listRunsPage('ev_1', { cursor: 'C2', limit: 5 });
    expect(page.items.map((r) => r.id)).toEqual(['run_3']);
    expect(page.nextToken).toBe('C3');
    const url = new URL(calls[0].url);
    expect(url.searchParams.get('cursor')).toBe('C2');
    expect(url.searchParams.get('limit')).toBe('5');
  });

  it('listRunsPage takes nextToken as the cursor and ends with a null nextToken', async () => {
    const { fetch, calls } = makeQueuedFetch([{ body: { runs: [] } }]);
    const page = await client(fetch).evals.listRunsPage('ev_1', { nextToken: 'C9' });
    expect(new URL(calls[0].url).searchParams.get('cursor')).toBe('C9');
    expect(new URL(calls[0].url).searchParams.get('nextToken')).toBeNull();
    expect(page.items).toEqual([]);
    expect(page.nextToken).toBeNull();
  });

  it('getRun GETs /testing/evals/{id}/runs/{runId}', async () => {
    const { fetch, calls } = makeQueuedFetch([{ body: runDetail('PASS') }]);
    const r = await client(fetch).evals.getRun('ev_1', 'run_1');
    expect(calls[0].init.method).toBe('GET');
    expect(new URL(calls[0].url).pathname).toBe('/testing/evals/ev_1/runs/run_1');
    expect(r.verdict.result).toBe('PASS');
  });

  it('waitForRun keeps polling on PENDING and stops on PASS', async () => {
    const { fetch, calls } = makeQueuedFetch([
      { body: runDetail('PENDING') },
      { body: runDetail('PENDING') },
      { body: runDetail('PASS') },
    ]);
    const seen: string[] = [];
    const r = await client(fetch).evals.waitForRun('ev_1', 'run_1', {
      pollInterval: 1,
      intervalCap: 1,
      onUpdate: (u) => seen.push(u.verdict.result),
    });
    expect(r.verdict.result).toBe('PASS');
    expect(seen).toEqual(['PENDING', 'PENDING', 'PASS']);
    expect(calls).toHaveLength(3);
    expect(new URL(calls[2].url).pathname).toBe('/testing/evals/ev_1/runs/run_1');
  });

  it('waitForRun settles on a completed status only once the verdict is not PENDING', async () => {
    const pendingButCompleted = { ...runDetail('PENDING'), status: 'completed' };
    const { fetch, calls } = makeQueuedFetch([
      { body: pendingButCompleted },
      { body: runDetail('FAIL') },
    ]);
    const r = await client(fetch).evals.waitForRun('ev_1', 'run_1', { pollInterval: 1, intervalCap: 1 });
    expect(r.verdict.result).toBe('FAIL');
    expect(calls).toHaveLength(2);
  });

  it('a 403 FEATURE_NOT_ENABLED gives PermissionError with that code', async () => {
    const { fetch } = makeQueuedFetch([
      {
        status: 403,
        body: { error: 'Evals are not enabled for this workspace.', code: 'FEATURE_NOT_ENABLED', feature: 'evals' },
      },
    ]);
    const err = await client(fetch).evals.list().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PermissionError);
    expect((err as PermissionError).code).toBe('FEATURE_NOT_ENABLED');
    expect((err as PermissionError).status).toBe(403);
  });

  it('a 409 EVAL_NOT_READY gives ConflictError with that code', async () => {
    const { fetch } = makeQueuedFetch([
      {
        status: 409,
        body: {
          error: 'This eval has turns without a clip. Save it again to generate them.',
          code: 'EVAL_NOT_READY',
          failedTurns: [{ turnId: 't_1', index: 0, code: 'GENERATION_DEFERRED', message: 'later' }],
        },
      },
    ]);
    const err = await client(fetch).evals.run('ev_1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).code).toBe('EVAL_NOT_READY');
  });
});
