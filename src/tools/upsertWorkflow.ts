import fs from "fs/promises";
import { create } from "xmlbuilder2";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { ToolDefinition } from "../types/index.js";
import {
    SdfObjectNotFoundError,
    deployObjectFromTempProject,
    downloadSdfObjectInTempProject,
    getSaveToProjectSchemaProperty
} from "../utils/objects.js";
import { getProjectRoot } from "../utils/mcp.js";
import { getProjectConfig } from "../utils/project.js";
import { withTempSdfProject } from "../utils/tempSdfProject.js";
import { CUSTOM_FIELD_TYPES } from "../utils/customRecords.js";
import { updateWorkflowSummaryCacheFromXml } from "./viewWorkflow.js";
import {
    UpsertWorkflowInput,
    WORKFLOW_ACTION_TYPES,
    WORKFLOW_KEEP_HISTORY_VALUES,
    WORKFLOW_RELEASE_STATUSES,
    WORKFLOW_TRIGGER_TYPES,
    buildFormulaConditionNode,
    buildOrMergeWorkflowCustomFieldNode,
    buildOrMergeWorkflowStateNode,
    collectWorkflowDependencies,
    formatPipeListForSdf,
    formatScriptIdRefForSdf,
    formatWorkflowRecordTypesForSdf,
    normalizeWorkflowFieldScriptId,
    normalizeWorkflowScriptId,
    normalizeWorkflowStateScriptId,
    normalizeWorkflowTriggerType,
    setNodeTextPreservingAttrs
} from "../utils/workflows.js";

const fileExists = async (targetPath: string): Promise<boolean> => {
    try {
        await fs.access(targetPath);
        return true;
    } catch {
        return false;
    }
};

