# Changelog

All notable changes to this project will be documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.17.0] - 2026-12-02

### Added

- `client.evals` (new `EvalsResource`) for scripted voice tests, behind the
  `evals` feature (`PermissionError` with `code === 'FEATURE_NOT_ENABLED'`
  until it is enabled for the workspace): `list`, `create`, `get`, `update`
  (a full replacement, with the `version` read), `delete`, `run`,
  `listRuns` / `listRunsPage` (following `nextCursor`), `getRun`, and
  `waitForRun`, which polls until `verdict.result` is not `PENDING`.
  `create` and `update` generate speech and `run` places a real call, so
  none of the three is ever retried. New types in `src/types/evals.ts`,
  copied from the API's handler shapes. Example in `examples/evals.ts`; an
  opt-in integration test in `tests/integration/evals.test.ts` runs only
  when `NOPAQUE_EVAL_PHONE_NUMBER` is set.

## [0.16.0] - 2026-11-16

### Added

- `TestStep.id` is now a declared, optional `string`. Until now it was only
  reachable through the index signature, typed `unknown`. It is optional
  because a step sent to `testing.configs.create()` or `update()` may leave
  it out (the API generates one) and every stored step carries it. This
  follows the OpenAPI document, which now describes a step as sent
  (`TestStepInput`, `id` optional) separately from a step as stored
  (`TestStep`, `id` required). No request or response changes.

## [0.15.0] - 2026-11-12

### Fixed

Response types that did not match what the API sends. Each was checked
against the api handler code, which in places disagrees with the OpenAPI
document; tests now read a response built from the handler for every
endpoint below (`tests/resources/responseShapes.test.ts`).

- `compliance.getCatalogue()`: `catalogue.version` is a number and
  `catalogue.regulations` is a `Record` keyed by regulation key
  (`ComplianceRegulation` is `name`, `jurisdiction`, `url`, `full_ref`,
  `in_force`, `in_force_phases`, `notes`, `sectors`). `ComplianceTest` has
  `name`, `summary`, `channels`, `sectors`, `jurisdictions`, `mission`,
  `pass`, `fail`, `covers` (new `ComplianceCoversEntry`) and `probeCount`.
  The response has `complianceSecondsAvailable` (`null` on paid tiers),
  which the API sends instead of `s2stestSecondsAvailable`; the latter is
  kept as an optional, deprecated field.
- `compliance.getReport()`: `ComplianceReport` is `workspaceId`,
  `phoneNumber`, `catalogueVersion`, `summary` (`ran`, `passed`, `failed`,
  `total`), `regulations` (one `ComplianceRegulationSection` per regulation,
  each with its `summary` and `tests`, every test carrying its `lastRun` or
  `null`) and `metadata`. New types `ComplianceReportTest`,
  `ComplianceLastRun`, `CompliancePassEvidence`, `ComplianceFailEvidence`
  and `ComplianceReportMetadata`.
- `compliance.rerun()` resolves to the new `ComplianceRerunResponse`
  (`{ runId }`), which is what the API sends, not a `MissionTestRun`.
- `missionTests.getDefaults()`: `MissionTestDefaults` is the sector
  catalogue, `schemaVersion` and `sectors`, each with `missions` (`id`,
  `label`, `defaultAcceptance`). New types `MissionDefaultsSector` and
  `MissionDefaultsMission`.
- `mapping.tree()`: `stepType` includes `'s2s_node'` (a voice-agent turn),
  `status` includes `'unknown'`, and tree nodes gain `fullTranscript`,
  `audioId`, `menus` (new `TreeMenu`, `TreeMenuOption`), `skipReason`,
  `originalStepId` and `repeatReason`.
