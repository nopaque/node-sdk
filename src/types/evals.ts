/**
 * Evals: scripted voice tests. Each turn waits for the agent to say something
 * (the gate), then plays a pre-generated clip of the caller's line (`say`).
 * Field names copy the api's `packages/functions/evals/types.ts` and
 * `runTypes.ts` exactly.
 */
import type { RequestOptions } from '../requestOptions.js';

/** A gate as stored: the defaults are filled in. */
export interface EvalGate {
  /** What the agent is expected to say, at most 500 characters. */
  expected: string;
  /** Percent, 0-100. */
  threshold: number;
  /** Whole seconds, 1-120. */
  timeout: number;
}

/** A gate as sent. `threshold` defaults to 90 and `timeout` to 30 seconds. */
export interface EvalGateInput {
  expected: string;
  /** Percent, 0-100. Default 90. */
  threshold?: number;
  /** Whole seconds, 1-120. Default 30. */
  timeout?: number;
}

export interface EvalTurnAssertions {
  /** 1-60000. */
  maxResponseLatencyMs?: number;
  /** 0.5-60. */
  maxDeadAirSecs?: number;
}

/** A turn as sent. Send back a stored turn's `id` to keep its clip. */
export interface EvalTurnInput {
  id?: string;
  gate: EvalGateInput;
  /** The caller's line, spoken from a clip generated when the eval is saved. */
  say: string;
  assertions?: EvalTurnAssertions;
}

export interface EvalClip {
  audioId: string;
  hash: string;
  durationSecs: number;
}

export type EvalClipErrorCode =
  | 'TTS_MONTHLY_LIMIT_REACHED'
  | 'SYNTHESIS_FAILED'
  | 'GENERATION_DEFERRED'
  | 'CLIP_LENGTH_UNKNOWN'
  | 'SPEECH_UNAVAILABLE';

export interface EvalClipError {
  code: EvalClipErrorCode;
  message: string;
}

export interface EvalTurn {
  id: string;
  gate: EvalGate;
  say: string;
  assertions?: EvalTurnAssertions;
  clip: EvalClip | null;
  /** Present only when `clip` is null. */
  clipError?: EvalClipError;
}

export type EvalBackgroundNoise = 'cafe' | 'street' | 'home' | 'wind';

/** Delivery settings. Ultra voices only. */
export interface EvalVoiceSettings {
  speed?: number;
  volume?: number;
  emotion?: string;
}

