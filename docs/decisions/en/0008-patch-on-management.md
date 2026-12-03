# Decision 2026-12-03 — Managing Patch-on (Exception and Correction) Code (Lee chat directive, consolidates earlier patch-on directives)

The Korean document (docs/decisions/ko/0008-덧대기-관리.md) is the source of this rule. CLAUDE.md (principle 8), AGENTS.md and .claude/RULES_CORE.md only reference it.

## Decision
1. **Survey of existing patch-ons**: proceed in order using the A/B/C/D/U labels and accumulate results in a single issue, #1380. Existing code is not deleted or migrated in bulk; each cleanup batch follows the normal PR process.
   - A = normal common feature (keep) / B = implements a confirmed policy (keep) / C = duplicates an existing common path (merge candidate) / D = temporary, diagnostic, or single-post exception (removal candidate) / U = cannot be decided (re-label after the missing evidence is found).
2. **Control of new patch-ons**: from now on, no new exception or correction code is added outside the single designated management area. Check the existing area (item 3) and existing common functions first.
3. **Three enforcement criteria**
   - **Path**: the single management area is the `exceptions` register in the policy index `policy/repository-policies.json`. Exception values live in that register (or in `policy/` data it points to). An exception written directly in code (job number or id comparison, etc.) is outside the designated area.
   - **Metadata**: every exception registers an id (`EX-NNN`), cause (`cause`), scope (`scope`, paths), removal condition (`removal`) and basis (`basis`: #issue, decision NNNN, or Lee date). A PR that adds exception code states `- 예외 근거: EX-NNN` in its body.
   - **Approval**: adding an exception outside the designated area (written directly in code) and changing these enforcement rules (this document, the check code) require Lee's GitHub Approve.
4. Normal feature improvements and common-engine bug fixes are not made subject to approval (changes that add no exception line, and changes that remove exceptions, keep the existing auto-merge).
5. Existing development work, including blocking (#1171) and crawling, is not paused by this decision.

## Enforcement (reuses existing mechanisms — no new check system)
| Criterion | Mechanism | Behavior |
|---|---|---|
| Metadata | `scripts/ci/policy-registry.mjs` `exceptionRegistryProblems` (index integrity check in required `checks`) | Validates id format, duplicates, cause, removal condition, scope file existence and basis format; blocks on violation |
| Path + metadata | `scripts/check-pr-ready.mjs` `exceptionProblems` (required `checks`, 2026-11-13 R3) | Adding an exception line in code passes only if the body's `예외 근거: EX-NNN` is in the register and its scope covers that file (replaces the earlier `#issue`-only pass) |
| Approval | `scripts/decision-approval-gate.mjs` `contentRisks` (approval-gate) | A PR adding exception lines in code requires Lee's Approve ("관리 영역 밖 예외 코드 추가"). Changes to this document or the check code already require Lee's Approve via the existing protected paths |
| Supplement (Lee approved 2026-12-03, verified with the 34 cases in #1380) | Same detector in `policy-registry.mjs` + the three mechanisms above + `src/archtest/blocks.ts` | (1) Job-number exceptions: Python `get("id")`/`["id"]` comparisons, number lists with `in`/`includes`, migration SQL `id = N`/`id in (…)`, and workflow yml are blocked (operator SQL in `scripts/ops/jobs` is the one-line official entry and is excluded). (2) Lines comparing company/occupation/region values as literal strings (by variable name, or a value that is a province alias from the policy data or a company marker) are **review needed**: `checks` only warns and lists them (not red); approval-gate sends them to Lee. (3) Copying 6+ consecutive lines (240+ chars) of other code is blocked in `checks`; a short new function whose whole body matches existing code is review needed. (4) Crawler/server direct writes to `/rest/v1/local_jobs` via `requests`/`httpx`/`axios` etc. are blocked by `blocks.test` (jobs are registered only through `ingest_job`). (5) A new reader function (parse/read/extract… + salary/address/company/occupation/phone/region/location) outside the files that already own that domain is review needed as a possible engine bypass. (6) approval-gate false positives for regex `.exec(` and Playwright `$eval(` are removed (child-process `execSync`, string-command `.exec('…')` and `eval(` stay risky). |

## What cannot be decided automatically
- The machine blocks only job-number exceptions, consecutive copies of existing code, and direct writes to the jobs table. Company/occupation/region value comparisons, short function copies and suspected engine bypasses cannot be judged by meaning, so they are only marked review needed (not blocked). Exceptions comparing a generic variable to a plain literal (e.g. `v === 'SAIGON RETRO'`), company names inside regexes (`/KDA/.test(…)`), and separate reader functions that don't follow the naming pattern are not detected; they are covered by the policy index decision code (guarded/confirm), the `지운 것/합친 것` comparison, and review (#1380 34-case table).
- Exceptions added as values in `policy/` data files cannot be identified by the machine; registering them is the author's duty, checked in review.
- Whether a registered cause or removal condition is true, or has been met, is not decided automatically; it is reconciled periodically in the survey issue (#1380).

## Basis
2026-12-03 Lee chat directive "JOBI 덧대기 관리 최종 확정 지시" (consolidating earlier patch-on directives). This document and the check-code changes are confirmed by Lee's GitHub Approve.