- `enrichment.get()`: the API returns a completed enrichment as the result
  itself, unwrapped, so `results` was always undefined. The SDK now brings
  both response forms to `Enrichment`: `results` holds the result, `status`
  is `'completed'` for an unwrapped one, `jobId`, `runId` and `type` come
  from the request, and the record form's `enrichmentId`, `enrichmentType`,
  `data`, `error` and `completedAt` are typed. An unwrapped result's own
  fields stay at the top level too. `QualityScoringResults.dimensions` may
  be an array (`QualityDimensionScore[]`, v2 scores).
- `enrichment.tokenUsage()`: the API sends `{ runId, services, total }`.
  `TokenUsageResponse` gains `services` (`Record<string,
  ServiceTokenUsage>`) and `total` (`TokenUsageTotals`); `jobId` and
  `usage`, which the API does not send, are now filled in by the SDK.
- `loadTesting.status()`: `LoadTestStatusResponse` has `currentSecond`,
  `totalSeconds`, `progressPercent` and `stats` (new `LoadTestRunStats`,
  `LoadTestQualitySummary`), plus `name`, the config and group ids,
  timestamps, `abortReason`, `errorMessage` and `config`. `LoadTestStatus`
  includes `'pending'`.
- `sweeps.getRun()` and the run lists: `SweepRun` has `summary` (new
  `SweepRunSummary`), `testRunIds`, `testRuns` (new `SweepRunTestRun`, on
  `getRun()` only), `triggeredBy`, `scheduleId`, `workspaceId` and
  `createdBy`. `SweepRunStatus` includes `'pending'` and `'partial'`.
- `sweeps.waitForRun()` now stops on `'partial'` (every test run finished,
  some failed). It used to poll until the timeout.
- `Profile.items` is required: the API always sends it (`[]` on a new
  profile).

### Added

