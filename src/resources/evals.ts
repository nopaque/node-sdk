import { Resource } from '../resource.js';
import type { RequestOptions } from '../requestOptions.js';
import { Paginator, Page } from '../pagination.js';
import { waitFor } from '../polling.js';
import type {
  CreateEvalRequest,
  DeleteEvalResult,
  Eval,
  EvalList,
  EvalRunDetail,
  EvalRunListParams,
  EvalRunSummary,
  EvalSaveResult,
  EvalsWaitForOptions,
  StartEvalRunResult,
  UpdateEvalRequest,
} from '../types/evals.js';

function evalPath(id: string): string {
  return `/testing/evals/${encodeURIComponent(id)}`;
}

interface RawRunsPage {
  runs?: EvalRunSummary[];
  nextCursor?: string | null;
}

/**
 * Evals: scripted voice tests, replayed over a real call and checked turn by
 * turn. `/testing/evals`.
 *
 * The `evals` feature must be enabled for the workspace. Until it is, every
 * method throws `PermissionError` with `code === 'FEATURE_NOT_ENABLED'`.
 *
 * Saving an eval (`create`, `update`) generates speech, which is billed and
 * counts against the workspace's monthly character cap. `run` places a real,
 * billed phone call. None of the three is ever retried automatically.
 */
export class EvalsResource extends Resource {
  /** GET /testing/evals: every eval in the workspace, newest first. Not paginated. */
  async list(requestOptions?: RequestOptions): Promise<EvalList> {
    return await this.transport.request('GET', '/testing/evals', { requestOptions });
  }

  /**
   * POST /testing/evals: save a new eval and generate a clip for every turn.
   *
   * **This spends money**: generation is billed and counts against the monthly
   * character cap. A turn whose clip could not be made is listed in
   * `failedTurns` and the eval is saved with `ready: false`; `update` it to
   * retry those. Never retried automatically, whatever `maxRetries` is set to.
   */
  async create(body: CreateEvalRequest, requestOptions?: RequestOptions): Promise<EvalSaveResult> {
    // Never retried: a retry after a dropped connection could generate and bill twice.
    return await this.transport.request('POST', '/testing/evals', {
      body,
      requestOptions: { ...requestOptions, maxRetries: 0 },
    });
  }

  /** GET /testing/evals/{id}. */
  async get(id: string, requestOptions?: RequestOptions): Promise<Eval> {
    return await this.transport.request('GET', evalPath(id), { requestOptions });
  }

  /**
   * PUT /testing/evals/{id}: replace the whole eval. `version` must be the
   * version you read, or the API answers 409 `VERSION_CONFLICT`. Send back a
   * turn's `id` to keep its clip; a changed or new turn is generated again,
   * which is billed. Never retried automatically.
   */
  async update(
    id: string,
    body: UpdateEvalRequest,
    requestOptions?: RequestOptions
  ): Promise<EvalSaveResult> {
    return await this.transport.request('PUT', evalPath(id), {
      body,
      requestOptions: { ...requestOptions, maxRetries: 0 },
    });
  }

  /** DELETE /testing/evals/{id}: delete the eval and its clips. Past runs are kept. */
  async delete(id: string, requestOptions?: RequestOptions): Promise<DeleteEvalResult> {
    return await this.transport.request('DELETE', evalPath(id), { requestOptions });
  }

  /**
   * POST /testing/evals/{id}/runs: start a run of the eval.
   *
   * **This places a real phone call**, billed as standard testing. Poll it
   * with `waitForRun`. Never retried automatically: a retry after a dropped
   * connection could place a second call.
   *
   * Throws `ConflictError` with `code` `EVAL_NOT_READY`, `EVAL_NO_FINAL_GATE`
   * or `EVAL_CLIP_MISSING` when the eval cannot be run. A 402 (no minutes
   * left) carries `errorCode`, not `code`, in its body, so its `error.code`
   * is null; read `error.response` for the detail.
   */
  async run(id: string, requestOptions?: RequestOptions): Promise<StartEvalRunResult> {
    return await this.transport.request('POST', `${evalPath(id)}/runs`, {
      requestOptions: { ...requestOptions, maxRetries: 0 },
    });
  }

  /** GET /testing/evals/{id}/runs, newest first, following `nextCursor`. */
  listRuns(
    id: string,
    params: EvalRunListParams = {},
    requestOptions?: RequestOptions
  ): Paginator<EvalRunSummary> {
    return new Paginator<EvalRunSummary>({
      fetchPage: async (p) => {
        const { nextToken, cursor, ...rest } = p as EvalRunListParams;
        const raw = await this.transport.request<RawRunsPage>('GET', `${evalPath(id)}/runs`, {
          params: { ...rest, cursor: cursor ?? nextToken },
          requestOptions,
        });
        return { items: raw.runs ?? [], nextToken: raw.nextCursor ?? null };
      },
      params: { ...params },
    });
  }

  /** One page of `listRuns`. Pass the returned `nextToken` as `cursor` for the next. */
  async listRunsPage(
    id: string,
    params: EvalRunListParams = {},
    requestOptions?: RequestOptions
  ): Promise<Page<EvalRunSummary>> {
    const { nextToken, cursor, ...rest } = params;
    const raw = await this.transport.request<RawRunsPage>('GET', `${evalPath(id)}/runs`, {
      params: { ...rest, cursor: cursor ?? nextToken },
      requestOptions,
    });
    return new Page(raw.runs ?? [], raw.nextCursor ?? null);
  }

  /** GET /testing/evals/{id}/runs/{runId}: the run turn by turn, with its verdict. */
  async getRun(id: string, runId: string, requestOptions?: RequestOptions): Promise<EvalRunDetail> {
    return await this.transport.request(
      'GET',
      `${evalPath(id)}/runs/${encodeURIComponent(runId)}`,
      { requestOptions }
    );
  }

  /**
   * Poll `getRun` until the run is settled: `verdict.result` is not
   * `PENDING`. The status alone is not enough, because the judge can still be
   * pending after the call has completed. Throws `NopaqueTimeoutError` after
   * `timeout` ms (default 10 minutes).
   */
  async waitForRun(id: string, runId: string, opts: EvalsWaitForOptions = {}): Promise<EvalRunDetail> {
    return await waitFor<EvalRunDetail>({
      fetch: () => this.getRun(id, runId, opts.requestOptions),
      isTerminal: (run) => run.verdict.result !== 'PENDING',
      timeout: opts.timeout,
      initialInterval: opts.pollInterval,
      intervalCap: opts.intervalCap,
      onUpdate: opts.onUpdate,
    });
  }
}
