# Upsert Workflow (`netsuite_upsert_workflow`)

[← Back to Tools Overview](../tools-overview.md)

## Description & Usage

`netsuite_upsert_workflow` creates a new NetSuite **SuiteFlow Workflow** (`customworkflow_*`) or updates an existing workflow — including its initiation triggers, workflow custom fields (`custworkflow_*`), states (`workflowstate_*`), state actions (`workflowaction_*`), and state transitions (`workflowtransition_*`) — via an isolated temporary SDF project.

### How Create vs. Update (Upsert) Works

1. **Updating an Existing Workflow:**
   - The tool first attempts to download `<scriptId>.xml` from NetSuite via `suitecloud object:import --type workflow`.
   - If found, it merges your changes into the existing XML:
     - Any provided header properties (`name`, `description`, `recordTypes`, `releaseStatus`, `isInactive`, `enableLogging`, `keepHistory`, `runAsAdmin`, `initOnCreate`, `initOnViewOrUpdate`, `initOnSchedule`, `initTriggerType`, `initEventTypes`, `initContexts`, `initSavedSearch`, `initConditionFormula`) are updated while omitted properties are preserved.
     - Incoming `workflowFields` (`custworkflow_*`) and `states` (`workflowstate_*`) matching an existing `scriptId` update that item **in-place** (preserving unexposed SDF tags and visual builder conditions).
     - Inside each state, incoming `actions` (`workflowaction_*`) and `transitions` (`workflowtransition_*`) matching an existing `scriptId` are updated in-place, new ones are appended, and any IDs listed in `removeActionIds` or `removeTransitionIds` (or top-level `removeStateIds`) are removed.
2. **Creating a New Workflow:**
   - If `<scriptId>` does not exist in NetSuite yet, a new `<workflow>` is created.
   - `name`, `recordTypes`, and at least one state in `states` are required (unless deploying full `rawXml`).
   - Defaults `releaseStatus` to `'TESTING'`, `enableLogging` to `true`, `keepHistory` to `'ALWAYS'`, and automatically calculates visual diagram coordinates (`positionX` / `positionY`) for states when omitted.

### Input Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `scriptId` | `string` | **Yes** | Script ID of the workflow (`customworkflow_*`; auto-prefixed if omitted). |
| `name` | `string` | Conditional | Display name of the workflow. Required on create; optional on update. |
| `description` | `string` | No | Description of the workflow. |
| `recordTypes` | `string` \| `string[]` | Conditional | Target record type(s) (e.g., `'SALESORDER'`, `['SALESORDER', 'INVOICE']`, `'CUSTOMER'`, `'customrecord_my_rec'`). Required on create; optional on update. |
| `releaseStatus` | `"RELEASED"` \| `"TESTING"` \| `"NOTINITIATING"` \| `"SUSPENDED"` | No | Release status (`<releasestatus>`, defaults to `'TESTING'` on create). |
| `isInactive` | `boolean` | No | Mark the workflow inactive (`<isinactive>`). |
| `enableLogging` | `boolean` | No | Enable workflow execution logging (`<islogenabled>`, defaults to `true` on create). |
| `keepHistory` | `"ALWAYS"` \| `"ONLYWHENTESTING"` \| `"NEVER"` | No | History retention setting (`<keephistory>`, defaults to `'ALWAYS'` on create). |
| `runAsAdmin` | `boolean` | No | Execute the workflow with Administrator permissions (`<runasadmin>`). |
| `initOnCreate` / `initOnViewOrUpdate` / `initOnSchedule` | `boolean` | No | Initiation trigger flags. |
| `initTriggerType` / `initEventTypes` / `initContexts` | `string` / `string[]` | No | Initiation trigger stage, event types, and execution contexts. |
| `initSavedSearch` | `string` | No | Saved search scriptId (`customsearch_*`) used as the workflow initiation filter. |
| `initConditionFormula` | `string` | No | Formula condition string evaluated before initiating the workflow. |
| `workflowFields` | `WorkflowCustomFieldInput[]` | No | Workflow-level custom fields (`custworkflow_*`). |
| `states` | `WorkflowStateInput[]` | Conditional | Array of workflow states (`workflowstate_*`), each containing optional `actions` (`workflowaction_*`), `transitions` (`workflowtransition_*`), `stateFields` (`custwfstate_*`), `removeActionIds`, and `removeTransitionIds`. |
| `removeStateIds` | `string[]` | No | Array of state scriptIds (`workflowstate_*`) to remove during an update. |
| `rawXml` | `string` | No | Complete `<workflow scriptid="customworkflow_...">...</workflow>` SDF XML string to deploy directly. |
| `saveToProject` | `boolean` | No | Override whether the deployed `<scriptId>.xml` (and `manifest.xml` dependencies) is copied into your local project (`Objects/`). |

---

## Supported Workflow Action Types (`actionType`)

