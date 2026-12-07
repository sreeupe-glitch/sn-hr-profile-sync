# sn-hr-profile-sync

Delta-based HR profile sync pattern for ServiceNow HRSD with an error queue instead of log-only failures.

> **Representative portfolio project.** Written independently on a personal developer instance using synthetic data. It is not, and does not contain, code, data, configuration or documents from any employer, client or vendor.

## Business problem
Nightly HR feeds fail quietly: a bad email or an unknown manager ends up in the system log and nobody sees it until a case routes wrong. This pattern validates each worker record, computes only the fields that changed, and writes failures to an error queue with a reason code so they can be shown on a dashboard and re-processed.

## What this demonstrates
HRSD data model, IntegrationHub action design, data-quality handling, operational visibility, testable integration logic.

## Tech stack
ServiceNow (Script Includes, GlideRecord/GlideAggregate, Flow Designer / IntegrationHub, Scripted REST where relevant), JavaScript (ES5 for platform compatibility), Node.js 20+ built-in test runner, GitHub Actions.

## Architecture
```mermaid
flowchart LR
  HR[HR system REST endpoint] -->|nightly| FL[Flow Designer flow]
  FL --> A[IntegrationHub action<br/>HrProfileSyncAction]
  A --> D[HrProfileDelta]
  D -->|creates / updates| P[(sn_hr_core_profile)]
  D -->|failed rows + reason| Q[(error queue table)]
  Q --> DB[Dashboard and re-process]
```

## Repository layout
| Path | What it is |
|---|---|
| `src/HrProfileDelta.js` | Validation, field-level diff, batch processing (ES5). |
| `servicenow/HrProfileSyncAction.js` | IntegrationHub custom action script step. |
| `scripts/generate_synthetic_data.js` | Generates 1,200 synthetic workers (example.com emails) into `data/`; runs automatically before `npm test` and `npm run demo`. |
| `scripts/run_sync.js` | Local dry run that prints the dashboard summary. |
| `test/delta.test.js` | 5 unit tests. |

## Run locally
```bash
git clone https://github.com/sreeupe-glitch/sn-hr-profile-sync.git
cd sn-hr-profile-sync
npm test        # no dependencies to install
npm run check   # syntax check, including the ServiceNow scripts
```

## Use on a ServiceNow developer instance
1. Create a scoped app (or use Studio) on a personal developer instance.
2. Create a Script Include from the file in `src/`, keeping the same name.
3. Add the script(s) in `servicenow/` as described in each file's header.
4. Try it with the synthetic data in `data/`.

## Sample output
```json
{ "creates": 47, "updates": 144, "unchanged": 968, "errors": 41,
  "errors_by_reason": { "BAD_FORMAT": 19, "TERMINATED_WITHOUT_DATE": 12, "UNKNOWN_MANAGER": 11 } }
```
(output of `npm run demo` on the synthetic data set)

## Security considerations
- Synthetic data only; generator is deterministic and uses example.com addresses.
- Raw payload is stored on the error record for re-processing; in a real deployment restrict that table with ACLs because it holds HR data.
- No credentials: the HR endpoint connection belongs in a Connection & Credential alias.

## Limitations and next steps
- The ServiceNow action shows the pattern; field writes for creates and updates are abbreviated.
- Next: a re-process UI action on the error queue and Performance Analytics indicators for error rate.

## License
MIT. See [LICENSE](LICENSE).
