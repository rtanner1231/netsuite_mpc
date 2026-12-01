# Trigger Workflow (`netsuite_trigger_workflow`)

[← Back to Tools Overview](../tools-overview.md)

## Description & Usage

`netsuite_trigger_workflow` initiates a new NetSuite **SuiteFlow Workflow** instance (`workflow.initiate`) or triggers an existing workflow state/action (`workflow.trigger`) on a target NetSuite record via the `N/workflow` module in the MCP Services RESTlet (`rl_mcp_services.js`).

### Two Operations

1. **Initiate a Workflow Instance (`operation: "initiate"`):**
   - Calls `workflow.initiate({ recordType, recordId, workflowId, defaultValues })` to start a new workflow instance on the specified record and returns `workflowInstanceId`.
   - Default operation when `stateId` and `actionId` are omitted.
2. **Trigger a Workflow or Button/Action (`operation: "trigger"`):**
   - Calls `workflow.trigger({ recordType, recordId, workflowId, stateId, actionId })` to trigger a workflow evaluation or execute a specific action/button (`workflowaction_*`) inside a state (`workflowstate_*`) on the target record.
   - Default operation when `stateId` or `actionId` is provided.

### Input Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `recordType` | `string` | **Yes** | Target NetSuite record type (e.g., `'salesorder'`, `'customer'`, `'invoice'`, or `'customrecord_my_rec'`). |
| `recordId` | `number` \| `string` | **Yes** | Numeric internal ID of the target record. |
| `workflowId` | `string` \| `number` | **Yes** | Script ID (`customworkflow_*`; prefix auto-prepended if omitted) or numeric internal ID of the workflow. |
| `operation` | `"initiate"` \| `"trigger"` | No | Operation to run. Defaults to `'trigger'` when `actionId` or `stateId` is provided, and `'initiate'` otherwise. |
| `stateId` | `string` \| `number` | No | *(Used with `operation: 'trigger'`)* Script ID (`workflowstate_*`; prefix auto-prepended if omitted) or numeric internal ID of the workflow state. |
| `actionId` | `string` \| `number` | No | *(Used with `operation: 'trigger'`)* Script ID (`workflowaction_*`; prefix auto-prepended if omitted) or numeric internal ID of the workflow action/button to trigger. |
| `defaultValues` | `Record<string, any>` | No | *(Used with `operation: 'initiate'`)* Optional key-value pairs of default values passed to `workflow.initiate`. |

---

## Complementary Tools

- **[View Workflow (`netsuite_view_workflow`)](./netsuite_view_workflow.md):** Inspect a workflow's `workflowstate_*` and `workflowaction_*` script IDs before triggering a specific state or button action.
- **[Upsert Workflow (`netsuite_upsert_workflow`)](./netsuite_upsert_workflow.md):** Deploy or update a workflow in `'TESTING'` mode, then immediately test it on a sample record using `netsuite_trigger_workflow`.
- **[Load Record Sample (`netsuite_load_record_sample`)](./netsuite_load_record_sample.md):** Load the target record before and after triggering the workflow to verify field updates or status changes.

---

## Tool Metadata

| Property | Value |
| :--- | :--- |
| **Tool ID** | `netsuite_trigger_workflow` |
| **Human-Readable Name** | Trigger Workflow |
| **Category** | `workflows` (Workflows — SuiteFlow) |
| **Destructive (`isDestructive`)** | **`true`** |
| **Requires SDF (`requiresSdf`)** | `false` |
| **Default Availability** | On-demand via `netsuite_manage_toolsets` *(or enabled at startup in the `admin` preset)* |

---

## Inner Workings

1. **ID Normalization (`normalizeWorkflowComponentId` in `netsuitescripts/rl_mcp_services.js`):**
   - Accepts numeric internal IDs, simple script IDs (`customworkflow_foo`, `workflowstate_1`, `workflowaction_approve`), unprefixed names (`so_approval` -> `customworkflow_so_approval`), or full SDF `[scriptid=customworkflow_foo.workflowstate_1.workflowaction_approve]` references (automatically extracting the leaf component script ID required by `N/workflow`).
2. **RESTlet Execution (`handleTriggerWorkflow`):**
   - Invokes `workflow.initiate(...)` or `workflow.trigger(...)` inside `rl_mcp_services.js`, measuring execution time (`timeElapsedMS`) and SuiteScript governance usage (`governanceUsed`), and returns the resulting `workflowInstanceId`.