Inside `states[*].actions[*]`, you can use any of the following `actionType` values:
- `'setFieldValue'` (`<setfieldvalueaction>`) — Sets `field` via `value` (static), `valueFormula` (formula), `valueField` (copy from field), `valueSelect` (select/list reference), `valueChecked` (checkbox), or `dynamicValue` (`'USER'`, `'TODAY'`, `'NOW'`).
- `'setDisplayType'` (`<setdisplaytypeaction>`) — Sets `field` UI `displayType` (`'NORMAL'`, `'DISABLED'`, `'INLINE'`, `'HIDDEN'`).
- `'setFieldMandatory'` (`<setfieldmandatoryaction>`) — Sets `field` `isMandatory` (`true` / `false`).
- `'setFieldDisplayLabel'` (`<setfielddisplaylabelaction>`) — Sets `field` `label`.
- `'lockRecord'` (`<lockrecordaction>`) — Locks the record inside the state.
- `'addButton'` (`<addbuttonaction>`) — Adds a custom workflow button with `label`, `saveRecordFirst`, and `checkConditionBeforeExecution`.
- `'removeButton'` (`<removebuttonaction>`) — Removes a standard button by `buttonId` (e.g., `'EDIT'`, `'APPROVE'`).
- `'returnUserError'` (`<returnusererroraction>`) — Throws a user error with `errorText`.
- `'showMessage'` (`<showmessageaction>`) / `'confirm'` (`<confirmaction>`) — Displays a client message or confirmation prompt with `messageText`.
- `'sendEmail'` (`<sendemailaction>`) — Sends an email using `senderType`/`sender`/`senderField`, `recipientType`/`recipient`/`recipientField`/`recipientEmail`, and `subject` + `body` or `template` (`custemailtmpl_*`).
- `'goToRecord'` (`<gotorecordaction>`) / `'goToPage'` (`<gotopageaction>`) / `'createRecord'` (`<createrecordaction>`).
- `'initiateWorkflow'` (`<initiateworkflowaction>`) — Starts another workflow (`targetWorkflow: 'customworkflow_*'`).
- `'subscribeToRecord'` (`<subscribetorecordaction>`).
- `'customActionScript'` (`<customaction>`) — Executes a Workflow Action Script (`script: 'customscript_*'`) and optionally stores the return value in `resultField`.
- `'raw'` — Escape hatch allowing any SDF action `xmlTag` and `rawProperties`.

---

## Complementary Tools

- **[View Workflow (`netsuite_view_workflow`)](./netsuite_view_workflow.md):** Inspect an existing workflow's states, actions, transitions, and settings before updating it.
- **[Trigger Workflow (`netsuite_trigger_workflow`)](./netsuite_trigger_workflow.md):** Immediately test a deployed workflow in `'TESTING'` mode on a specific record.

---

## Tool Metadata

| Property | Value |
| :--- | :--- |
| **Tool ID** | `netsuite_upsert_workflow` |
| **Human-Readable Name** | Upsert Workflow |
| **Category** | `workflows` (Workflows — SuiteFlow) |
| **Destructive (`isDestructive`)** | **`true`** |
| **Requires SDF (`requiresSdf`)** | **`true`** |
| **Default Availability** | On-demand via `netsuite_manage_toolsets` *(or enabled at startup in the `admin` preset)* |

---

## Inner Workings

1. **Hierarchical Script ID Expansion (`formatStateRefForSdf`, `formatButtonRefForSdf`, `formatWorkflowFieldRefForSdf`):**
   - In NetSuite SDF `<workflow>` XML, state transitions and button triggers require full dot-qualified references.
   - `netsuite_upsert_workflow` automatically expands short IDs:
     - `toState: "workflowstate_approved"` $\rightarrow$ `<tostate>[scriptid=customworkflow_my_wf.workflowstate_approved]</tostate>`
     - `button: "workflowaction_approve_btn"` $\rightarrow$ `<buttonaction>[scriptid=customworkflow_my_wf.workflowstate_pending.workflowaction_approve_btn]</buttonaction>`
     - `field: "custbody_status"` $\rightarrow$ `<field>[scriptid=custbody_status]</field>`
     - `field: "custworkflow_approver"` $\rightarrow$ `<field>[scriptid=customworkflow_my_wf.custworkflow_approver]</field>`

2. **Trigger Group Regrouping & Trigger Alias Normalization (`extractActionsFromStateNode`, `applyActionsToStateNode`, `normalizeWorkflowTriggerType`):**
   - NetSuite SDF groups actions inside each `<workflowstate>` under `<workflowactions triggertype="ONENTRY">`, `<workflowactions triggertype="BEFORELOAD">`, `<workflowactions triggertype="BEFORESUBMIT">`, `<workflowactions triggertype="AFTERSUBMIT">`, etc.
   - Aliases such as `BEFORERECORDLOAD` ($\rightarrow$ `BEFORELOAD`), `BEFORERECORDSUBMIT` ($\rightarrow$ `BEFORESUBMIT`), `AFTERRECORDSUBMIT` ($\rightarrow$ `AFTERSUBMIT`), and `BEFOREUSERESUBMIT` ($\rightarrow$ `BEFOREUSERSUBMIT`) are normalized automatically.
   - During an upsert, the tool unpacks all existing actions across trigger groups, merges/updates by `@scriptid` (even if an action's `triggerOn` stage was changed), removes any `removeActionIds`, and regroups them cleanly by `@triggertype` and action XML tag without emitting `<triggertype>` inside individual action nodes.

3. **Automatic `manifest.xml` Dependency Injection (`collectWorkflowDependencies`):**
   - Scans the final `<workflow>` XML for all `[scriptid=...]` references, strips internal self-references (`customworkflow_<self>.*`), and injects `<feature required="true">WORKFLOW</feature>` plus external object dependencies into `<tempDir>/manifest.xml` before running `suitecloud project:deploy`.