export const upsertWorkflowTool: ToolDefinition = {
    name: "netsuite_upsert_workflow",
    description:
        "Creates or updates a NetSuite SuiteFlow Workflow (`customworkflow_*`) — including its initiation triggers, workflow custom fields (`custworkflow_*`), states (`workflowstate_*`), state actions (`workflowaction_*`), and state transitions (`workflowtransition_*`) — via an isolated temporary SDF project.\n\n" +
        "HOW IT WORKS:\n" +
        "- Always call `netsuite_view_workflow` before updating an existing workflow in a new session so you know its current states, actions, transitions, and settings.\n" +
        "- Update Flow (workflow already exists in NetSuite): Downloads the existing `<workflow>` SDF XML and merges your changes in-place. Any provided header properties (`name`, `description`, `recordTypes`, `releaseStatus`, `enableLogging`, `keepHistory`, `initOnCreate`, `initOnViewOrUpdate`, `initConditionFormula`, `initSavedSearch`, etc.) are updated. Incoming `workflowFields` (`custworkflow_*`) and `states` (`workflowstate_*`) matching an existing `scriptId` update that item in-place (preserving unexposed XML properties and visual builder conditions), while new states, actions, or transitions are appended.\n" +
        "- Create Flow (workflow does not exist yet): Requires `name`, `recordTypes`, and at least one state in `states` (unless `rawXml` is provided). Defaults `releaseStatus` to `'TESTING'`, `enableLogging` to `true`, and `keepHistory` to `'ALWAYS'`.\n" +
        "- Short State & Button References: In state `transitions`, you can pass short script IDs like `toState: 'workflowstate_approved'` or `button: 'workflowaction_approve_btn'`, and the tool automatically expands them into NetSuite's full hierarchical SDF reference format (`[scriptid=customworkflow_...workflowstate_approved]`).\n" +
        "- Automatic Manifest Dependencies: Automatically registers `<feature required=\"true\">WORKFLOW</feature>` and any referenced custom objects in `manifest.xml`, and optionally saves the deployed XML to the local project (`saveToProject`).",
    meta: {
        isDestructive: true,
        requiresSdf: true,
        category: "workflows"
    },
    inputSchema: {
        type: "object",
        properties: {
            scriptId: {
                type: "string",
                description:
                    "The script ID of the workflow to create or update. Must start with 'customworkflow_' (auto-prepended if omitted)."
            },
            name: {
                type: "string",
                description:
                    "Display name of the workflow. REQUIRED when creating a new workflow; optional when updating an existing workflow."
            },
            description: {
                type: "string",
                description: "(Optional) Description of the workflow."
            },
            recordTypes: {
                oneOf: [
                    { type: "string" },
                    { type: "array", items: { type: "string" } }
                ],
                description:
                    "Target record type(s) for the workflow (e.g., `'SALESORDER'`, `['SALESORDER', 'INVOICE']`, `'CUSTOMER'`, or `'customrecord_my_rec'`). REQUIRED when creating a new workflow; optional when updating."
            },
            releaseStatus: {
                type: "string",
                enum: WORKFLOW_RELEASE_STATUSES,
                description:
                    "(Optional) Workflow release status (`releasestatus`): `'TESTING'` (default on create), `'RELEASED'`, `'NOTINITIATING'`, or `'SUSPENDED'`."
            },
            isInactive: {
                type: "boolean",
                description: "(Optional) Whether the workflow is marked inactive (`isinactive`)."
            },
            enableLogging: {
                type: "boolean",
                description:
                    "(Optional) Whether workflow execution logging is enabled (`enablelogging`). Defaults to `true` when creating a new workflow."
            },
            keepHistory: {
                type: "string",
                enum: WORKFLOW_KEEP_HISTORY_VALUES,
                description:
                    "(Optional) When to keep workflow instance and state history (`keephistory`): `'ALWAYS'` (default on create), `'ONLYWHENTESTING'`, or `'NEVER'`."
            },
            runAsAdmin: {
                type: "boolean",
                description:
                    "(Optional) Whether the workflow executes with Administrator permissions (`runasadmin`). Defaults to `false`."
            },
            initOnCreate: {
                type: "boolean",
                description:
                    "(Optional) Initiate the workflow on record creation (`initoncreate`). Defaults to `true` when creating a new event-based workflow."
            },
            initOnViewOrUpdate: {
                type: "boolean",
                description:
                    "(Optional) Initiate the workflow on record view or update (`initonvieworupdate`)."
            },
            initOnSchedule: {
                type: "boolean",
                description:
                    "(Optional) Initiate the workflow on a schedule using a saved search (`initonschedule`)."
            },
            initTriggerType: {
                type: "string",
                enum: [
                    "ALL",
                    "BEFORELOAD",
                    "BEFORESUBMIT",
                    "AFTERSUBMIT",
                    "BEFORERECORDLOAD",
                    "BEFORERECORDSUBMIT",
                    "AFTERRECORDSUBMIT"
                ],
                description:
                    "(Optional) Event trigger type for workflow initiation (`inittriggertype`, e.g., `'ALL'`, `'BEFORELOAD'`, `'BEFORESUBMIT'`, `'AFTERSUBMIT'`)."
            },
            initEventTypes: {
                oneOf: [
                    { type: "string" },
                    { type: "array", items: { type: "string" } }
                ],
                description:
                    "(Optional) Specific event types that can initiate the workflow (`initeventtypes`, e.g., `['CREATE', 'EDIT', 'APPROVE']`)."
            },
            initContexts: {
                oneOf: [
                    { type: "string" },
                    { type: "array", items: { type: "string" } }
                ],
                description:
                    "(Optional) Execution contexts that can initiate the workflow (`initcontexts`, e.g., `['USERINTERFACE', 'WEBSERVICES', 'CSVIMPORT', 'SUITESCRIPT']`)."
            },
            initSavedSearch: {
                type: "string",
                description:
                    "(Optional) Saved search scriptId (`customsearch_*`) used as the workflow initiation filter (`initsavedsearchcondition`)."
            },
            initConditionFormula: {
                type: "string",
                description:
                    "(Optional) Formula condition string evaluated before initiating the workflow (`initcondition`). Pass `\"\"` to clear an existing formula condition."
            },
            workflowFields: {
                type: "array",
                description:
                    "(Optional) Workflow-level custom fields (`custworkflow_*`) shared across states in this workflow.",
                items: {
                    type: "object",
                    properties: {
                        scriptId: {
                            type: "string",
                            description:
                                "Workflow custom field script ID (`custworkflow_*`; prefix auto-prepended if omitted)."
                        },
                        label: {
                            type: "string",
                            description: "UI label for the workflow custom field (required on create)."
                        },
                        type: {
                            type: "string",
                            enum: CUSTOM_FIELD_TYPES,
                            description: "Field data type (e.g., `'TEXT'`, `'SELECT'`, `'CHECKBOX'`, `'INTEGER'`, `'DATE'`)."
                        },
                        selectRecordType: {
                            type: "string",
                            description:
                                "Required if `type` is `'SELECT'` or `'MULTISELECT'`. Custom record/list scriptId (`customrecord_*`, `customlist_*`) or standard record type (`'employee'`, `'customer'`, etc.)."
                        },
                        description: { type: "string" },
                        helpText: { type: "string" },
                        storeValue: { type: "boolean" },
                        defaultValue: { type: "string" },
                        defaultChecked: { type: "boolean" }
                    },
                    required: ["scriptId"]
                }
            },
            states: {
                type: "array",
                description:
                    "(Optional on update; required on create unless `rawXml` is provided) Array of workflow states (`workflowstate_*`) to create or update in-place.",
                items: {
                    type: "object",
                    properties: {
                        scriptId: {
                            type: "string",
                            description:
                                "State script ID (`workflowstate_*`; prefix auto-prepended if omitted, e.g., `'workflowstate_initial'` or `'workflowstate_pending_approval'`)."
                        },
                        name: {
                            type: "string",
                            description: "State display name (required when creating a new state)."
                        },
                        description: {
                            type: "string",
                            description: "(Optional) State description."
                        },
                        doNotExitWorkflow: {
                            type: "boolean",
                            description:
                                "(Optional) Keep the workflow active in this state rather than exiting when no transitions remain (`donotexitworkflow`)."
                        },
                        positionX: {
                            type: "number",
                            description: "(Optional) X coordinate in the SuiteFlow visual diagram."
                        },
                        positionY: {
                            type: "number",
                            description: "(Optional) Y coordinate in the SuiteFlow visual diagram."
                        },
                        actions: {
                            type: "array",
                            description:
                                "(Optional) Actions (`workflowaction_*`) executed in this state. Existing actions matching `scriptId` are updated in-place; new actions are added.",
                            items: {
                                type: "object",
                                properties: {
                                    scriptId: {
                                        type: "string",
                                        description:
                                            "Action script ID (`workflowaction_*`; prefix auto-prepended if omitted)."
                                    },
                                    actionType: {
                                        type: "string",
                                        enum: WORKFLOW_ACTION_TYPES,
                                        description:
                                            "Action type: `'setFieldValue'`, `'setDisplayType'`, `'setFieldMandatory'`, `'setFieldDisplayLabel'`, `'lockRecord'`, `'addButton'`, `'removeButton'`, `'returnUserError'`, `'showMessage'`, `'confirm'`, `'sendEmail'`, `'goToRecord'`, `'goToPage'`, `'createRecord'`, `'initiateWorkflow'`, `'subscribeToRecord'`, `'customActionScript'`, or `'raw'`."
                                    },
                                    triggerOn: {
                                        type: "string",
                                        enum: WORKFLOW_TRIGGER_TYPES,
                                        description:
                                            "Trigger stage for this action: `'ONENTRY'` (default for most actions), `'ONEXIT'`, `'BEFORELOAD'` (default for `addButton` / `removeButton` / `lockRecord`; alias `'BEFORERECORDLOAD'`), `'BEFORESUBMIT'` (alias `'BEFORERECORDSUBMIT'`), `'AFTERSUBMIT'` (alias `'AFTERRECORDSUBMIT'`), `'BEFOREUSEREDIT'`, `'BEFOREUSERSUBMIT'` (alias `'BEFOREUSERESUBMIT'`), `'AFTERFIELDEDIT'`, `'AFTERFIELDSOURCING'`, or `'SCHEDULED'`."
                                    },
                                    isInactive: { type: "boolean" },
                                    conditionFormula: {
                                        type: "string",
                                        description: "(Optional) Formula condition for executing this action."
                                    },
                                    conditionSavedSearch: {
                                        type: "string",
                                        description: "(Optional) Saved search scriptId (`customsearch_*`) condition."
                                    },
                                    eventTypes: {
                                        oneOf: [
                                            { type: "string" },
                                            { type: "array", items: { type: "string" } }
                                        ]
                                    },
                                    contextTypes: {
                                        oneOf: [
                                            { type: "string" },
                                            { type: "array", items: { type: "string" } }
                                        ]
                                    },
                                    field: {
                                        type: "string",
                                        description:
                                            "(Used by `setFieldValue`, `setDisplayType`, `setFieldMandatory`, `setFieldDisplayLabel`) Target field ID (e.g., `'custbody_approval_status'`, `'custworkflow_approver'`, or standard SDF constant like `'STDBODYMEMO'`)."
                                    },
                                    value: {
                                        type: "string",
                                        description: "(Used by `setFieldValue`) Static text/numeric value (`valuetext`)."
                                    },
                                    valueFormula: {
                                        type: "string",
                                        description: "(Used by `setFieldValue`) Formula expression to compute field value (`valueformula`)."
                                    },
                                    valueField: {
                                        type: "string",
                                        description: "(Used by `setFieldValue`) Source field to copy value from (`valuefield`)."
                                    },
                                    valueSelect: {
                                        type: "string",
                                        description: "(Used by `setFieldValue`) Select/list value reference (`valueselect`)."
                                    },
                                    valueChecked: {
                                        type: "boolean",
                                        description: "(Used by `setFieldValue`) Boolean checkbox value (`valuechecked`)."
                                    },
                                    dynamicValue: {
                                        type: "string",
                                        description: "(Used by `setFieldValue`) Dynamic constant (e.g., `'USER'`, `'TODAY'`, `'NOW'`)."
                                    },
                                    displayType: {
                                        type: "string",
                                        description:
                                            "(Used by `setDisplayType`) UI display mode: `'NORMAL'`, `'DISABLED'`, `'INLINE'`, or `'HIDDEN'`."
                                    },
                                    isMandatory: {
                                        type: "boolean",
                                        description: "(Used by `setFieldMandatory`) Whether the field is required."
                                    },
                                    label: {
                                        type: "string",
                                        description:
                                            "(Used by `addButton` or `setFieldDisplayLabel`) Button label or custom field label."
                                    },
                                    saveRecordFirst: {
                                        type: "boolean",
                                        description: "(Used by `addButton`) Whether clicking the button saves the record first."
                                    },
                                    checkConditionBeforeExecution: {
                                        type: "boolean",
                                        description: "(Used by `addButton`) Whether to re-check conditions when the button is clicked."
                                    },
                                    buttonId: {
                                        type: "string",
                                        description: "(Used by `removeButton`) Standard button ID to remove (e.g., `'EDIT'`, `'APPROVE'`)."
                                    },
                                    errorText: {
                                        type: "string",
                                        description: "(Used by `returnUserError`) Error message shown to the user."
                                    },
                                    messageText: {
                                        type: "string",
                                        description: "(Used by `showMessage` or `confirm`) Message text displayed in the browser."
                                    },
                                    senderType: {
                                        type: "string",
                                        enum: ["SPECIFIC", "USER", "FIELD"],
                                        description: "(Used by `sendEmail`) Sender source type."
                                    },
                                    senderField: {
                                        type: "string",
                                        description: "(Used by `sendEmail`) Field containing the sender."
                                    },
                                    recipientType: {
                                        type: "string",
                                        enum: ["SPECIFIC", "USER", "FIELD", "ADDRESS"],
                                        description: "(Used by `sendEmail`) Recipient source type."
                                    },
                                    recipientField: {
                                        type: "string",
                                        description: "(Used by `sendEmail`) Field containing the recipient."
                                    },
                                    recipientEmail: {
                                        type: "string",
                                        description: "(Used by `sendEmail`) Freeform email address when `recipientType` is `'ADDRESS'`."
                                    },
                                    subject: {
                                        type: "string",
                                        description: "(Used by `sendEmail`) Email subject."
                                    },
                                    body: {
                                        type: "string",
                                        description: "(Used by `sendEmail`) Email body."
                                    },
                                    template: {
                                        type: "string",
                                        description: "(Used by `sendEmail`) Email template scriptId (`custemailtmpl_*`)."
                                    },
                                    includeRecordLink: {
                                        type: "boolean",
                                        description: "(Used by `sendEmail`) Append a link to the record."
                                    },
                                    includeTransaction: {
                                        type: "boolean",
                                        description: "(Used by `sendEmail`) Attach the transaction PDF/HTML."
                                    },
                                    targetWorkflow: {
                                        type: "string",
                                        description: "(Used by `initiateWorkflow`) Target workflow scriptId (`customworkflow_*`)."
                                    },
                                    script: {
                                        type: "string",
                                        description:
                                            "(Used by `customActionScript`) Workflow Action Script scriptId (`customscript_*`)."
                                    },
                                    resultField: {
                                        type: "string",
                                        description:
                                            "(Used by `customActionScript`) Field to store the script's return value."
                                    },
                                    xmlTag: {
                                        type: "string",
                                        description:
                                            "(Optional, used with `actionType: 'raw'`) Exact SDF action XML element tag name."
                                    },
                                    rawProperties: {
                                        type: "object",
                                        description:
                                            "(Optional) Raw SDF XML child properties to merge directly onto the action XML node."
                                    }
                                },
                                required: ["scriptId"]
                            }
                        },
                        transitions: {
                            type: "array",
                            description:
                                "(Optional) Outgoing state transitions (`workflowtransition_*`) from this state to another state.",
                            items: {
                                type: "object",
                                properties: {
                                    scriptId: {
                                        type: "string",
                                        description:
                                            "Transition script ID (`workflowtransition_*`; prefix auto-prepended if omitted)."
                                    },
                                    toState: {
                                        type: "string",
                                        description:
                                            "Destination state scriptId (e.g., `'workflowstate_approved'`). Required when creating a new transition."
                                    },
                                    triggerOn: {
                                        type: "string",
                                        description:
                                            "(Optional) Transition trigger type (e.g., `''`, `'ONENTRY'`, `'ONEXIT'`, `'BEFORELOAD'`, `'BEFORESUBMIT'`, `'AFTERSUBMIT'`, `'SCHEDULED'`)."
                                    },
                                    button: {
                                        type: "string",
                                        description:
                                            "(Optional) Action scriptId of an `addButton` action in this state (e.g., `'workflowaction_approve_btn'`) that triggers this transition when clicked."
                                    },
                                    conditionFormula: {
                                        type: "string",
                                        description:
                                            "(Optional) Formula condition string required for this transition."
                                    },
                                    savedSearch: {
                                        type: "string",
                                        description:
                                            "(Optional) Saved search scriptId (`customsearch_*`) condition for this transition."
                                    },
                                    eventTypes: {
                                        oneOf: [
                                            { type: "string" },
                                            { type: "array", items: { type: "string" } }
                                        ]
                                    },
                                    contextTypes: {
                                        oneOf: [
                                            { type: "string" },
                                            { type: "array", items: { type: "string" } }
                                        ]
                                    }
                                },
                                required: ["scriptId"]
                            }
                        },
                        removeActionIds: {
                            type: "array",
                            items: { type: "string" },
                            description:
                                "(Optional) Array of action scriptIds (`workflowaction_*`) to remove from this state during an update."
                        },
                        removeTransitionIds: {
                            type: "array",
                            items: { type: "string" },
                            description:
                                "(Optional) Array of transition scriptIds (`workflowtransition_*`) to remove from this state during an update."
                        }
                    },
                    required: ["scriptId"]
                }
            },
            removeStateIds: {
                type: "array",
                items: { type: "string" },
                description:
                    "(Optional) Array of state scriptIds (`workflowstate_*`) to remove from the workflow during an update."
            },
            rawXml: {
                type: "string",
                description:
                    "(Optional) Complete `<workflow scriptid=\"customworkflow_...\">...</workflow>` SDF XML string to deploy directly instead of building/merging from JSON properties."
            },
            saveToProject: getSaveToProjectSchemaProperty()
        },
        required: ["scriptId"]
    },
    execute: async (args: UpsertWorkflowInput, server: Server) => {
        try {
            const scriptId = normalizeWorkflowScriptId(args.scriptId);
            const projectRoot = await getProjectRoot(server);
            const projectConfig = await getProjectConfig(projectRoot);

            return await withTempSdfProject(
                {
                    projectRoot,
                    projectConfig,
                    tempDirPrefix: "netsuite-mcp-wf-upsert-"
                },
                async (tempProject) => {
                    // 0. If full rawXml is provided, deploy it directly
                    if (typeof args.rawXml === "string" && args.rawXml.trim() !== "") {
                        const rawXml = args.rawXml.trim();
                        const manifestDependencies = collectWorkflowDependencies(rawXml, scriptId);
                        const output = await deployObjectFromTempProject({
                            tempProject,
                            projectRoot,
                            scriptId,
                            xmlContent: rawXml,
                            manifestDependencies,
                            options: {
                                saveToProject: args.saveToProject,
                                rootElement: "workflow",
                                projectConfig
                            }
                        });
                        updateWorkflowSummaryCacheFromXml(tempProject.sdfId, rawXml, scriptId);
                        return {
                            content: [
                                {
                                    type: "text",
                                    text: `${output}\n[Upsert Summary: Deployed raw SDF <workflow> XML for '${scriptId}']`
                                }
                            ]
                        };
                    }

                    // 1. Check if the workflow already exists in NetSuite via SDF import
                    let existingFilePath: string | null = null;
                    try {
                        const downloadedPath = await downloadSdfObjectInTempProject(
                            tempProject,
                            scriptId,
                            "workflow"
                        );
                        if (await fileExists(downloadedPath)) {
                            existingFilePath = downloadedPath;
                        }
                    } catch (err: any) {
                        if (err instanceof SdfObjectNotFoundError) {
                            existingFilePath = null;
                        } else {
                            throw err;
                        }
                    }

                    const isUpdate = Boolean(existingFilePath);
                    let rootObj: Record<string, any>;
                    let wf: Record<string, any>;

                    if (isUpdate && existingFilePath) {
                        const existingXml = await fs.readFile(existingFilePath, "utf-8");
                        rootObj = create(existingXml).toObject() as Record<string, any>;
                        if (!rootObj.workflow || typeof rootObj.workflow !== "object") {
                            throw new Error(
                                `Could not parse <workflow> root element from downloaded object '${scriptId}'.`
                            );
                        }
                        wf = rootObj.workflow;
                    } else {
                        // Validate required fields for creating a new workflow
                        const missing: string[] = [];
                        if (!args.name || !args.name.trim()) {
                            missing.push("'name'");
                        }
                        if (
                            args.recordTypes === undefined ||
                            (Array.isArray(args.recordTypes) && args.recordTypes.length === 0) ||
                            (typeof args.recordTypes === "string" && !args.recordTypes.trim())
                        ) {
                            missing.push("'recordTypes'");
                        }
                        if (!Array.isArray(args.states) || args.states.length === 0) {
                            missing.push("'states' (at least one state)");
                        }
                        if (missing.length > 0) {
                            throw new Error(
                                `${missing.join(", ")} ${
                                    missing.length === 1 ? "is" : "are"
                                } required when creating a new workflow ('${scriptId}' does not exist in NetSuite yet).`
                            );
                        }

                        wf = {
                            "@scriptid": scriptId,
                            description: "",
                            initcontexts: "",
                            initeventtypes: "",
                            initoncreate: "T",
                            initonvieworupdate: "F",
                            initsavedsearchcondition: "",
                            inittriggertype: "",
                            isinactive: "F",
                            islogenabled: "T",
                            keephistory: "ALWAYS",
                            name: args.name!.trim(),
                            recordtypes: formatWorkflowRecordTypesForSdf(args.recordTypes!),
                            releasestatus: "TESTING",
                            runasadmin: "F",
                            initcondition: {
                                formula: "",
                                type: "VISUAL_BUILDER"
                            }
                        };
                        rootObj = { workflow: wf };
                    }

                    // Strip unsupported root tags if present
                    delete wf.enablelogging;
                    delete wf.initonschedule;
                    delete wf.isscheduled;

                    const setHeaderVal = (key: string, val: string) => {
                        wf[key] = isUpdate ? setNodeTextPreservingAttrs(wf[key], val) : val;
                    };

                    if (args.name !== undefined && args.name.trim() !== "") {
                        setHeaderVal("name", args.name.trim());
                    }
                    if (args.description !== undefined) {
                        setHeaderVal("description", args.description);
                    }
                    if (args.recordTypes !== undefined) {
                        setHeaderVal("recordtypes", formatWorkflowRecordTypesForSdf(args.recordTypes));
                    }
                    if (args.releaseStatus !== undefined) {
                        const status = args.releaseStatus.trim().toUpperCase();
                        setHeaderVal("releasestatus", status);
                    }
                    if (args.isInactive !== undefined) {
                        setHeaderVal("isinactive", args.isInactive ? "T" : "F");
                    }
                    if (args.enableLogging !== undefined) {
                        const flag = args.enableLogging ? "T" : "F";
                        setHeaderVal("islogenabled", flag);
                    }
                    if (args.keepHistory !== undefined) {
                        setHeaderVal("keephistory", args.keepHistory.trim().toUpperCase());
                    }
                    if (args.runAsAdmin !== undefined) {
                        setHeaderVal("runasadmin", args.runAsAdmin ? "T" : "F");
                    }
                    if (args.initOnSchedule === true) {
                        if (args.initOnCreate === undefined) {
                            setHeaderVal("initoncreate", "F");
                        }
                        if (args.initOnViewOrUpdate === undefined) {
                            setHeaderVal("initonvieworupdate", "F");
                        }
                    }
                    if (args.initOnCreate !== undefined) {
                        setHeaderVal("initoncreate", args.initOnCreate ? "T" : "F");
                    }
                    if (args.initOnViewOrUpdate !== undefined) {
                        setHeaderVal("initonvieworupdate", args.initOnViewOrUpdate ? "T" : "F");
                    }
                    if (args.initTriggerType !== undefined) {
                        setHeaderVal(
                            "inittriggertype",
                            normalizeWorkflowTriggerType(args.initTriggerType)
                        );
                    }
                    if (args.initEventTypes !== undefined) {
                        setHeaderVal("initeventtypes", formatPipeListForSdf(args.initEventTypes) ?? "");
                    }
                    if (args.initContexts !== undefined) {
                        setHeaderVal("initcontexts", formatPipeListForSdf(args.initContexts) ?? "");
                    }
                    if (args.initSavedSearch !== undefined) {
                        const ref = args.initSavedSearch.trim()
                            ? formatScriptIdRefForSdf(args.initSavedSearch, "customsearch_")
                            : "";
                        if (args.initOnSchedule === true || wf.initsavedsearchfilter !== undefined) {
                            setHeaderVal("initsavedsearchfilter", ref);
                        } else {
                            setHeaderVal("initsavedsearchcondition", ref);
                        }
                    }
                    if (args.initConditionFormula !== undefined) {
                        const formula = args.initConditionFormula.trim();
                        wf.initcondition = formula
                            ? buildFormulaConditionNode(formula)
                            : { formula: "", type: "VISUAL_BUILDER" };
                    }

                    // 2. Merge workflow-level custom fields (custworkflow_*)
                    let addedWfFields = 0;
                    let updatedWfFields = 0;
                    if (Array.isArray(args.workflowFields) && args.workflowFields.length > 0) {
                        let existingWfFields: Record<string, any>[] = [];
                        const rawWfFields = wf.workflowcustomfields?.workflowcustomfield;
                        if (rawWfFields) {
                            existingWfFields = Array.isArray(rawWfFields)
                                ? [...rawWfFields]
                                : [rawWfFields];
                        }

                        for (const fInput of args.workflowFields) {
                            const normFId = normalizeWorkflowFieldScriptId(fInput.scriptId);
                            const idx = existingWfFields.findIndex(
                                (ef) =>
                                    String(ef?.["@scriptid"] || "")
                                        .trim()
                                        .toLowerCase() === normFId
                            );
                            if (idx >= 0) {
                                existingWfFields[idx] = buildOrMergeWorkflowCustomFieldNode(
                                    fInput,
                                    false,
                                    existingWfFields[idx]
                                );
                                updatedWfFields++;
                            } else {
                                existingWfFields.push(
                                    buildOrMergeWorkflowCustomFieldNode(fInput, false)
                                );
                                addedWfFields++;
                            }
                        }

                        wf.workflowcustomfields = {
                            workflowcustomfield: existingWfFields
                        };
                    }

                    // 3. Merge or build workflow states (workflowstate_*)
                    let existingStates: Record<string, any>[] = [];
                    const rawStates = wf.workflowstates?.workflowstate;
                    if (rawStates) {
                        existingStates = Array.isArray(rawStates) ? [...rawStates] : [rawStates];
                    }

                    if (Array.isArray(args.removeStateIds) && args.removeStateIds.length > 0) {
                        const removeSet = new Set(
                            args.removeStateIds.map((id) => normalizeWorkflowStateScriptId(id))
                        );
                        existingStates = existingStates.filter(
                            (s) => !removeSet.has(String(s?.["@scriptid"] || "").trim().toLowerCase())
                        );
                    }

                    let addedStates = 0;
                    let updatedStates = 0;
                    let totalAddedActions = 0;
                    let totalUpdatedActions = 0;
                    let totalAddedTransitions = 0;
                    let totalUpdatedTransitions = 0;

                    if (Array.isArray(args.states) && args.states.length > 0) {
                        for (let sIdx = 0; sIdx < args.states.length; sIdx++) {
                            const stateInput = args.states[sIdx];
                            const normStateId = normalizeWorkflowStateScriptId(stateInput.scriptId);
                            const existingIdx = existingStates.findIndex(
                                (es) =>
                                    String(es?.["@scriptid"] || "")
                                        .trim()
                                        .toLowerCase() === normStateId
                            );

                            if (existingIdx >= 0) {
                                const built = buildOrMergeWorkflowStateNode(
                                    stateInput,
                                    scriptId,
                                    existingIdx,
                                    existingStates[existingIdx]
                                );
                                existingStates[existingIdx] = built.node;
                                updatedStates++;
                                totalAddedActions += built.addedActions;
                                totalUpdatedActions += built.updatedActions;
                                totalAddedTransitions += built.addedTransitions;
                                totalUpdatedTransitions += built.updatedTransitions;
                            } else {
                                const built = buildOrMergeWorkflowStateNode(
                                    stateInput,
                                    scriptId,
                                    existingStates.length
                                );
                                existingStates.push(built.node);
                                addedStates++;
                                totalAddedActions += built.addedActions;
                                totalUpdatedActions += built.updatedActions;
                                totalAddedTransitions += built.addedTransitions;
                                totalUpdatedTransitions += built.updatedTransitions;
                            }
                        }
                    }

                    if (existingStates.length > 0) {
                        wf.workflowstates = {
                            workflowstate: existingStates
                        };
                    }

                    const finalXml = create({ version: "1.0", encoding: "UTF-8" }, rootObj).end({
                        prettyPrint: true
                    });

                    const manifestDependencies = collectWorkflowDependencies(finalXml, scriptId);

                    const output = await deployObjectFromTempProject({
                        tempProject,
                        projectRoot,
                        scriptId,
                        xmlContent: finalXml,
                        manifestDependencies,
                        options: {
                            saveToProject: args.saveToProject,
                            rootElement: "workflow",
                            projectConfig
                        }
                    });
                    updateWorkflowSummaryCacheFromXml(tempProject.sdfId, finalXml, scriptId);

                    const summaryParts: string[] = [];
                    if (addedStates > 0) summaryParts.push(`added ${addedStates} state(s)`);
                    if (updatedStates > 0) summaryParts.push(`updated ${updatedStates} state(s)`);
                    if (totalAddedActions > 0) summaryParts.push(`added ${totalAddedActions} action(s)`);
                    if (totalUpdatedActions > 0) summaryParts.push(`updated ${totalUpdatedActions} action(s)`);
                    if (totalAddedTransitions > 0) {
                        summaryParts.push(`added ${totalAddedTransitions} transition(s)`);
                    }
                    if (totalUpdatedTransitions > 0) {
                        summaryParts.push(`updated ${totalUpdatedTransitions} transition(s)`);
                    }
                    if (addedWfFields > 0 || updatedWfFields > 0) {
                        summaryParts.push(
                            `workflow custom fields: +${addedWfFields} / ~${updatedWfFields}`
                        );
                    }

                    const opLabel = isUpdate ? `updated '${scriptId}'` : `created '${scriptId}'`;
                    const detailStr =
                        summaryParts.length > 0
                            ? summaryParts.join(", ")
                            : "updated workflow header properties";

                    return {
                        content: [
                            {
                                type: "text",
                                text: `${output}\n[Upsert Summary (${opLabel}): ${detailStr}]`
                            }
                        ]
                    };
                }
            );
        } catch (error: any) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error upserting workflow: ${error.message}`
                    }
                ],
                isError: true
            };
        }
    }
};
