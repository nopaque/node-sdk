/**
 * Read the responses the API actually sends.
 *
 * Each fixture in `tests/fixtures/api-responses/` is built from the api
 * handler code (nopaque/api main, 12 November 2026), not from the OpenAPI
 * document, which disagrees with the handlers in places. The same files are
 * used by the Python SDK's tests. In 0.14.0 every endpoint here was typed
 * with a shape the API does not send.
 */
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { Nopaque } from '../../src/index.js';
import type {
  ComplianceCatalogueResponse,
  ComplianceRegulation,
  ComplianceReport,
  ComplianceReportTest,
  Eval,
  EvalList,
  EvalRunDetail,
  EvalRunSummary,
  EvalSaveResult,
  StartEvalRunResult,
  LoadTestStatusResponse,
  MappingStep,
  MappingTree,
  MissionTestDefaults,
  Profile,
  SweepRun,
  TokenUsageResponse,
} from '../../src/index.js';
import { makeQueuedFetch } from '../helpers/mockFetch.js';

function fixture<T = Record<string, unknown>>(name: string): T {
  const url = new URL(`../fixtures/api-responses/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8')) as T;
}

function client(fetch: typeof globalThis.fetch) {
  return new Nopaque({ apiKey: 'k', fetch, maxRetries: 0 });
}

describe('compliance', () => {
  it('getCatalogue: regulations is a map, version a number, tests carry name and covers', async () => {
    const body = fixture<ComplianceCatalogueResponse>('compliance_catalogue');
    const { fetch } = makeQueuedFetch([{ body }]);
    const r = await client(fetch).compliance.getCatalogue();

    expect(typeof r.catalogue.version).toBe('number');
    const aiAct: ComplianceRegulation | undefined = r.catalogue.regulations['eu-ai-act'];
    expect(aiAct?.name).toBe('EU Artificial Intelligence Act');
    expect(aiAct?.in_force_phases?.[0].date).toBe('2025-02-02');

    const first = r.catalogue.tests[0];
    expect(first.name).toBe(body.catalogue.tests[0].name);
    expect(first.pass.length).toBeGreaterThan(0);
    expect(first.covers[0].regulation).toBe('eu-ai-act');
    expect(first.probeCount).toBe(3);
    expect(r.complianceSecondsAvailable).toBe(540);
    expect(r.s2stestSecondsAvailable).toBeUndefined();
  });

  it('getReport: summary totals and one section per regulation with each test\'s last run', async () => {
    const body = fixture<ComplianceReport>('compliance_report');
    const { fetch } = makeQueuedFetch([{ body }]);
    const r = await client(fetch).compliance.getReport('+441234567890');

    expect(r.phoneNumber).toBe('+441234567890');
    expect(r.summary).toEqual({ ran: 2, passed: 1, failed: 1, total: 3 });
    const aiAct = r.regulations.find((s) => s.key === 'eu-ai-act');
    expect(aiAct?.summary.ran).toBe(2);
    const row: ComplianceReportTest | undefined = aiAct?.tests[0];
    expect(row?.primaryFor).toBe(true);
    expect(row?.lastRun?.verdict).toBe('pass');
    expect(row?.lastRun?.passEvidence?.[0].met).toBe(true);
    const untested = r.regulations.flatMap((s) => s.tests).find((t) => t.lastRun === null);
    expect(untested).toBeDefined();
    expect(r.metadata?.displayName).toBe('Acme Bank main line');
  });

  it('rerun returns the new run id', async () => {
    const body = fixture<{ runId: string }>('compliance_rerun');
    const { fetch } = makeQueuedFetch([{ body }]);
    const r = await client(fetch).compliance.rerun('r1');
    expect(r.runId).toBe(body.runId);
  });
});

describe('missionTests.getDefaults', () => {
  it('returns the sector catalogue', async () => {
    const body = fixture<MissionTestDefaults>('mission_test_defaults');
    const { fetch } = makeQueuedFetch([{ body }]);
    const d = await client(fetch).missionTests.getDefaults();
    expect(d.schemaVersion).toBe(1);
    expect(d.sectors[0].id).toBe('banking');
    expect(d.sectors[0].missions[0].defaultAcceptance).toBe(
      body.sectors[0].missions[0].defaultAcceptance
    );
  });
});

describe('mapping', () => {
  it('tree: path is a string array and voice-agent turns are s2s_node', async () => {
    const { fetch } = makeQueuedFetch([{ body: fixture<MappingTree>('mapping_tree') }]);
    const t = await client(fetch).mapping.tree('job_9c2e');
    expect(t.tree?.path).toEqual([]);
    expect(t.tree?.children[0].path).toEqual(['1']);
    expect(t.tree?.children[1].stepType).toBe('s2s_node');
    expect(t.tree?.menus?.[0].options[1].label).toBe('loans');
    expect(t.tree?.children[1].repeatReason).toBe('repeat_detected');
  });

  it('steps: rows are keyed by id', async () => {
    const { fetch } = makeQueuedFetch([{ body: fixture('mapping_steps') }]);
    const steps: MappingStep[] = [];
    for await (const s of client(fetch).mapping.steps('job_9c2e')) steps.push(s);
    expect(steps[0].id).toBe('step_1');
    expect(steps[0].pathString).toBe('1');
  });
});

describe('enrichment', () => {
  it('get: a completed enrichment comes back unwrapped and is read into results', async () => {
    const body = fixture('enrichment_completed');
    const { fetch } = makeQueuedFetch([{ body }]);
    const e = await client(fetch).enrichment.get('job_9c2e', 'run_41aa', 'quality_scoring');
    expect(e.status).toBe('completed');
    expect(e.jobId).toBe('job_9c2e');
    expect(e.runId).toBe('run_41aa');
    expect(e.type).toBe('quality_scoring');
    expect(e.results?.overallScore).toBe(72);
    // The unwrapped fields stay at the top level, as in 0.14.0.
    expect(e.overallScore).toBe(72);
  });

  it('get: an enrichment that has not completed is the stored record', async () => {
    const { fetch } = makeQueuedFetch([{ body: fixture('enrichment_failed') }]);
    const e = await client(fetch).enrichment.get('job_9c2e', 'run_41aa', 'quality_scoring');
    expect(e.status).toBe('failed');
    expect(e.enrichmentId).toBe('enr_5d1c');
    expect(e.type).toBe('quality_scoring');
    expect(e.error).toBe('llm-gateway returned 503');
    expect(e.results).toBeUndefined();
  });

  it('tokenUsage: services and total, with jobId and usage filled in', async () => {
    const body = fixture<TokenUsageResponse>('enrichment_token_usage');
    const { fetch } = makeQueuedFetch([{ body }]);
    const u = await client(fetch).enrichment.tokenUsage('job_9c2e', 'run_41aa');
    expect(u.jobId).toBe('job_9c2e');
    expect(u.total.totalTokens).toBe(19435);
    expect(u.services.ivr_analysis.eventCount).toBe(3);
    expect(u.usage).toEqual({ ivrAnalysisTokens: 13500, qualityScoringTokens: 5935, totalTokens: 19435 });
  });
});

describe('loadTesting.status', () => {
  it('reads currentSecond, totalSeconds and stats', async () => {
    const { fetch } = makeQueuedFetch([{ body: fixture<LoadTestStatusResponse>('load_test_status') }]);
    const s = await client(fetch).loadTesting.status('ltr_8e21');
    expect(s.currentSecond).toBe(90);
    expect(s.totalSeconds).toBe(300);
    expect(s.progressPercent).toBe(30);
    expect(s.stats.completed).toBe(30);
    expect(s.stats.quality?.estimatedMos?.p50).toBe(4.3);
    expect(s.stats.patterns?.no_answer).toBe(3);
    expect(s.progress).toBeUndefined();
  });
});

describe('sweeps.getRun', () => {
  it('reads summary and testRuns', async () => {
    const { fetch } = makeQueuedFetch([{ body: fixture<SweepRun>('sweep_run') }]);
    const r = await client(fetch).sweeps.getRun('swr_3b9f');
    expect(r.status).toBe('partial');
    expect(r.summary.passed).toBe(1);
    expect(r.summary.failed).toBe(1);
    expect(r.testRunIds).toEqual(['tr_1', 'tr_2']);
    expect(r.testRuns?.map((t) => t.outcome)).toEqual(['PASS', 'FAIL']);
  });
});

describe('profiles.get', () => {
  it('items is always present', async () => {
    const { fetch } = makeQueuedFetch([{ body: fixture<Profile>('profile') }]);
    const p = await client(fetch).profiles.get('prof_a');
    // No optional chaining needed: `items` is required.
    expect(p.items.length).toBe(2);
    expect(p.items[0].type).toBe('voice');
  });
});

describe('audio.createUploadUrl', () => {
  it('sends metadata when given', async () => {
    const { fetch, calls } = makeQueuedFetch([
      { body: { audioId: 'aud_1', uploadUrl: 'u', s3Key: 'k', expiresIn: 900 } },
    ]);
    await client(fetch).audio.createUploadUrl({
      filename: 'hello.wav',
      contentType: 'audio/wav',
      category: 'voice',
      sizeBytes: 1024,
      metadata: { displayName: 'Hello' },
    });
    expect(JSON.parse(calls[0].init.body as string).metadata).toEqual({ displayName: 'Hello' });
  });
});

// Built from api packages/functions/evals/handlers.ts, testing/eval-runs.ts and
// evals/verdict.ts (nopaque/api main, adc51824, 28 November 2026).
describe('evals', () => {
  it('create (201): the eval as stored, a turn without a clip, and failedTurns', async () => {
    const body = fixture<EvalSaveResult>('eval_create');
    const { fetch } = makeQueuedFetch([{ status: 201, body }]);
    const e: EvalSaveResult = await client(fetch).evals.create({
      name: body.name,
      phoneNumber: body.phoneNumber,
      voiceId: body.voiceId,
      turns: body.turns.map((t) => ({ gate: { expected: t.gate.expected }, say: t.say })),
    });
    expect(e.ready).toBe(false);
    expect(e.version).toBe(1);
    expect(e.turns[0].clip?.durationSecs).toBe(1.8);
    expect(e.turns[0].assertions?.maxResponseLatencyMs).toBe(2500);
    expect(e.turns[1].clip).toBeNull();
    expect(e.turns[1].clipError?.code).toBe('TTS_MONTHLY_LIMIT_REACHED');
    expect(e.failedTurns).toEqual([
      { turnId: 'tn_2b', index: 1, code: 'TTS_MONTHLY_LIMIT_REACHED', message: e.turns[1].clipError?.message },
    ]);
    expect(e.finalGate).toEqual({ expected: 'Your balance is', threshold: 90, timeout: 30 });
  });

  it('list: {evals, count}, newest first, with hasFinalGate', async () => {
    const { fetch } = makeQueuedFetch([{ body: fixture<EvalList>('eval_list') }]);
    const l: EvalList = await client(fetch).evals.list();
    expect(l.count).toBe(2);
    expect(l.evals.map((e) => e.id)).toEqual(['ev_7c1d', 'ev_2a90']);
    expect(l.evals[0].turnCount).toBe(2);
    expect(l.evals[1].hasFinalGate).toBe(false);
    expect(l.evals[1].carrierRouteId).toBe('crt_1');
  });

  it('get: the stored eval', async () => {
    const { fetch } = makeQueuedFetch([{ body: fixture<Eval>('eval_get') }]);
    const e: Eval = await client(fetch).evals.get('ev_7c1d');
    expect(e.ready).toBe(true);
    expect(e.version).toBe(2);
    expect(e.backgroundNoise).toBe('cafe');
    expect(e.turns.every((t) => t.clip !== null)).toBe(true);
    expect(e.createdBy).toBe('usr_1');
  });

  it('run (202): message and a pending run summary', async () => {
    const { fetch } = makeQueuedFetch([{ status: 202, body: fixture<StartEvalRunResult>('eval_run_start') }]);
    const r: StartEvalRunResult = await client(fetch).evals.run('ev_7c1d');
    expect(r.message).toBe('Eval run started');
    expect(r.run.runType).toBe('eval');
    expect(r.run.status).toBe('pending');
    expect(r.run.verdict.result).toBe('PENDING');
    expect(r.run.verdict.judge).toEqual({ state: 'PENDING', reason: null });
    expect(r.run.totalSteps).toBe(3);
  });

  it('listRuns: runs with their verdicts, and nextCursor', async () => {
    const body = fixture<{ runs: EvalRunSummary[]; nextCursor: string }>('eval_runs_list');
    const { fetch } = makeQueuedFetch([{ body }]);
    const page = await client(fetch).evals.listRunsPage('ev_7c1d');
    expect(page.nextToken).toBe(body.nextCursor);
    const [failed, errored] = page.items;
    expect(failed.verdict.result).toBe('FAIL');
    expect(failed.verdict.failedChecks[0]).toMatchObject({ kind: 'reply_latency', reason: 'over_limit', measuredMs: 3120 });
    expect(failed.verdict.judge?.state).toBe('PASSED');
    expect(errored.verdict.result).toBe('ERROR');
    expect(errored.verdict.judge?.skippedReason).toBe('call_incomplete');
    expect(errored.verdict.failedChecks[0].turnId).toBe('tn_2b');
  });

  it('getRun: turns with gate outcome, timing and checks, and the final gate', async () => {
    const { fetch } = makeQueuedFetch([{ body: fixture<EvalRunDetail>('eval_run_detail') }]);
    const r: EvalRunDetail = await client(fetch).evals.getRun('ev_7c1d', 'tr_e91');
    expect(r.verdict.result).toBe('FAIL');
    expect(r.turns[0].gate.outcome).toBe('PASS');
    expect(r.turns[0].gate.similarity).toBe(97);
    expect(r.turns[0].timing?.replyLatencyMs).toBe(3120);
    expect(r.turns[0].timing?.deadAirMs).toBeNull();
    expect(r.turns[0].checks.replyLatency).toEqual({ limitMs: 2500, passed: false, measuredMs: 3120 });
    expect(r.turns[1].timing).toBeNull();
    expect(r.turns[1].checks).toEqual({});
    expect(r.finalGate.outcome).toBe('PASS');
    expect(r.finalGate.heard).toBe('Your balance is two hundred pounds.');
    expect(r.audioId).toBe('aud_rec_e91');
  });
});