export interface Eval {
  id: string;
  workspaceId: string;
  name: string;
  phoneNumber: string;
  carrierRouteId?: string;
  voiceId: string;
  voiceSettings?: EvalVoiceSettings;
  backgroundNoise?: EvalBackgroundNoise;
  rubric?: string;
  turns: EvalTurn[];
  /** The phrase expected after the caller's last turn. An eval without one cannot be run. */
  finalGate?: EvalGate;
  /** True only when every turn has a clip. */
  ready: boolean;
  /** 1 on create, +1 on each update. Send it back on `update`. */
  version: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

/** A turn whose clip is missing after a save. `index` is 0-based. */
export interface FailedTurn {
  turnId: string;
  index: number;
  code: EvalClipErrorCode;
  message: string;
}

/** What `create` and `update` return: the eval as stored and the turns still without a clip. */
export type EvalSaveResult = Eval & { failedTurns: FailedTurn[] };

export interface EvalSummary {
  id: string;
  name: string;
  phoneNumber: string;
  carrierRouteId?: string;
  voiceId: string;
  backgroundNoise?: EvalBackgroundNoise;
  turnCount: number;
  ready: boolean;
  /** Whether the eval has a finalGate, without which it cannot be run. */
  hasFinalGate: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** `GET /testing/evals`: every eval in the workspace, newest `updatedAt` first. Not paginated. */
export interface EvalList {
  evals: EvalSummary[];
  count: number;
}

export interface CreateEvalRequest {
  /** 1-255 characters. */
  name: string;
  phoneNumber: string;
  /** `null` or `''` means no carrier route. */
  carrierRouteId?: string | null;
  /** A voice from `testing.listVoices()`. */
  voiceId: string;
  /** Ultra voices only. */
  voiceSettings?: EvalVoiceSettings;
  backgroundNoise?: EvalBackgroundNoise;
  /** At most 4000 characters. */
  rubric?: string;
  /** 1-30 turns. */
  turns: EvalTurnInput[];
  finalGate?: EvalGateInput;
}

/** `PUT` replaces the whole eval. `version` is the version the caller read. */
export interface UpdateEvalRequest extends CreateEvalRequest {
  version: number;
}

export interface DeleteEvalResult {
  id: string;
  deleted: true;
  clipsDeleted: number;
}

export interface EvalCheck {
  kind: 'gate' | 'reply_latency' | 'dead_air';
  /** 0-based; the final gate is `turns.length`. */
  turnIndex: number;
  /** null for the final gate. */
  turnId: string | null;
  passed: false;
  reason: 'not_heard' | 'timed_out' | 'error' | 'over_limit' | 'not_measured';
  expected?: string;
  heard?: string;
  similarity?: number;
  threshold?: number;
  limitMs?: number;
  measuredMs?: number | null;
}

export interface EvalJudgeView {
  state: 'PENDING' | 'PASSED' | 'FAILED' | 'NOT_JUDGED' | 'SKIPPED';
  reason: string | null;
  notJudgedReason?: 'unreachable' | 'gateway_error' | 'invalid_response';
  skippedReason?: 'gate_missed' | 'call_incomplete';
  judgeVersion?: string;
  judgedAt?: string;
}

export type EvalVerdictResult = 'PASS' | 'FAIL' | 'ERROR' | 'PENDING' | 'NOT_JUDGED';

export interface EvalVerdict {
  /** A run is settled when this is not `PENDING`. */
  result: EvalVerdictResult;
  /** Every failed check, in call order. */
  failedChecks: EvalCheck[];
  /** null when the run has no rubric. */
  judge: EvalJudgeView | null;
  checkedAt: string;
}

export interface EvalRunSummary {
  id: string;
  evalId: string;
  evalName: string;
  evalVersion: number;
  runType: 'eval';
  /** A test-run status. Not enough on its own to say a run is settled: read `verdict.result`. */
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'awaiting_callback' | (string & {});
  outcome?: string;
  verdict: EvalVerdict;
  startedAt: string;
  completedAt?: string;
  carrier?: { integrationId: string; routeId: string };
  totalSteps: number;
}

/** `POST /testing/evals/{id}/runs` (202). */
export interface StartEvalRunResult {
  message: string;
  run: EvalRunSummary;
}

export interface EvalTimingCheck {
  limitMs: number;
  passed: boolean;
  measuredMs: number | null;
}

/** The runner's figures for one turn's reply. A null means nothing was heard. */
export interface EvalTurnTiming {
  replyLatencyMs: number | null;
  deadAirMs: number | null;
  deadAirStartMs: number | null;
  windowMs: number;
  closedBy: string;
  clipEndSource: string;
}

export type EvalGateOutcome = 'PASS' | 'FAIL' | 'TIMEOUT' | 'ERROR' | 'not_reached';

export type EvalGateResult = EvalGate & { outcome: EvalGateOutcome; heard?: string; similarity?: number };

export interface EvalRunTurnDetail {
  index: number;
  turnId: string;
  say: string;
  gate: EvalGateResult;
  assertions?: EvalTurnAssertions;
  timing: EvalTurnTiming | null;
  checks: { replyLatency?: EvalTimingCheck; deadAir?: EvalTimingCheck };
}

export type EvalRunDetail = EvalRunSummary & {
  errorMessage?: string;
  audioId?: string;
  callMetadata?: unknown;
  turns: EvalRunTurnDetail[];
  finalGate: EvalGateResult;
};

export interface EvalRunListParams {
  /** Runs per page, 1-50 (the API's default is 20). Also caps how many the paginator yields. */
  limit?: number;
  cursor?: string;
  nextToken?: string;
}

export interface EvalsWaitForOptions {
  /** ms; default 600000. */
  timeout?: number;
  /** ms; default 5000. */
  pollInterval?: number;
  /** ms; default 15000. */
  intervalCap?: number;
  onUpdate?: (run: EvalRunDetail) => void;
  requestOptions?: RequestOptions;
}
