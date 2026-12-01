# View Workflow (`netsuite_view_workflow`)

[← Back to Tools Overview](../tools-overview.md)

## Description & Usage

`netsuite_view_workflow` inspects an existing NetSuite **SuiteFlow Workflow** (`customworkflow_*`) via SDF inside an isolated temporary SDF project, OR lists and searches existing workflows when `scriptId` is omitted.

### Two Operating Modes

1. **Inspect a Specific Workflow (`scriptId` provided):**
   - Downloads `<scriptId>.xml` from NetSuite via `suitecloud object:import --type workflow` (falling back to your local `Objects/<scriptId>.xml` if not deployed yet) and parses it into the **exact JSON format** accepted by [`netsuite_upsert_workflow`](./netsuite_upsert_workflow.md):
     - **Workflow Header & Initiation Triggers:** `name`, `description`, `recordTypes`, `releaseStatus` (`RELEASED`, `TESTING`, `NOTINITIATING`, `SUSPENDED`), `isInactive`, `enableLogging`, `keepHistory`, `runAsAdmin`, `initOnCreate`, `initOnViewOrUpdate`, `initOnSchedule`, `initTriggerType`, `initEventTypes`, `initContexts`, `initSavedSearch`, and `initConditionFormula`.
     - **Workflow Custom Fields (`workflowFields`):** `custworkflow_*` fields shared across states (`scriptId`, `label`, `type`, `selectRecordType`, `storeValue`, `defaultValue`, etc.).
     - **Workflow States (`states`):** Each `workflowstate_*` with `name`, `description`, `doNotExitWorkflow`, `positionX`, `positionY`, `stateFields` (`custwfstate_*`), `actions` (`workflowaction_*` with `actionType`, `triggerOn`, `conditionFormula`, and action-specific parameters), and `transitions` (`workflowtransition_*` with `toState`, `triggerOn`, `button`, `conditionFormula`, `savedSearch`, etc.).
2. **List / Search Workflows (`scriptId` omitted):**
   - Lists `customworkflow_*` objects in the active NetSuite environment using `suitecloud object:list --type workflow` enriched with workflow header and action summary metadata (`name`, `recordTypes`, `releaseStatus`, `isInactive`, `enableLogging`, `initOnCreate`, `initOnViewOrUpdate`, `statesCount`, `targetFields`, `customActionScripts`) from SuiteQL, local `Objects/*.xml`, or batch SDF XML import, and filters by optional `searchTerm` (matches workflow ID, name, description, record types, `targetFields`, or `customActionScripts`), `recordType` (e.g., `'SALESORDER'`, `'Sales Order'`, `'CUSTOMER'`), `releaseStatus`, and `limit`.

### Input Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `scriptId` | `string` | No | Script ID of the workflow (`customworkflow_*`; prefix auto-prepended if omitted) to download and inspect. Omit to run in list/search mode. |
| `searchTerm` | `string` | No | *(List mode — when `scriptId` is omitted)* Case-insensitive partial search term to filter workflows by `scriptId`, `name`, `description`, `recordType`, `targetFields` (e.g. `'custbody_approval_status'`), or `customActionScripts` (e.g. `'customscript_my_wa'`). |
| `recordType` | `string` | No | *(List mode — when `scriptId` is omitted)* Case-insensitive target record type filter (e.g., `'SALESORDER'`, `'CUSTOMER'`, `'customrecord_my_rec'`). |
| `releaseStatus` | `"RELEASED"` \| `"TESTING"` \| `"NOTINITIATING"` \| `"SUSPENDED"` | No | *(List mode — when `scriptId` is omitted)* Filter listed workflows by release status. |
| `limit` | `number` | No | *(List mode — when `scriptId` is omitted)* Maximum number of matching workflows to return (`1` to `1000`, default: `100`). |
| `includeRawXml` | `boolean` | No | *(View mode — when `scriptId` is provided)* Whether to include the raw SDF `<workflow>` XML string (`rawXml`) alongside the parsed JSON definition. Defaults to `false`. |

