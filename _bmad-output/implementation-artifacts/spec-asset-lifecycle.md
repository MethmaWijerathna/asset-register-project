---
title: 'Asset lifecycle and employee custody'
type: 'feature'
created: '2026-09-12'
status: 'done'
baseline_commit: 'NO_VCS'
route: 'dispatch'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Assets, employees, assignments, maintenance, and warranties have basic lists and create forms, but no working detail/edit actions or coordinated lifecycle transitions.

**Approach:** Deliver a connected asset register: manage inventory and employees, assign and return assets, open and complete maintenance, and monitor linked warranties. Keep the existing visual shell and browser-local persistence for this slice.

## Boundaries & Constraints

**Always:** Support all requested asset fields and states: available, assigned, under_maintenance, damaged, lost_stolen, and retired (displayed as Retired / disposed). Preserve saved records and unrelated datasets. Use stable IDs for relationships. Retain assignment and service history. Show validation failures without losing entered values. Dashboard counts must reflect committed lifecycle actions.

**Never:** Add platform authentication, a backend, supplier CRUD, onboarding/offboarding workflows, approvals, procurement, organization management, bulk imports, or connector authorization in this slice. Do not erase existing storage to install a new schema. Do not permit deleting an asset with related history; offer retirement instead. Do not make network calls or deploy.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected behavior | Error handling |
|---|---|---|---|
| Asset/employee save | Required fields, unique tag/employee ID | Create or edit; retain stable ID | Reject blank values, invalid email, duplicate identifiers |
| Assignment | Available asset, active employee | Active assignment; asset assigned | Reject unavailable asset or duplicate active custody |
| Return | Active assignment | Record return date; release custody | Repeated return cannot duplicate changes |
| Maintenance | Eligible asset, issue/vendor/date | Open service; exclude from available pool | Reject duplicate open service or retired/lost asset |
| Complete service | Open service | Assigned if custody remains, otherwise available | Return during service leaves asset under maintenance |
| Warranty | Asset, provider, ordered dates | Link coverage; compute days remaining | Reject malformed dates or end before start |
| Expiry boundaries | End yesterday/today/+30/+31 days | Expired/expiring/expiring/active | Use calendar dates; refresh across midnight |
| Legacy storage | Name-based relationships | Resolve unique matches to IDs; preserve originals | Ambiguous/unmatched records remain visible for repair; never guess |
| Delete asset | Unreferenced asset, confirmed action | Remove asset | Linked history blocks deletion with explanation |
| Persistence failure | Invalid JSON or storage quota failure | Preserve original stored content; visible recovery/error | Never claim failed writes succeeded |

</frozen-after-approval>

## Code Map

- `src/App.jsx`: `seed`, `useStore`, navigation, active local `Modal`/`Form`, five feature screens, and `Dashboard`. Existing relationships use names; persistence replaces whole JSON. Other page handlers must continue to work.
- `src/components/ui.jsx`: reusable Badge/Card/Table; exported Modal/Form are currently unused by App. Badge classes depend on status strings.
- `src/styles/global.css`: existing application layout and status styles; extend for forms, details, feedback, and mobile layouts.
- `src/lib/utils.js`: filtering and date helpers; leave CSV behavior unchanged.
- `package.json`: Vite build scripts; no current automated tests.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/lifecycle.js` — add pure validation, relationship normalization, lifecycle transitions, and count selectors; update related arrays atomically.
- [x] `src/hooks/useAssetStore.js` — extract persistence with schema handling, safe legacy backup before conversion, and visible load/save failure handling.
- [x] `src/features/lifecycle.jsx` — implement five connected screens, asset/employee details, create/edit forms, confirmation, status filters, return/service actions, and warranty links. Use asset tags and employee IDs in selectors to distinguish duplicate names.
- [x] `src/App.jsx` — integrate store and screens; route all creation entry points through new handlers; update relevant dashboard counts and navigation.
- [x] `src/styles/global.css` — extend existing design with accessible modal focus/Escape behavior, responsive details, error states, and status indicators.
- [x] `src/lib/lifecycle.test.js`, `package.json` — add Node test runner coverage for matrix boundaries, invariants, and legacy normalization; no test framework dependency required.

**Acceptance Criteria:**
- Given inventory, when users create, inspect, edit, filter, or delete an eligible asset, then all specified fields persist and details show related supplier, warranty, assignments, and maintenance.
- Given an employee, when edited or inspected, then employee ID, name, email, title, employment status, and assignment history display correctly after renaming.
- Given lifecycle activity, when assigning, returning, or servicing an asset, then lists, details, and dashboard agree; employees with/without assets are counted by distinct valid employee IDs.
- Given saved records, when the page reloads, then records and relationships survive and unrelated pages retain their datasets.
- Given empty or invalid input, when interacting with a form or filter, then a clear empty state or actionable validation message appears with usable keyboard controls.

## Implementation Notes

Implemented domain transitions, persistence, five screens, and dashboard integration. Eleven Node tests and production build pass. No browser is available through the connected automation surface; visual and interaction checks remain pending. Baseline source snapshot retained because version control is unavailable.

## Spec Change Log

## Review Triage Log

- High — Two-tab writes could overwrite newer data; saving now checks the stored snapshot and asks for reload on conflict.
- High — Invalid unrelated datasets could crash the dashboard after load; normalization validates every consumed collection.
- High — Duplicate or missing record IDs made links and edits ambiguous; invalid IDs now block loading in read-only mode.
- High — Legacy active history could silently replace retired/lost state; normalization now preserves terminal status and reports the conflict.
- Medium — Multiple open legacy maintenance records went unnoticed; normalization now reports them.
- Medium — Unmatched legacy asset custody lacked a clearing path; an explicit asset action now clears that legacy field when no active assignment exists.
- Medium — Missing legacy assignment/service dates blocked return or completion; issues now surface and repair forms accept the missing dates.
- Medium — Active custody for an offboarded employee was unreported; normalization now reports it and allows the original link to be repaired for return.
- Low — A zero purchase cost displayed as missing; detail display now preserves zero.
- Medium — New lifecycle audit entries were generic and lacked durable time; entries now describe the action and store an ISO timestamp.
- Edge-case and verification-gap review agents could not return findings because the agent service reported a usage limit. I checked the reported areas locally; browser interaction verification is pending because no connected browser is available.

## Design Notes

Maintenance and custody are separate: servicing an assigned asset preserves custody. Service status takes precedence until completion. Manual asset edits cannot bypass active custody/service constraints. Offboarding an employee with active custody is blocked with guidance to return assets. Browser-local compatibility conversion is backed up before saving and is reversible; no existing user data is mutated during development.

## Verification

- `node --test src/lib/lifecycle.test.js` — matrix and lifecycle invariant tests pass.
- `npm run build` — production bundle succeeds.
- Browser verification: create/edit/detail asset and employee; assign/return; open/complete service; warranty boundaries and parent links; reload; keyboard modal handling; narrow viewport; verify other pages still render.

