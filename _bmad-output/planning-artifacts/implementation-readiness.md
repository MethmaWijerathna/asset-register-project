# Implementation readiness — Asset Register Project

Date: 2026-09-14
Intent: sprint-planning
Verdict: CONCERNS
Tracking decision: Proceed with concerns recorded, based on the renewed sprint-planning invocation after the findings were presented.

## Scope assessed

Read the final PRD and addendum, architecture spine, DESIGN and EXPERIENCE documents, epics, completed browser-local lifecycle spec, and deferred-work record. The plan contains 8 epics and 46 stories. The completed prototype is a baseline, not evidence that the new Company-backed stories are done.

The epics map all 28 functional requirement identifiers and generally sequence identity, inventory, requests, people workflows, procurement, reporting, data exchange, and connectors coherently. Architecture records Company isolation, ownership, transactions, identity, migration, and handover claims. Deferred technology choices have named implementation stages and need not block sprint tracking by themselves.

## Findings and proposed fixes

1. **Company settings coverage is incomplete.** PRD FR-26 and the epics requirement inventory include Company settings, but Stories 1.1–1.10 do not specify viewing/editing those settings. The architecture's time convention and Story 2.8 depend on a configured Company timezone. Add explicit Company settings acceptance criteria covering Company name, timezone/default, authorization, validation, and audit; record when timezone changes affect warranty calculations. Fix with `bmad-create-epics-and-stories`, with product clarification if additional settings are intended.

2. **Pilot launch validation is not tracked.** PRD SM-1 and SM-2 require at least 98% record accuracy and 90% uncoached completion of at least 20 routine task attempts per pilot Instance. The epic inventory repeats these as NFR-2/NFR-3, but no story or release task owns execution, evidence, or acceptance. Add a release validation task with the stated sampling rules, results, and follow-up for failed thresholds. Fix with `bmad-create-epics-and-stories`.

3. **Onboarding assignment timing conflicts across documents.** EXPERIENCE's “Authorized colleague provisions a new employee,” step 2, says to select an Asset, record its Assignment, and complete handover. Architecture AD-6/AD-9 and Story 4.2 instead require a claim first and creation of active Assignment only after both authenticated confirmations. Update the UX step to explicitly match the claim → confirmations → atomic Assignment sequence. Fix with `bmad-ux`; no new product decision is needed for this wording correction.

## Tracking and execution limitation

Initial tracking was generated at `../implementation-artifacts/sprint-status.yaml`: 8 backlog epics, 46 backlog stories, and 8 optional retrospectives. The standalone lifecycle spec is marked done but is not a matching numbered story file; it did not promote these new implementation stories.

The deterministic script could not execute: `uv` is unavailable and `py -3` reports no installed Python runtime. Tracking was generated manually against the skill's template. All 62 ordered keys were compared against the epic and story headings, and status counts were validated. The script's YAML parser and merge validation could not run in this environment.

Recommended next step: correct these planning gaps before implementing the affected stories, then begin Story 1.1 with `bmad-build`. Rerun sprint planning after the epics change to refresh tracking.