---

## Complementary Tools

- **[Upsert Workflow (`netsuite_upsert_workflow`)](./netsuite_upsert_workflow.md):** Always call `netsuite_view_workflow` before updating an existing workflow in a new session to inspect its current state IDs, action IDs, transition IDs, and trigger settings.
- **[Trigger Workflow (`netsuite_trigger_workflow`)](./netsuite_trigger_workflow.md):** Initiate or trigger a workflow state/button action on a specific record after inspecting its `workflowstate_*` and `workflowaction_*` IDs.

---

## Tool Metadata

| Property | Value |
| :--- | :--- |
| **Tool ID** | `netsuite_view_workflow` |
| **Human-Readable Name** | View Workflow |
| **Category** | `workflows` (Workflows — SuiteFlow) |
| **Destructive (`isDestructive`)** | `false` |
| **Requires SDF (`requiresSdf`)** | **`true`** |
| **Default Availability** | On-demand via `netsuite_manage_toolsets` *(or enabled at startup in the `admin` preset)* |

---

## Inner Workings

1. **Mode 1 — Isolated SDF Workflow Import & Local Fallback:**
   - Normalizes `scriptId` via `normalizeWorkflowScriptId` (auto-prepending `customworkflow_` if omitted).
   - Spins up a temporary SDF project (`withTempSdfProject`) and runs:
     ```bash
     suitecloud object:import --type workflow --scriptid <scriptId> --destinationfolder /Objects
     ```
   - Falls back to reading a local `Objects/<scriptId>.xml` file (`source: "local_sdf_only"`) if the workflow has not been deployed to NetSuite yet.

2. **Reverse-Mapping SDF `<workflow>` XML (`parseWorkflowSdfXml` in `src/utils/workflows.ts`):**
   - Parses the `<workflow>` XML via `xmlbuilder2`.
   - Unwraps `[scriptid=...]` references on `<recordtypes>`, `<initsavedsearchcondition>`, `<workflowcustomfield>`, `<workflowstate>`, `<workflowactions>`, and `<workflowtransitions>`.
   - Flattens `<workflowactions triggertype="...">` groups into a single `actions` array per state, tagging each action with its `triggerOn` stage (`ONENTRY`, `BEFOREUSEREDIT`, `BEFORERECORDSUBMIT`, `AFTERRECORDSUBMIT`, etc.) and friendly `actionType` (`setFieldValue`, `setDisplayType`, `setFieldMandatory`, `lockRecord`, `addButton`, `returnUserError`, `sendEmail`, `customActionScript`, etc.).
   - Simplifies hierarchical state and button references on transitions (`[scriptid=customworkflow_foo.workflowstate_bar]` -> `toState: "workflowstate_bar"`) while preserving `rawToState` and `rawButton`.

3. **Mode 2 — Enriched Workflow Listing & Record-Type Filtering (`enrichWorkflowSummariesFromSdf`):**
   - Runs `suitecloud object:list --type workflow` and a concurrent SuiteQL query (`SELECT * FROM workflow`).
   - For any listed workflows whose `recordTypes` / `name` / `releaseStatus` were not returned by SuiteQL, automatically enriches their summary metadata from the in-memory session cache, local `Objects/*.xml` files, or a batch `suitecloud object:import --type workflow` call inside the temporary SDF project.
   - Normalizes `recordType` filters (`"Sales Order"`, `"sales_order"`, `"SALESORDER"`, `"[scriptid=customrecord_foo]"`) so queries like `recordType: "Sales Order"` or `recordType: "SALESORDER"` immediately return all workflows deployed to that record type along with each workflow's `name`, `recordTypes`, `releaseStatus`, `isInactive`, `statesCount`, `targetFields` (fields modified or targeted by actions in the workflow), and `customActionScripts` (Workflow Action Scripts `customscript_*` invoked by the workflow).