- `audio.createUploadUrl()` and `audio.upload()` take `metadata`, stored on
  the audio row (the app shows `metadata.displayName` as the file's name).

### Changed

These change types the API never matched, so code relying on the old
fields was reading `undefined`; but it may no longer compile:

- `ComplianceCatalogue.regulations` is a `Record`, not an array, and
  `version` a number. `ComplianceTest` loses `title` and `regulationKeys`
  (use `name` and `covers`); `ComplianceRegulation` loses `key`, `label`
  and `testIds`. `ComplianceReport` loses `sections`, and
  `ComplianceReportSummary` and `ComplianceRegulationSection` have the
  report's real fields. `ComplianceTestVerdict` and
  `ComplianceTestEvidence` are deprecated and unused.
- `compliance.rerun()` resolves to `ComplianceRerunResponse`.
- `MissionTestDefaults` loses `sector`, `mission`, `acceptance` and
  `catalogueVersion`.
- `LoadTestStatusResponse.progress` is optional and deprecated (never
  sent). `SweepRun.variations`, `passRate` and `results` are deprecated
  (never sent).

## [0.14.0] - 2026-11-12

### Added

- **Load-test reports** (`/testing/reports`): `loadTesting.createReport()`,
  `listReports()` / `listReportsPage()`, `getReport()`, `deleteReport()` and
  `getReportFileUrl(reportId, pack)`.
- **Load-test run exports**: `loadTesting.createExport(runId)`,
  `listExports(runId)` and `getExport(runId, exportId)`.
- **Failure patterns**: `loadTesting.getFailurePatterns(runId, { scope })`,
  `reclassifyFailurePatterns(runId, { scope })` and
  `listFailurePatternCalls(runId, patternId)` / `listFailurePatternCallsPage()`.
- **Digital-test connectors** (beta): `digitalTesting.listConnectors()` /
  `listConnectorsPage()`, `getConnector()`, `createConnector()`,
  `updateConnector()`, `deleteConnector()` and `listConnectorTypes()`.
- **Numbers**, a new `client.numbers` resource: `list()`, `listAvailable()`,
  `getRequirements()`, `order()`, `getOrder()`, `update()` and `release()`.
  `order()` spends money: each number has a monthly charge.
- `audio.generate()` (`POST /audio/generate`): text to speech into a stored
  voice clip. Billed per character.
- `batches.rerun(batchRunId, body?)` (`POST /testing/batch-runs/{id}/rerun`):
  re-run the failed tests of a batch run. Places real calls.
- `testing.checkDestination()` (`POST /testing/destination-check`): whether a
  number would be dialled. Nothing is dialled.
- `testing.getVoiceSample(voiceId)` and `Voice.hasSample`.
- `testing.listLanguages()` (`GET /languages`): both language sets with labels.
- `missionTests.getAnalyses(id)` (`GET /testing/mission-tests/{id}/analyses`):
  the latest post-call analysis of each type for a mission test run.
- `numbers.order()`, `audio.generate()` and `batches.rerun()` are never
  retried automatically, whatever `maxRetries` is set to: a retry after a
  dropped connection could buy a second number, bill a second clip or start a
  second rerun.

### Fixed

- `BatchRunStatus` includes `pending` and `partial`, and
  `batches.waitForRun()` treats `partial` as terminal instead of polling until
  it times out.

## [0.13.0] - 2026-10-26

### Added

- **Language selection, both sets.** An SDK caller could not set a language at
  all — the field was absent from the SDK surface — so every test was locked to
  the default English. Two exported string-literal unions now cover it, and the
  compiler catches a code used on the wrong field:
  - `TranscriptionLanguage` (57 codes, defaults to `en-GB`) on
    `testing.configs.create()`, `testing.configs.update()` and the `TestConfig`
    response. Omitting it on update leaves the saved value untouched — there is
    no implicit reset to `en-GB`.
  - `CallLanguage` (11 codes, absent means English) on `missionTests.create()`
    and the `MissionTestRun` response, and on the saved-config path:
    `missionTestConfigs.create()`, `update()` (where `null` clears it back to
    English), `MissionTestConfig` and `MissionTestConfigListItem`.
  - The two sets are different and the overlap is a trap: bare `en` is a valid
    `CallLanguage` and is rejected with a 400 as a transcription language,
    which wants `en-GB`. Both unions are declared side by side in
    `src/types/language.ts` with cross-referencing doc comments.
  - Omitting the field sends no `language` key at all, so the API applies its
    own default rather than the SDK guessing one.

### Changed

- `MappingJobConfig.language` is narrowed from `string` to
  `TranscriptionLanguage`. Technically a breaking narrowing for anyone passing
  an arbitrary string, but any value outside the union was already rejected by
  the API with a 400.

## [0.12.0] - 2026-10-25

### Added

- `testing.configs.create()` and `update()` take every config field the API
  accepts: `description`, `type`, `profileId`, `requiredParameters`,
  `scheduleId` and `maxDurationSecs`. On update, `scheduleId: null` unlinks
  the schedule and `maxDurationSecs: null` goes back to the default of 300.
  `TestConfig` returns them, plus `workspaceId`, `version` and `createdBy`.

## [0.11.0] - 2026-10-25

### Added

- Bring your own carrier (invite-only): `testing.carrierIntegrations` lists
  the workspace's own SIP trunks and manages their routes.
  - `carrierIntegrations.list()` returns every integration, each with its
    `routes`. It is not paginated.
  - `carrierIntegrations.get(integrationId)`.
  - `carrierIntegrations.routes.list(integrationId)`,
    `.get(integrationId, routeId)`, `.create(integrationId, body)` and
    `.update(integrationId, routeId, body)`.

  `get()`, `routes.list()` and `routes.get()` need an API that includes
  api#1053.
- `carrierRouteId` on `TestConfig`, `CreateTestConfigRequest` and
  `UpdateTestConfigRequest`. It dials the config's calls through the
  workspace's own SIP trunk. On update, pass `null` to remove it.
- `TestRun.carrier` (`{ integrationId, routeId }`) names the route a run was
  dialled through. `TestRun.callTelemetry` is now typed, so the hang-up cause
  (`telephony.hangupCause`, `hangupSource`, `sipHangupCause`) is readable on
  `testing.runs.get()` / `waitForRun()`.

## [0.10.0] - 2026-10-15

### Added

- `missionTests.list()` / `listPage()` take server-side filters:
  - `kind`: `'freeform'` (missions) or `'compliance'`.
  - `configId`: only runs launched from that mission test config. Needs the
    API's `configId` filter (api#1004); an API without it ignores the
    parameter and returns all runs.
  - `q`: case-insensitive text search on the run's sector or mission.
  - `phoneNumber`: substring match on the number called.
  - `tags`: runs whose config has any of these tags (a string or an array).

  Filters apply on every page, so a match deep in the history is still found.

## [0.9.1] - 2026-10-15

### Fixed

- `missionTestConfigs.list()` / `listPage()` returned nothing. The API
  responds with `{configs, nextCursor}`, but the SDK read `items`, so every
  call came back empty whatever the filters.
- `missionTests.list()` / `listPage()` returned nothing, for the same
  reason (`runs` rather than `items`). They also paged with `nextToken`,
  where the API takes `cursor` and returns `nextCursor`, so only the first
  page was reachable. `MissionTestListParams` now also accepts `cursor`.
- `compliance.listReports()` / `listReportsPage()` returned nothing
  (`audits` rather than `items`). The API nests the counts under `summary`;
  they are still exposed as `passed`, `failed` and `total`.
- The `MissionTestRun` type now matches what the API returns. Only `id`,
  `workspaceId` and `status` are required. `profile` is the profile ID
  string, and `status` includes `'pending'`. It also gains `testType`,
  `startedAt`, `completedAt`, `phoneNumber`, `configId`, `voiceId`, `passed`,
  `passReasoning`, `passEvidence` and `errorMessage`.

## [0.9.0] - 2026-10-11

### Changed

- `audio.createUploadUrl` now requires `sizeBytes`, the exact file size in
  bytes. The API has refused upload URLs without it since v0.50.0, so a call
  that left it out already failed with a 400. `audio.upload` was unaffected
  because it always sent the size.

### Removed

- `CallTelemetry.cost` is gone. The API no longer returns nopaque's own carrier
  cost on mapping runs, so `telnyxTotalUsd`, `telnyxCostParts`,
  `computedDurationSecs`, `computedPerMinuteRateUsd` and `computedCostUsd` are
  no longer typed. Code reading `callTelemetry.cost` gets `undefined`, as it
  will from the API.

## [0.8.0] - 2026-09-30

### Fixed

- An error body carrying `message` instead of `error` now surfaces its text.
  API Gateway's own 401, 403 and 429 responses, and a few older handlers, send
  `message`; the SDK read only `error`, so those errors showed as just
  `HTTP 403` with no reason.
- `pnpm test:integration` allows 30 s per test. The live-API schedule
  round-trip makes three calls and could pass Vitest's 5 s default on cold
  Lambdas.

### Added

- `surveys` resource for survey tests, where your platform sends the survey and
  nopaque answers as the respondent.
  - `surveys.start()`, `stop()` and `list()` over `/testing/survey-runs`.
    `start()` takes `sender` — the number your survey platform sends from — and
    sends it as `endUserE164`. `list()` returns the runs plus the workspace's
    `numbers: { total, busy, free }`.
  - `surveys.results.list()` / `listPage()` / `get()` over
    `/testing/survey-results`. A result carries the conversation as `turns`.
  - `surveys.configs.create()` / `list()` / `get()` / `update()` / `delete()`
    over `/testing/survey-test-configs`. `configs.list()` is not paginated and
    returns a plain array.
  - `surveys.waitForResult(runId)` polls until `capture.status` is `final` or
    `failed` and returns the result either way. A 404 counts as "not written
    yet" for `notFoundGrace` (default 60 s). Without a `timeout`, the deadline
    is the test's `expiresAt` plus 10 minutes. Throws `NopaqueTimeoutError` on
    the deadline without stopping the test.

## [0.7.0] - 2026-08-19

### Fixed

- `waitForRun()` could return before the run's verdict was written, giving
  `outcome: undefined` and no step results on a run that had actually passed.
  A re-fetch of the same id moments later returned the real verdict. The
  container emits `run_status_changed{status:'completed'}` and
  `run_completed{outcome}` as separate SQS messages with no ordering
  guarantee, and the API skips undefined fields on write, so a status-only
  message marks the run terminal with no outcome. Polling keyed on `status`
  alone, so it returned that intermediate row. `completed` now also requires a
  decided verdict; `failed` and `cancelled` still settle immediately, since
  neither carries one.

### Added

- `TestStepResult` and `TestRunDetails`. `testing.runs.get()` and
  `waitForRun()` return `TestRunDetails` — the run row plus `stepResults`,
  `fullTranscript` and an inline `config` snapshot, all of which the API has
  always sent and neither SDK declared.
  - Named `TestStepResult`, not `StepResult`: the latter is already exported
    for mapping and is an unrelated shape.

## [0.6.0] - 2026-08-19

### Fixed

- `TestRun.outcome` replaces `TestRun.result`. The API has never sent a
  `result` field, so `run.result` read as `undefined` on every run including
  passing ones, and the declared values (`pass`/`fail`/`partial`) did not exist.
  The real field is `outcome`, with uppercase values
  `PASS | FAIL | ERROR | INCONCLUSIVE | pending` — the same `TestRunOutcome`
  the list, aggregate and mission-run types already used. Only the full
  `TestRun` entity had drifted. The removed `TestRunResult` type described a
  field that never existed.
- `ProfileItem` is now the discriminated union the API actually returns, keyed
  on `type`: `ProfileVoiceItem` (`audioId`) or `ProfileDataItem`
  (`datasetId` + `itemId`). It was previously `{id, label, value}` with both
  `label` and `value` required — `value` does not exist on either variant, and
  `label` is deprecated server-side and usually absent. `openapi.yaml` had this
  right as a `oneOf`; the SDK was the drifted surface.
- `profiles.addItem()`, `updateItem()` and `deleteItem()` return the updated
  `Profile`, which is what all three routes send. They were typed as returning
  a `ProfileItem` (and `deleteItem` discarded the body entirely).
- `AddProfileItemRequest` is a union requiring `type` plus the matching id
  field, replacing the invented `{label, value}`. `UpdateProfileItemRequest`
  takes `label` / `description` — the only two fields the handler reads.
- Removed `Profile.matchedLabels`, which appears nowhere in the API.

## [0.5.0] - 2026-08-18

### Added

- `MappingJobConfig` now carries the full configuration surface the API accepts.
  Previously it exposed 9 of the 13 documented fields, and the four it omitted
  included `vertical` — which the API **requires** whenever `mappingMode` is
  `dtmf-audio` or `full-audio`. Audio mapping jobs were therefore impossible to
  create from the SDK; only `dtmf` worked.
  - `vertical` — `FSI | Healthcare | EnergyUtilities | Telecoms | General`.
  - `probeMode` — security-probe flag. Rejected by the API in combination with
    `mappingMode: 'dtmf'`.
  - `repeatConfig` — `{ behavior, maxExplorations? }` for revisited-menu handling.
  - `enrichmentConfig` — `{ enabled, types? }` for the post-run enrichment pipeline.
- New exported types: `Vertical`, `RepeatBehavior`, `RepeatConfig`, `EnrichmentConfig`.

## [0.4.0] - 2026-08-12

### Added

- Digital (chat channel) testing, in beta. Access is limited to beta workspaces
  during the beta period.
  - `client.digitalTesting` — create, list, get, cancel and wait for digital test runs.
  - `client.digitalTestConfigs` — save, update, delete and launch reusable digital test configs.
  - `client.digitalCompliance` — list digital compliance audits and fetch a per-target report.
  - `DigitalSample` carries the shapes the API actually returns, which differ
    from the OpenAPI document: `transcript` is a `DigitalTranscriptTurn[]`
    (`role`/`text`/`at`), not a string, and evidence arrives as separate
    `passEvidence` / `failEvidence` arrays of `DigitalEvidence`
    (`condition`/`reason`) — there is no combined `evidence` field.
  - `DigitalTestRun.configId` — set when the run was launched from a saved
    config. Returned by the API but undeclared in the OpenAPI document.
- `client.testing.listVoices()` — the operator-enabled voices a mission test may
  use, and which is the default.

## [0.3.0] - 2026-07-09

### Added

All changes are additive and backward-compatible with existing signatures.

- **Mapping**
  - `tags?: string[]` on `CreateMappingJobRequest`, `UpdateMappingJobRequest`,
    and the `MappingJob` response type.
  - `mapping.list()` now accepts the full server filter + pagination surface:
    `phoneNumber`, `name`, `profileId`, `tag`, `status`, `createdAfter`,
    `createdBefore`, `sort`, `sortDir`, `limit`, `cursor`. It returns slim
    `MappingJobListItem` values and reads `nextCursor` (falling back to the
    `nextToken` back-compat alias) for pagination.
  - Single-job response (`mapping.get()`) gains `runNumber?` and a nested
    `currentRun?` summary (omitted, never null, when the job has no run).
  - Tree nodes gain the enrichment fields (`stepType`, `voicePrompt`,
    `menuLabel`, `spokenResponse`, `probeCategory`, `probeClassification`,
    `probeRationale`, `audioUrl`, `duration`, `inputRequired`), tree/flat-tree
    responses gain `runNumber?`, and the empty-state envelope
    (`tree: null` + `reason`/`message`) is now typed — branch on `tree === null`.
  - New permissive `CallTelemetry` / `TurnTelemetry` types (all fields optional,
    unknown keys tolerated); `callTelemetry?` may appear on `MappingRun` and
    `turnTelemetry?` on step results.
- **Testing**
  - `testing.runs.list()` (and the `testing.listRuns()` alias) gain filter +
    pagination params (`jobId`, `runType`, `outcome`, `phoneNumber`, `configId`,
    `catalogueTestId`, `startedAfter`, `startedBefore`, `sortBy`, `sortDir`,
    `limit`, `cursor`), returning slim `TestRunListItem` values with `nextCursor`.
  - `testing.aggregateRuns(params)` for `GET /testing/runs/aggregate`.
  - `testing.getMissionTestRun(id)` for `GET /testing/mission-test-runs/{id}`.
- **Mission test configs**
  - `tags?: string[]` on `MissionTestConfig` and `CreateMissionTestConfigRequest`,
    plus `description?` and `phoneNumber?`.
  - `missionTestConfigs.update(id, body)` (PATCH partial update; `description`
    and `tags` accept `null` to clear).
  - `missionTestConfigs.list()` gains filter + pagination params
    (`name`, `phoneNumber`, `sector`, `profileId`, `tag`, `createdAfter`,
    `createdBefore`, `sort`, `sortDir`, `limit`, `cursor`) and returns slim
    `MissionTestConfigListItem` values.

## [0.1.2] - 2026-05-03

### Fixed
- `mappingMode` placement in `CreateMappingJobRequest` and
  `UpdateMappingJobRequest`. The field is moved into `MappingJobConfig`
  to match what the live API actually accepts (the API reads
  `body.config.mappingMode`, not `body.mappingMode`). Calls in 0.1.1
  with `mappingMode` at the top level were silently being rejected by
  the API as "mappingMode is required".
- `MappingJob` response type also drops top-level `mappingMode` for
  consistency. Read the value from `job.config?.mappingMode` instead.

### Migration

```ts
// Before (0.1.1) — sent the value at the top level; API rejected it.
client.mapping.create({
  name: 'Main',
  phoneNumber: '+44...',
  mappingMode: 'dtmf',
});

// After (0.1.2) — nested under config; API accepts.
client.mapping.create({
  name: 'Main',
  phoneNumber: '+44...',
  config: { mappingMode: 'dtmf' },
});
```

## [0.1.1] - 2026-04-21

### Fixed
- Cross-resource response envelope audit. The server uses resource-named
  keys for most list endpoints (and wraps load-test config create/update
  in `{config: {...}}`); the SDK previously assumed `{items: [...]}`
  everywhere, so several list methods returned empty results. Aligned:
  - `mapping.runs(jobId)` — reads `runs` (was: `items`).
  - `mapping.paths(jobId)` — reads `rules` (was: `items`).
  - `batches.list()` / `listPage()` — reads `batches`.
  - `batches.runs(batchId)` and `batches.listRuns()` — read `runs`.
  - `sweeps.list()` / `listPage()` — reads `sweeps`.
  - `sweeps.runs(sweepId)` and `sweeps.listRuns()` — read `runs`.
  - `datasets.list()` / `listPage()` — reads `datasets`.
  - `loadTesting.list()` / `listPage()` — reads `configs`.
  - `loadTesting.listRuns()` — reads `runs`.
  - `scheduler.list()` / `listPage()` — reads `schedules`.
  - `audio.list()` / `listPage()` — reads `audioFiles`.
  - `profiles.list()` / `listPage()` — reads `profiles`.
- `loadTesting.create()` and `loadTesting.update()` now unwrap the
  server's `{config: {...}}` envelope before returning.
- `profiles.findByParameters()` response shape corrected from
  `{items: [...]}` to `{profiles: [...]}`. Callers should read
  `result.profiles`.

### Changed (non-breaking)
- `Paginator` accepts an `itemsKey?: string` option so each resource can
  declare the key its list endpoint uses. Falls back to `items` if the
  declared key is missing, preserving forward compatibility.
- `BatchRun`, `SweepRun`, `LoadTestRun` now declare `id` as the primary
  key (matching the server); `runId` remains on the type as deprecated.

## [0.1.0] — 2026-04-19

### Added
- Initial release.
- `Nopaque` client with full coverage of the API-key-authenticated
  Nopaque REST API: mapping, profiles, testing (configs/jobs/runs),
  batches, sweeps, datasets, load testing, scheduler, enrichment, audio.
- Automatic pagination, polling helpers for long-running jobs,
  one-call audio upload/download.
- Method-aware retry with exponential jitter and `Retry-After` honor.
- Typed error class hierarchy.
- Dual ESM + CJS output with TypeScript definitions.

[Unreleased]: https://github.com/nopaque/node-sdk/compare/v0.17.0...HEAD
[0.17.0]: https://github.com/nopaque/node-sdk/releases/tag/v0.17.0
[0.16.0]: https://github.com/nopaque/node-sdk/releases/tag/v0.16.0
[0.15.0]: https://github.com/nopaque/node-sdk/releases/tag/v0.15.0
[0.14.0]: https://github.com/nopaque/node-sdk/releases/tag/v0.14.0
[0.13.0]: https://github.com/nopaque/node-sdk/releases/tag/v0.13.0
[0.12.0]: https://github.com/nopaque/node-sdk/releases/tag/v0.12.0
[0.11.0]: https://github.com/nopaque/node-sdk/releases/tag/v0.11.0
[0.10.0]: https://github.com/nopaque/node-sdk/releases/tag/v0.10.0
[0.9.1]: https://github.com/nopaque/node-sdk/releases/tag/v0.9.1
[0.9.0]: https://github.com/nopaque/node-sdk/releases/tag/v0.9.0
[0.8.0]: https://github.com/nopaque/node-sdk/releases/tag/v0.8.0
[0.1.0]: https://github.com/nopaque/node-sdk/releases/tag/v0.1.0
