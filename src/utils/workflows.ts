import { create } from "xmlbuilder2";
import { ManifestDependencies } from "./deploy.js";
import {
    CUSTOM_FIELD_TYPES,
    CustomFieldType,
    getSelectRecordType,
    standardRecordSdfIds
} from "./customRecords.js";
import { CustomFieldDisplayTypeInput, normalizeDisplayType } from "./customFields.js";

export type WorkflowReleaseStatus = "RELEASED" | "TESTING" | "NOTINITIATING" | "SUSPENDED";
export const WORKFLOW_RELEASE_STATUSES: WorkflowReleaseStatus[] = [
    "RELEASED",
    "TESTING",
    "NOTINITIATING",
    "SUSPENDED"
];

export type WorkflowKeepHistory = "ALWAYS" | "NEVER" | "ONLYWHENTESTING";
export const WORKFLOW_KEEP_HISTORY_VALUES: WorkflowKeepHistory[] = [
    "ALWAYS",
    "NEVER",
    "ONLYWHENTESTING"
];

export type WorkflowTriggerType =
    | "ONENTRY"
    | "ONEXIT"
    | "BEFORELOAD"
    | "BEFORESUBMIT"
    | "AFTERSUBMIT"
    | "BEFOREUSEREDIT"
    | "BEFOREUSERSUBMIT"
    | "AFTERFIELDEDIT"
    | "AFTERFIELDSOURCING"
    | "SCHEDULED"
    | "BEFORERECORDLOAD"
    | "BEFORERECORDSUBMIT"
    | "AFTERRECORDSUBMIT"
    | "BEFOREUSERESUBMIT";

export const WORKFLOW_TRIGGER_TYPES: WorkflowTriggerType[] = [
    "ONENTRY",
    "ONEXIT",
    "BEFORELOAD",
    "BEFORESUBMIT",
    "AFTERSUBMIT",
    "BEFOREUSEREDIT",
    "BEFOREUSERSUBMIT",
    "AFTERFIELDEDIT",
    "AFTERFIELDSOURCING",
    "SCHEDULED",
    "BEFORERECORDLOAD",
    "BEFORERECORDSUBMIT",
    "AFTERRECORDSUBMIT",
    "BEFOREUSERESUBMIT"
];

/**
 * Normalizes a workflow trigger stage string to NetSuite SDF's exact `<workflowactions triggertype="...">`
 * and `<workflowtransition><triggertype>` values (e.g., `BEFORERECORDLOAD` -> `BEFORELOAD`,
 * `BEFORERECORDSUBMIT` -> `BEFORESUBMIT`, `AFTERRECORDSUBMIT` -> `AFTERSUBMIT`).
 */
export const normalizeWorkflowTriggerType = (rawTrigger?: string): string => {
    const upper = (rawTrigger || "").trim().toUpperCase();
    if (!upper) return "";
    const aliases: Record<string, string> = {
        BEFORERECORDLOAD: "BEFORELOAD",
        BEFORE_RECORD_LOAD: "BEFORELOAD",
        BEFORE_LOAD: "BEFORELOAD",
        BEFORERECORDSUBMIT: "BEFORESUBMIT",
        BEFORE_RECORD_SUBMIT: "BEFORESUBMIT",
        BEFORE_SUBMIT: "BEFORESUBMIT",
        AFTERRECORDSUBMIT: "AFTERSUBMIT",
        AFTER_RECORD_SUBMIT: "AFTERSUBMIT",
        AFTER_SUBMIT: "AFTERSUBMIT",
        BEFOREUSERESUBMIT: "BEFOREUSERSUBMIT",
        BEFORE_USER_SUBMIT: "BEFOREUSERSUBMIT",
        BEFORE_USER_EDIT: "BEFOREUSEREDIT",
        ON_ENTRY: "ONENTRY",
        ON_EXIT: "ONEXIT",
        AFTER_FIELD_EDIT: "AFTERFIELDEDIT",
        AFTER_FIELD_SOURCING: "AFTERFIELDSOURCING"
    };
    return aliases[upper] || upper;
};

export type WorkflowActionType =
    | "setFieldValue"
    | "setDisplayType"
    | "setFieldMandatory"
    | "setFieldDisplayLabel"
    | "lockRecord"
    | "addButton"
    | "removeButton"
    | "returnUserError"
    | "showMessage"
    | "confirm"
    | "sendEmail"
    | "goToRecord"
    | "goToPage"
    | "createRecord"
    | "initiateWorkflow"
    | "subscribeToRecord"
    | "customActionScript"
    | "raw";

export const WORKFLOW_ACTION_TYPES: WorkflowActionType[] = [
    "setFieldValue",
    "setDisplayType",
    "setFieldMandatory",
    "setFieldDisplayLabel",
    "lockRecord",
    "addButton",
    "removeButton",
    "returnUserError",
    "showMessage",
    "confirm",
    "sendEmail",
    "goToRecord",
    "goToPage",
    "createRecord",
    "initiateWorkflow",
    "subscribeToRecord",
    "customActionScript",
    "raw"
];

export const ACTION_XML_TAG_BY_TYPE: Record<Exclude<WorkflowActionType, "raw">, string> = {
    setFieldValue: "setfieldvalueaction",
    setDisplayType: "setdisplaytypeaction",
    setFieldMandatory: "setfieldmandatoryaction",
    setFieldDisplayLabel: "setfielddisplaylabelaction",
    lockRecord: "lockrecordaction",
    addButton: "addbuttonaction",
    removeButton: "removebuttonaction",
    returnUserError: "returnusererroraction",
    showMessage: "showmessageaction",
    confirm: "confirmaction",
    sendEmail: "sendemailaction",
    goToRecord: "gotorecordaction",
    goToPage: "gotopageaction",
    createRecord: "createrecordaction",
    initiateWorkflow: "initiateworkflowaction",
    subscribeToRecord: "subscribetorecordaction",
    customActionScript: "customaction"
};

export const ACTION_TYPE_BY_XML_TAG: Record<string, WorkflowActionType> = (() => {
    const map: Record<string, WorkflowActionType> = {};
    for (const [type, tag] of Object.entries(ACTION_XML_TAG_BY_TYPE)) {
        map[tag] = type as WorkflowActionType;
    }
    return map;
})();

export const ALL_KNOWN_ACTION_XML_TAGS: string[] = [
    "setfieldvalueaction",
    "setdisplaytypeaction",
    "setfieldmandatoryaction",
    "setfielddisplaylabelaction",
    "lockrecordaction",
    "addbuttonaction",
    "removebuttonaction",
    "returnusererroraction",
    "showmessageaction",
    "confirmaction",
    "sendemailaction",
    "gotorecordaction",
    "gotopageaction",
    "createrecordaction",
    "initiateworkflowaction",
    "subscribetorecordaction",
    "customaction",
    "sendcampaignemailaction",
    "transformrecordaction",
    "deletecurrentrecordaction",
    "clearfieldvalueaction"
];

export interface WorkflowCustomFieldInput {
    scriptId: string;
    label?: string;
    type?: CustomFieldType;
    selectRecordType?: string;
    description?: string;
    helpText?: string;
    storeValue?: boolean;
    defaultValue?: string;
    defaultChecked?: boolean;
    dynamicDefault?: string;
    isFormula?: boolean;
    displayType?: CustomFieldDisplayTypeInput;
}

export interface WorkflowActionFieldValueMapping {
    field: string;
    value?: string;
    formula?: string;
    valueField?: string;
    valueSelect?: string;
    isChecked?: boolean;
}

export interface WorkflowActionInput {
    scriptId: string;
    actionType?: WorkflowActionType;
    xmlTag?: string;
    triggerOn?: WorkflowTriggerType;
    isInactive?: boolean;
    conditionFormula?: string;
    conditionSavedSearch?: string;
    eventTypes?: string | string[];
    contextTypes?: string | string[];
    clientTriggerFields?: string | string[];
    // setFieldValue / setDisplayType / setFieldMandatory / setFieldDisplayLabel
    field?: string;
    value?: string;
    valueFormula?: string;
    valueField?: string;
    valueSelect?: string;
    valueChecked?: boolean;
    valueDate?: string;
    dynamicValue?: string;
    displayType?: string;
    isMandatory?: boolean;
    label?: string;
    // lockRecord
    // addButton / removeButton
    buttonId?: string;
    saveRecordFirst?: boolean;
    checkConditionBeforeExecution?: boolean;
    // returnUserError / showMessage / confirm
    errorText?: string;
    messageText?: string;
    // sendEmail
    sender?: string;
    senderType?: "SPECIFIC" | "USER" | "FIELD";
    senderField?: string;
    recipient?: string;
    recipientType?: "SPECIFIC" | "USER" | "FIELD" | "ADDRESS";
    recipientField?: string;
    recipientEmail?: string;
    subject?: string;
    body?: string;
    template?: string;
    useTemplate?: boolean;
    includeRecordLink?: boolean;
    includeTransaction?: boolean;
    // createRecord / goToRecord
    recordType?: string;
    recordIdField?: string;
    isOpenRecord?: boolean;
    fieldValues?: WorkflowActionFieldValueMapping[];
    // initiateWorkflow
    targetWorkflow?: string;
    // customActionScript (<customaction>)
    script?: string;
    resultField?: string;
    parameters?: Record<string, string>;
    // raw escape hatch
    rawProperties?: Record<string, any>;
}

export interface WorkflowTransitionInput {
    scriptId: string;
    toState?: string;
    triggerOn?: string;
    button?: string;
    conditionFormula?: string;
    savedSearch?: string;
    eventTypes?: string | string[];
    contextTypes?: string | string[];
    waitForWorkflow?: string;
    waitForWorkflowState?: string;
    delayDuration?: number;
    delayUnit?: "HOUR" | "DAY" | "MINUTE";
}

export interface WorkflowStateInput {
    scriptId: string;
    name?: string;
    description?: string;
    doNotExitWorkflow?: boolean;
    positionX?: number;
    positionY?: number;
    stateFields?: WorkflowCustomFieldInput[];
    actions?: WorkflowActionInput[];
    transitions?: WorkflowTransitionInput[];
    removeActionIds?: string[];
    removeTransitionIds?: string[];
}

export interface UpsertWorkflowInput {
    scriptId: string;
    name?: string;
    description?: string;
    recordTypes?: string | string[];
    releaseStatus?: WorkflowReleaseStatus;
    isInactive?: boolean;
    enableLogging?: boolean;
    keepHistory?: WorkflowKeepHistory;
    runAsAdmin?: boolean;
    initOnCreate?: boolean;
    initOnViewOrUpdate?: boolean;
    initOnSchedule?: boolean;
    initTriggerType?: string;
    initEventTypes?: string | string[];
    initContexts?: string | string[];
    initSavedSearch?: string;
    initConditionFormula?: string;
    workflowFields?: WorkflowCustomFieldInput[];
    states?: WorkflowStateInput[];
    removeStateIds?: string[];
    rawXml?: string;
    saveToProject?: boolean;
}

// Build reverse map from negative NetSuite internal record type ID (e.g. "-2") -> canonical name (e.g. "customer")
const STANDARD_RECORD_NAME_BY_SDF_ID: Record<string, string> = (() => {
    const map: Record<string, string> = {};
    for (const [name, numId] of Object.entries(standardRecordSdfIds)) {
        const key = String(numId);
        if (!map[key] && name === name.toLowerCase()) {
            map[key] = name;
        }
    }
    return map;
})();

const stripXmlAndBrackets = (raw: string): string => {
    let id = (raw || "").trim();
    if (id.toLowerCase().endsWith(".xml")) {
        id = id.slice(0, -".xml".length);
    }
    const bracketMatch = id.match(/^\[scriptid=([^\]]+)\]$/i);
    if (bracketMatch && bracketMatch[1]) {
        id = bracketMatch[1].trim();
    }
    return id.trim();
};

const normalizePrefixedId = (
    rawId: string,
    prefix: string,
    label: string,
    maxLength = 40
): string => {
    let id = stripXmlAndBrackets(rawId);
    if (!id) {
        throw new Error(`${label} 'scriptId' is required.`);
    }

    // If a dot-qualified scriptid was passed (e.g. customworkflow_foo.workflowstate_bar), take the last segment
    if (id.includes(".")) {
        const parts = id.split(".").filter(Boolean);
        id = parts[parts.length - 1];
    }

    id = id.toLowerCase();
    if (!/^[a-z0-9_]+$/.test(id)) {
        throw new Error(
            `Invalid ${label} scriptId '${id}'. Only lowercase letters, numbers, and underscores are allowed.`
        );
    }

    const prefixBase = prefix.endsWith("_") ? prefix.slice(0, -1) : prefix;
    if (!id.startsWith(prefix) && !id.startsWith(prefixBase)) {
        id = `${prefix}${id.replace(/^_+/, "")}`;
    } else if (id.startsWith(prefixBase) && !id.startsWith(prefix) && prefix.endsWith("_")) {
        // Allow NetSuite auto-generated non-underscore IDs like workflowstate1 or workflowaction12
        const rest = id.slice(prefixBase.length);
        if (!/^\d+$/.test(rest)) {
            id = `${prefix}${rest.replace(/^_+/, "")}`;
        }
    }

    if (id === prefix || id === prefixBase) {
        throw new Error(`${label} scriptId '${id}' must include an identifier after prefix '${prefix}'.`);
    }

    if (id.length > maxLength) {
        throw new Error(
            `${label} scriptId '${id}' is ${id.length} characters long, exceeding the NetSuite SDF limit of ${maxLength} characters.`
        );
    }

    return id;
};

export const normalizeWorkflowScriptId = (rawScriptId: string): string =>
    normalizePrefixedId(rawScriptId, "customworkflow_", "Workflow", 40);

export const normalizeWorkflowStateScriptId = (rawScriptId: string): string =>
    normalizePrefixedId(rawScriptId, "workflowstate_", "Workflow state", 40);

export const normalizeWorkflowActionScriptId = (rawScriptId: string): string =>
    normalizePrefixedId(rawScriptId, "workflowaction_", "Workflow action", 40);

export const normalizeWorkflowTransitionScriptId = (rawScriptId: string): string =>
    normalizePrefixedId(rawScriptId, "workflowtransition_", "Workflow transition", 40);

export const normalizeWorkflowFieldScriptId = (rawScriptId: string): string =>
    normalizePrefixedId(rawScriptId, "custworkflow_", "Workflow custom field", 40);

export const normalizeWorkflowStateFieldScriptId = (rawScriptId: string): string =>
    normalizePrefixedId(rawScriptId, "custwfstate_", "Workflow state custom field", 40);

export const extractNodeText = (node: any): string | undefined => {
    if (node === undefined || node === null) return undefined;
    if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") {
        return String(node);
    }
    if (Array.isArray(node)) {
        const parts = node
            .map((item) => extractNodeText(item))
            .filter((part): part is string => part !== undefined && part !== "");
        return parts.join("");
    }
    if (typeof node === "object") {
        if (node["#"] !== undefined && node["#"] !== null) {
            return Array.isArray(node["#"])
                ? extractNodeText(node["#"])
                : String(node["#"]);
        }
        if (node["$"] !== undefined && node["$"] !== null) {
            return Array.isArray(node["$"])
                ? extractNodeText(node["$"])
                : String(node["$"]);
        }
        if (node["#text"] !== undefined && node["#text"] !== null) {
            return String(node["#text"]);
        }
        if (node["__cdata"] !== undefined && node["__cdata"] !== null) {
            return String(node["__cdata"]);
        }
        return "";
    }
    return undefined;
};

export const parseSdfBool = (node: any): boolean | undefined => {
    const text = extractNodeText(node);
    if (text === undefined) return undefined;
    const upper = text.trim().toUpperCase();
    if (upper === "T" || upper === "TRUE") return true;
    if (upper === "F" || upper === "FALSE") return false;
    return undefined;
};

export const parseSdfInt = (node: any): number | undefined => {
    const text = extractNodeText(node);
    if (text === undefined || !text.trim()) return undefined;
    const num = Number(text.trim());
    return Number.isFinite(num) ? Math.trunc(num) : undefined;
};

export const setNodeTextPreservingAttrs = (existingNode: any, newText: string | null): any => {
    if (newText === null) return null;
    if (existingNode && typeof existingNode === "object" && !Array.isArray(existingNode)) {
        return {
            ...existingNode,
            "#": newText
        };
    }
    return newText;
};

/**
 * Formats an array or pipe-separated string of workflow record types into SDF's `<recordtypes>` value.
 * Standard record types in SDF `<workflow><recordtypes>` are uppercase (e.g., `SALESORDER`, `CUSTOMER`, `INVOICE|CASHREFUND`),
 * while custom records use `[scriptid=customrecord_*]`.
 */
export const formatWorkflowRecordTypesForSdf = (input: string | string[]): string => {
    const rawList = Array.isArray(input)
        ? input
        : String(input)
              .split(/[|,]/)
              .map((s) => s.trim())
              .filter(Boolean);

    if (rawList.length === 0) {
        throw new Error("'recordTypes' must specify at least one target record type.");
    }

    const formatted = rawList.map((item) => {
        const trimmed = item.trim();
        if (!trimmed) return "";
        if (/^\[scriptid=[^\]]+\]$/i.test(trimmed)) {
            const inner = trimmed.slice("[scriptid=".length, -1).trim().toLowerCase();
            return `[scriptid=${inner}]`;
        }
        const lower = trimmed.toLowerCase();
        if (lower.startsWith("customrecord_") || lower.startsWith("customtransaction_")) {
            return `[scriptid=${lower}]`;
        }
        return trimmed.toUpperCase().replace(/[\s_-]+/g, "");
    }).filter(Boolean);

    if (formatted.length === 0) {
        throw new Error("'recordTypes' must specify at least one non-empty target record type.");
    }

    return formatted.join("|");
};

export const parseWorkflowRecordTypesFromSdf = (rawText?: string): string[] => {
    if (!rawText || !rawText.trim()) return [];
    return rawText
        .split("|")
        .map((part) => {
            const trimmed = part.trim();
            const match = trimmed.match(/^\[scriptid=([^\]]+)\]$/i);
            if (match && match[1]) {
                return match[1].trim().toLowerCase();
            }
            return trimmed;
        })
        .filter(Boolean);
};

export const formatPipeListForSdf = (input?: string | string[]): string | undefined => {
    if (input === undefined || input === null) return undefined;
    const list = Array.isArray(input)
        ? input
        : String(input)
              .split(/[|,]/)
              .map((s) => s.trim())
              .filter(Boolean);
    return list.map((s) => s.trim().toUpperCase()).join("|");
};

export const parsePipeListFromSdf = (rawText?: string): string[] | undefined => {
    if (rawText === undefined || rawText === null) return undefined;
    const trimmed = rawText.trim();
    if (!trimmed) return [];
    return trimmed
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean);
};

/**
 * Formats a field reference for SDF workflow actions (e.g. `STDENTITYCOMPANYNAME`, `STDBODYSTATUS`, or `[scriptid=custbody_foo]`).
 */
export const formatWorkflowFieldRefForSdf = (
    rawField: string,
    workflowScriptId?: string,
    stateScriptId?: string
): string => {
    const trimmed = (rawField || "").trim();
    if (!trimmed) return "";
    if (/^\[scriptid=[^\]]+\]$/i.test(trimmed)) {
        return trimmed;
    }
    const lower = trimmed.toLowerCase();
    if (lower.startsWith("custworkflow_") && workflowScriptId) {
        return `[scriptid=${workflowScriptId.toLowerCase()}.${lower}]`;
    }
    if (lower.startsWith("custwfstate_") && workflowScriptId && stateScriptId) {
        return `[scriptid=${workflowScriptId.toLowerCase()}.${stateScriptId.toLowerCase()}.${lower}]`;
    }
    if (
        lower.startsWith("custbody_") ||
        lower.startsWith("custcol_") ||
        lower.startsWith("custentity_") ||
        lower.startsWith("custitem_") ||
        lower.startsWith("custevent_") ||
        lower.startsWith("custrecord_") ||
        lower.startsWith("custitemnumber_") ||
        lower.startsWith("customrecord_")
    ) {
        return `[scriptid=${lower}]`;
    }
    return trimmed.toUpperCase();
};

export const formatScriptIdRefForSdf = (rawRef: string, defaultPrefix?: string): string => {
    const trimmed = (rawRef || "").trim();
    if (!trimmed) return "";
    if (/^\[scriptid=[^\]]+\]$/i.test(trimmed)) {
        return trimmed;
    }
    if (/^-?\d+$/.test(trimmed)) {
        return trimmed;
    }
    let lower = trimmed.toLowerCase();
    if (defaultPrefix && !lower.startsWith(defaultPrefix) && /^[a-z0-9_]+$/.test(lower)) {
        lower = `${defaultPrefix}${lower.replace(/^_+/, "")}`;
    }
    if (
        lower.startsWith("custom") ||
        lower.startsWith("cust") ||
        lower.startsWith("workflow")
    ) {
        return `[scriptid=${lower}]`;
    }
    return trimmed;
};

export const formatStateRefForSdf = (rawStateId: string, workflowScriptId: string): string => {
    const trimmed = (rawStateId || "").trim();
    if (!trimmed) {
        throw new Error("Transition 'toState' cannot be empty.");
    }
    if (/^\[scriptid=[^\]]+\]$/i.test(trimmed)) {
        return trimmed;
    }
    const normalizedStateId = normalizeWorkflowStateScriptId(trimmed);
    return `[scriptid=${workflowScriptId.toLowerCase()}.${normalizedStateId}]`;
};

export const formatButtonRefForSdf = (
    rawButtonId: string,
    workflowScriptId: string,
    stateScriptId: string
): string => {
    const trimmed = (rawButtonId || "").trim();
    if (!trimmed) return "";
    if (/^\[scriptid=[^\]]+\]$/i.test(trimmed)) {
        return trimmed;
    }
    if (trimmed.toUpperCase().startsWith("STD")) {
        return trimmed.toUpperCase();
    }
    const normalizedActionId = normalizeWorkflowActionScriptId(trimmed);
    return `[scriptid=${workflowScriptId.toLowerCase()}.${stateScriptId.toLowerCase()}.${normalizedActionId}]`;
};

export const simplifyScriptIdRefForOutput = (rawNode: any): string | undefined => {
    const text = extractNodeText(rawNode)?.trim();
    if (!text) return undefined;
    const match = text.match(/^\[scriptid=([^\]]+)\]$/i);
    if (match && match[1]) {
        return match[1].trim();
    }
    return text;
};

export const buildFormulaConditionNode = (formula?: string): Record<string, any> => {
    const trimmed = (formula || "").trim();
    return {
        formula: trimmed,
        type: "FORMULA"
    };
};

export const parseConditionNodeForOutput = (
    condNode: any
): { formula?: string; type?: string; rawCondition?: any } | undefined => {
    if (!condNode || typeof condNode !== "object") return undefined;
    const formula = extractNodeText(condNode.formula);
    const type = extractNodeText(condNode.type);
    const hasParameters = Boolean(condNode.parameters && Object.keys(condNode.parameters).length > 0);
    if (!formula && !hasParameters) return undefined;
    return {
        ...(formula ? { formula } : {}),
        ...(type ? { type } : {}),
        ...(hasParameters ? { rawCondition: condNode } : {})
    };
};

/**
 * Parses a `<workflowcustomfield>` or `<workflowstatecustomfield>` node for output.
 */
export const parseWorkflowCustomFieldNode = (fieldNode: Record<string, any>): Record<string, any> => {
    const scriptId = String(fieldNode["@scriptid"] || "").trim().toLowerCase();
    const label = extractNodeText(fieldNode.label);
    const type = extractNodeText(fieldNode.fieldtype);
    const description = extractNodeText(fieldNode.description);
    const helpText = extractNodeText(fieldNode.help);
    const rawSelect = extractNodeText(fieldNode.selectrecordtype)?.trim();
    let selectRecordType: string | undefined;
    if (rawSelect) {
        const bracketMatch = rawSelect.match(/^\[scriptid=([^\]]+)\]$/i);
        if (bracketMatch && bracketMatch[1]) {
            selectRecordType = bracketMatch[1].trim().toLowerCase();
        } else if (STANDARD_RECORD_NAME_BY_SDF_ID[rawSelect]) {
            selectRecordType = STANDARD_RECORD_NAME_BY_SDF_ID[rawSelect];
        } else {
            selectRecordType = rawSelect;
        }
    }
    const storeValue = parseSdfBool(fieldNode.storevalue);
    const displayType = extractNodeText(fieldNode.displaytype);
    const defaultValue = extractNodeText(fieldNode.defaultvalue);
    const defaultChecked = parseSdfBool(fieldNode.defaultchecked);
    const dynamicDefault = extractNodeText(fieldNode.dynamicdefault);
    const isFormula = parseSdfBool(fieldNode.isformula);

    return {
        scriptId,
        ...(label !== undefined ? { label } : {}),
        ...(type !== undefined ? { type } : {}),
        ...(selectRecordType !== undefined && selectRecordType !== "" ? { selectRecordType } : {}),
        ...(description !== undefined && description !== "" ? { description } : {}),
        ...(helpText !== undefined && helpText !== "" ? { helpText } : {}),
        ...(storeValue !== undefined ? { storeValue } : {}),
        ...(displayType !== undefined && displayType !== "" ? { displayType } : {}),
        ...(defaultValue !== undefined && defaultValue !== "" ? { defaultValue } : {}),
        ...(defaultChecked !== undefined ? { defaultChecked } : {}),
        ...(dynamicDefault !== undefined && dynamicDefault !== "" ? { dynamicDefault } : {}),
        ...(isFormula !== undefined ? { isFormula } : {})
    };
};

/**
 * Builds or merges a `<workflowcustomfield>` or `<workflowstatecustomfield>` XML object.
 */
export const buildOrMergeWorkflowCustomFieldNode = (
    input: WorkflowCustomFieldInput,
    isStateField: boolean,
    existingNode?: Record<string, any>
): Record<string, any> => {
    const scriptId = isStateField
        ? normalizeWorkflowStateFieldScriptId(input.scriptId)
        : normalizeWorkflowFieldScriptId(input.scriptId);

    const isCreate = !existingNode;
    if (isCreate) {
        if (!input.label || !input.label.trim()) {
            throw new Error(`'label' is required when creating workflow custom field '${scriptId}'.`);
        }
        if (!input.type || !String(input.type).trim()) {
            throw new Error(`'type' is required when creating workflow custom field '${scriptId}'.`);
        }
    }

    const node: Record<string, any> = existingNode
        ? { ...existingNode, "@scriptid": scriptId }
        : {
              "@scriptid": scriptId,
              aidescription: "",
              applyformatting: "F",
              defaultchecked: "F",
              defaultselection: "",
              defaultvalue: "",
              description: "",
              displaytype: "NORMAL",
              dynamicdefault: "",
              fieldtype: "TEXT",
              help: "",
              label: "",
              linktext: "",
              maxvalue: "",
              minvalue: "",
              selectrecordtype: "",
              storevalue: "T"
          };

    // Strip any unsupported customfield tags that NetSuite SDF rejects on workflowcustomfield / workflowstatecustomfield
    delete node.isformula;
    delete node.ismandatory;
    delete node.maxlength;

    const setVal = (key: string, val: string) => {
        node[key] = existingNode ? setNodeTextPreservingAttrs(node[key], val) : val;
    };

    if (input.label !== undefined) {
        setVal("label", input.label.trim());
    }
    if (input.type !== undefined) {
        const normType = String(input.type).trim().toUpperCase() as CustomFieldType;
        if (!CUSTOM_FIELD_TYPES.includes(normType)) {
            throw new Error(
                `Invalid workflow field type '${input.type}' for '${scriptId}'. Must be one of: ${CUSTOM_FIELD_TYPES.join(", ")}.`
            );
        }
        setVal("fieldtype", normType);
        if ((normType === "SELECT" || normType === "MULTISELECT") && isCreate && !input.selectRecordType) {
            throw new Error(`'selectRecordType' is required for workflow field '${scriptId}' of type '${normType}'.`);
        }
    }
    if (input.selectRecordType !== undefined && input.selectRecordType.trim() !== "") {
        setVal("selectrecordtype", getSelectRecordType(input.selectRecordType));
    }
    if (input.description !== undefined) {
        setVal("description", input.description);
    }
    if (input.helpText !== undefined) {
        setVal("help", input.helpText);
    }
    if (input.storeValue !== undefined) {
        setVal("storevalue", input.storeValue ? "T" : "F");
    }
    if (input.displayType !== undefined) {
        setVal("displaytype", normalizeDisplayType(input.displayType));
    }
    if (input.defaultValue !== undefined) {
        setVal("defaultvalue", input.defaultValue);
    }
    if (input.defaultChecked !== undefined) {
        setVal("defaultchecked", input.defaultChecked ? "T" : "F");
    }
    if (input.dynamicDefault !== undefined) {
        setVal("dynamicdefault", input.dynamicDefault);
    }

    return node;
};

/**
 * Parses an action XML node inside `<workflowactions triggertype="...">` into a structured `WorkflowActionInput`-compatible object.
 */
export const parseWorkflowActionNode = (
    xmlTag: string,
    actionNode: Record<string, any>,
    groupTriggerOn?: string
): Record<string, any> => {
    const scriptId = String(actionNode["@scriptid"] || "").trim().toLowerCase();
    const actionType: WorkflowActionType = ACTION_TYPE_BY_XML_TAG[xmlTag] || "raw";
    const triggerOn = groupTriggerOn || extractNodeText(actionNode.triggertype) || "ONENTRY";
    const isInactive = parseSdfBool(actionNode.isinactive);
    const eventTypes = parsePipeListFromSdf(extractNodeText(actionNode.eventtypes));
    const contextTypes = parsePipeListFromSdf(extractNodeText(actionNode.contexttypes));
    const clientTriggerFields = parsePipeListFromSdf(extractNodeText(actionNode.clienttriggerfields));
    const conditionSavedSearch = simplifyScriptIdRefForOutput(actionNode.conditionsavedsearch);
    const condInfo = parseConditionNodeForOutput(actionNode.initcondition || actionNode.actioncondition);

    const parsed: Record<string, any> = {
        scriptId,
        actionType,
        xmlTag,
        triggerOn,
        ...(isInactive !== undefined ? { isInactive } : {}),
        ...(condInfo?.formula ? { conditionFormula: condInfo.formula } : {}),
        ...(conditionSavedSearch ? { conditionSavedSearch } : {}),
        ...(eventTypes && eventTypes.length > 0 ? { eventTypes } : {}),
        ...(contextTypes && contextTypes.length > 0 ? { contextTypes } : {}),
        ...(clientTriggerFields && clientTriggerFields.length > 0 ? { clientTriggerFields } : {})
    };

    const field = simplifyScriptIdRefForOutput(actionNode.field);
    if (field) parsed.field = field;

    const label = extractNodeText(actionNode.label);
    if (label) parsed.label = label;

    if (xmlTag === "setfieldvalueaction") {
        const valueType = extractNodeText(actionNode.valuetype);
        const valueText = extractNodeText(actionNode.valuetext ?? actionNode.value);
        const valueFormula = extractNodeText(actionNode.valueformula);
        const valueField = simplifyScriptIdRefForOutput(actionNode.valuefield);
        const valueSelect = simplifyScriptIdRefForOutput(actionNode.valueselect);
        const valueChecked = parseSdfBool(actionNode.valuechecked);
        const valueDate = extractNodeText(actionNode.valuedate);
        const dynamicValue = extractNodeText(actionNode.dynamicvalue);

        if (valueType) parsed.valueType = valueType;
        if (valueText !== undefined && valueText !== "") parsed.value = valueText;
        if (valueFormula !== undefined && valueFormula !== "") parsed.valueFormula = valueFormula;
        if (valueField !== undefined && valueField !== "") parsed.valueField = valueField;
        if (valueSelect !== undefined && valueSelect !== "") parsed.valueSelect = valueSelect;
        if (valueChecked !== undefined) parsed.valueChecked = valueChecked;
        if (valueDate !== undefined && valueDate !== "") parsed.valueDate = valueDate;
        if (dynamicValue !== undefined && dynamicValue !== "") parsed.dynamicValue = dynamicValue;
    } else if (xmlTag === "setdisplaytypeaction") {
        const displayType = extractNodeText(actionNode.displaytype);
        if (displayType) parsed.displayType = displayType;
    } else if (xmlTag === "setfieldmandatoryaction") {
        const isMandatory = parseSdfBool(actionNode.ismandatory);
        if (isMandatory !== undefined) parsed.isMandatory = isMandatory;
    } else if (xmlTag === "addbuttonaction") {
        const saveRecordFirst = parseSdfBool(actionNode.saverecordfirst);
        const checkCond = parseSdfBool(actionNode.checkconditionbeforeexecution);
        if (saveRecordFirst !== undefined) parsed.saveRecordFirst = saveRecordFirst;
        if (checkCond !== undefined) parsed.checkConditionBeforeExecution = checkCond;
    } else if (xmlTag === "removebuttonaction") {
        const buttonId = extractNodeText(actionNode.buttonid);
        if (buttonId) parsed.buttonId = buttonId;
    } else if (xmlTag === "returnusererroraction") {
        const errorText = extractNodeText(actionNode.errortext);
        if (errorText !== undefined) parsed.errorText = errorText;
    } else if (xmlTag === "showmessageaction" || xmlTag === "confirmaction") {
        const messageText = extractNodeText(actionNode.messagetext);
        if (messageText !== undefined) parsed.messageText = messageText;
    } else if (xmlTag === "sendemailaction") {
        const sender = simplifyScriptIdRefForOutput(actionNode.sender);
        const senderType = extractNodeText(actionNode.sendertype);
        const senderField = simplifyScriptIdRefForOutput(actionNode.senderfield);
        const recipient = simplifyScriptIdRefForOutput(actionNode.recipient);
        const recipientType = extractNodeText(actionNode.recipienttype);
        const recipientField = simplifyScriptIdRefForOutput(actionNode.recipientfield);
        const recipientEmail = extractNodeText(actionNode.recipientemail);
        const subject = extractNodeText(actionNode.subject);
        const body = extractNodeText(actionNode.body);
        const template = simplifyScriptIdRefForOutput(actionNode.template);
        const useTemplate = parseSdfBool(actionNode.usetemplate);
        const includeRecordLink = parseSdfBool(actionNode.includerecordlink);
        const includeTransaction = parseSdfBool(actionNode.includetransaction);

        if (sender) parsed.sender = sender;
        if (senderType) parsed.senderType = senderType;
        if (senderField) parsed.senderField = senderField;
        if (recipient) parsed.recipient = recipient;
        if (recipientType) parsed.recipientType = recipientType;
        if (recipientField) parsed.recipientField = recipientField;
        if (recipientEmail) parsed.recipientEmail = recipientEmail;
        if (subject !== undefined && subject !== "") parsed.subject = subject;
        if (body !== undefined && body !== "") parsed.body = body;
        if (template) parsed.template = template;
        if (useTemplate !== undefined) parsed.useTemplate = useTemplate;
        if (includeRecordLink !== undefined) parsed.includeRecordLink = includeRecordLink;
        if (includeTransaction !== undefined) parsed.includeTransaction = includeTransaction;
    } else if (xmlTag === "initiateworkflowaction") {
        const targetWorkflow = simplifyScriptIdRefForOutput(actionNode.workflow);
        if (targetWorkflow) parsed.targetWorkflow = targetWorkflow;
    } else if (xmlTag === "gotorecordaction" || xmlTag === "createrecordaction") {
        const recordType = simplifyScriptIdRefForOutput(actionNode.recordtype);
        const recordIdField = simplifyScriptIdRefForOutput(actionNode.recordidfield);
        const isOpenRecord = parseSdfBool(actionNode.isopenrecord);
        if (recordType) parsed.recordType = recordType;
        if (recordIdField) parsed.recordIdField = recordIdField;
        if (isOpenRecord !== undefined) parsed.isOpenRecord = isOpenRecord;
    } else if (xmlTag === "customaction") {
        const script = simplifyScriptIdRefForOutput(actionNode.scripttype);
        const resultField = simplifyScriptIdRefForOutput(actionNode.resultfield);
        if (script) parsed.script = script;
        if (resultField) parsed.resultField = resultField;
        if (actionNode.parameters && typeof actionNode.parameters === "object") {
            const paramsOut: Record<string, any> = {};
            for (const [pKey, pVal] of Object.entries(actionNode.parameters)) {
                if (pKey.startsWith("@")) continue;
                paramsOut[pKey] = pVal;
            }
            if (Object.keys(paramsOut).length > 0) {
                parsed.parameters = paramsOut;
            }
        }
    } else if (actionType === "raw") {
        parsed.rawProperties = actionNode;
    }

    return parsed;
};

/**
 * Builds or updates a workflow action XML node.
 */
export const buildOrMergeWorkflowActionNode = (
    input: WorkflowActionInput,
    workflowScriptId: string,
    stateScriptId: string,
    existingNode?: Record<string, any>,
    existingXmlTag?: string
): { xmlTag: string; triggerOn: WorkflowTriggerType; node: Record<string, any> } => {
    const scriptId = normalizeWorkflowActionScriptId(input.scriptId);

    let xmlTag = existingXmlTag || input.xmlTag?.trim().toLowerCase() || "";
    if (!xmlTag) {
        const actionType = input.actionType || "setFieldValue";
        if (actionType === "raw") {
            throw new Error(
                `Workflow action '${scriptId}' with actionType 'raw' must specify 'xmlTag' (e.g. 'setfieldvalueaction').`
            );
        }
        xmlTag = ACTION_XML_TAG_BY_TYPE[actionType];
    }

    if (!xmlTag) {
        throw new Error(`Could not resolve SDF XML tag for workflow action '${scriptId}'.`);
    }

    const defaultTrigger = xmlTag === "addbuttonaction" || xmlTag === "removebuttonaction" || xmlTag === "lockrecordaction"
        ? "BEFORELOAD"
        : "ONENTRY";
    const rawTrigger =
        input.triggerOn ||
        extractNodeText(existingNode?.triggertype) ||
        defaultTrigger;
    const triggerOn = normalizeWorkflowTriggerType(rawTrigger) as WorkflowTriggerType;

    const node: Record<string, any> = existingNode
        ? { ...existingNode, "@scriptid": scriptId }
        : {
              "@scriptid": scriptId,
              contexttypes: "",
              eventtypes: "",
              isinactive: "F",
              initcondition: {
                  formula: "",
                  type: "VISUAL_BUILDER"
              }
          };

    // Never emit <triggertype> as a child element on an action; trigger stage belongs exclusively on <workflowactions triggertype="...">
    delete node.triggertype;

    const setVal = (key: string, val: string) => {
        node[key] = existingNode ? setNodeTextPreservingAttrs(node[key], val) : val;
    };

    if (input.isInactive !== undefined) {
        setVal("isinactive", input.isInactive ? "T" : "F");
    }
    if (input.eventTypes !== undefined) {
        setVal("eventtypes", formatPipeListForSdf(input.eventTypes) ?? "");
    }
    if (input.contextTypes !== undefined) {
        setVal("contexttypes", formatPipeListForSdf(input.contextTypes) ?? "");
    }
    if (input.clientTriggerFields !== undefined) {
        const fieldsList = Array.isArray(input.clientTriggerFields)
            ? input.clientTriggerFields
            : String(input.clientTriggerFields)
                  .split(/[|,]/)
                  .map((s) => s.trim())
                  .filter(Boolean);
        setVal(
            "clienttriggerfields",
            fieldsList
                .map((f) => formatWorkflowFieldRefForSdf(f, workflowScriptId, stateScriptId))
                .join("|")
        );
    }
    if (input.conditionSavedSearch !== undefined) {
        setVal(
            "conditionsavedsearch",
            input.conditionSavedSearch.trim()
                ? formatScriptIdRefForSdf(input.conditionSavedSearch, "customsearch_")
                : ""
        );
    }
    if (input.conditionFormula !== undefined) {
        const formula = input.conditionFormula.trim();
        node.initcondition = formula
            ? buildFormulaConditionNode(formula)
            : { formula: "", type: "VISUAL_BUILDER" };
    }

    // Apply action-specific properties
    if (input.field !== undefined) {
        setVal("field", formatWorkflowFieldRefForSdf(input.field, workflowScriptId, stateScriptId));
    }
    if (input.label !== undefined) {
        setVal("label", input.label);
    }

    if (xmlTag === "setfieldvalueaction") {
        if (!existingNode) {
            node.schedulemode = node.schedulemode ?? "DELAY";
            node.valuechecked = node.valuechecked ?? "F";
            node.valuedate = node.valuedate ?? "";
            node.valuefield = node.valuefield ?? "";
            node.valueformula = node.valueformula ?? "";
            node.valuejoinfield = node.valuejoinfield ?? "";
            node.valueselect = node.valueselect ?? "";
            node.valuetext = node.valuetext ?? "";
            node.valuetype = node.valuetype ?? "STATIC";
        }
        if (input.valueFormula !== undefined && input.valueFormula.trim() !== "") {
            setVal("valuetype", "FORMULA");
            setVal("valueformula", input.valueFormula);
        } else if (input.valueField !== undefined && input.valueField.trim() !== "") {
            setVal("valuetype", "FIELD");
            setVal("valuefield", formatWorkflowFieldRefForSdf(input.valueField, workflowScriptId, stateScriptId));
        } else if (input.valueSelect !== undefined && input.valueSelect.trim() !== "") {
            setVal("valuetype", "STATIC");
            setVal("valueselect", formatScriptIdRefForSdf(input.valueSelect));
        } else if (input.valueChecked !== undefined) {
            setVal("valuetype", "STATIC");
            setVal("valuechecked", input.valueChecked ? "T" : "F");
        } else if (input.valueDate !== undefined && input.valueDate.trim() !== "") {
            setVal("valuetype", "STATIC");
            setVal("valuedate", input.valueDate);
        } else if (input.dynamicValue !== undefined && input.dynamicValue.trim() !== "") {
            setVal("valuetype", "DYNAMIC");
            setVal("dynamicvalue", input.dynamicValue.trim().toUpperCase());
        } else if (input.value !== undefined) {
            setVal("valuetype", "STATIC");
            setVal("valuetext", input.value);
        }
    } else if (xmlTag === "setdisplaytypeaction") {
        if (input.displayType !== undefined) {
            setVal("displaytype", input.displayType.trim().toUpperCase());
        }
    } else if (xmlTag === "setfieldmandatoryaction") {
        if (input.isMandatory !== undefined) {
            setVal("ismandatory", input.isMandatory ? "T" : "F");
        } else if (!existingNode) {
            setVal("ismandatory", "T");
        }
    } else if (xmlTag === "addbuttonaction") {
        if (!existingNode && !input.label) {
            throw new Error(`'label' is required when creating an 'addButton' action ('${scriptId}').`);
        }
        setVal(
            "checkconditionbeforeexecution",
            (input.checkConditionBeforeExecution ?? false) ? "T" : "F"
        );
        setVal("saverecordfirst", (input.saveRecordFirst ?? false) ? "T" : "F");
    } else if (xmlTag === "removebuttonaction") {
        if (input.buttonId !== undefined) {
            setVal("buttonid", input.buttonId.trim().toUpperCase());
        }
    } else if (xmlTag === "returnusererroraction") {
        if (input.errorText !== undefined) {
            setVal("errortext", input.errorText);
        } else if (input.messageText !== undefined) {
            setVal("errortext", input.messageText);
        }
    } else if (xmlTag === "showmessageaction" || xmlTag === "confirmaction") {
        if (input.messageText !== undefined) {
            setVal("messagetext", input.messageText);
        } else if (input.errorText !== undefined) {
            setVal("messagetext", input.errorText);
        }
    } else if (xmlTag === "sendemailaction") {
        if (!existingNode) {
            node.attachmenttype = node.attachmenttype ?? "SPECIFIC";
            node.body = node.body ?? "";
            node.includerecordlink = node.includerecordlink ?? "F";
            node.includetransaction = node.includetransaction ?? "F";
            node.recipient = node.recipient ?? "";
            node.recipientemail = node.recipientemail ?? "";
            node.recipientfield = node.recipientfield ?? "";
            node.recipientjoinfield = node.recipientjoinfield ?? "";
            node.recipienttype = node.recipienttype ?? "FIELD";
            node.schedulemode = node.schedulemode ?? "DELAY";
            node.sender = node.sender ?? "";
            node.senderfield = node.senderfield ?? "";
            node.senderjoinfield = node.senderjoinfield ?? "";
            node.sendertype = node.sendertype ?? "USER";
            node.subject = node.subject ?? "";
            node.template = node.template ?? "";
            node.usetemplate = node.usetemplate ?? "F";
        }
        if (input.senderType !== undefined) {
            setVal("sendertype", input.senderType);
        }
        if (input.sender !== undefined) {
            setVal("sender", formatScriptIdRefForSdf(input.sender));
            if (!input.senderType) setVal("sendertype", "SPECIFIC");
        }
        if (input.senderField !== undefined) {
            setVal("senderfield", formatWorkflowFieldRefForSdf(input.senderField, workflowScriptId, stateScriptId));
            if (!input.senderType) setVal("sendertype", "FIELD");
        }
        if (input.recipientType !== undefined) {
            setVal("recipienttype", input.recipientType);
        }
        if (input.recipient !== undefined) {
            setVal("recipient", formatScriptIdRefForSdf(input.recipient));
            if (!input.recipientType) setVal("recipienttype", "SPECIFIC");
        }
        if (input.recipientField !== undefined) {
            setVal(
                "recipientfield",
                formatWorkflowFieldRefForSdf(input.recipientField, workflowScriptId, stateScriptId)
            );
            if (!input.recipientType) setVal("recipienttype", "FIELD");
        }
        if (input.recipientEmail !== undefined) {
            setVal("recipientemail", input.recipientEmail);
            if (!input.recipientType) setVal("recipienttype", "ADDRESS");
        }
        if (input.subject !== undefined) {
            setVal("subject", input.subject);
        }
        if (input.body !== undefined) {
            setVal("body", input.body);
        }
        if (input.template !== undefined) {
            setVal(
                "template",
                input.template.trim()
                    ? formatScriptIdRefForSdf(input.template, "custemailtmpl_")
                    : ""
            );
            if (input.useTemplate === undefined && input.template.trim()) {
                setVal("usetemplate", "T");
            }
        }
        if (input.useTemplate !== undefined) {
            setVal("usetemplate", input.useTemplate ? "T" : "F");
        }
        if (input.includeRecordLink !== undefined) {
            setVal("includerecordlink", input.includeRecordLink ? "T" : "F");
        }
        if (input.includeTransaction !== undefined) {
            setVal("includetransaction", input.includeTransaction ? "T" : "F");
        }
    } else if (xmlTag === "initiateworkflowaction") {
        if (input.targetWorkflow !== undefined) {
            const wfId = normalizeWorkflowScriptId(input.targetWorkflow);
            setVal("workflow", `[scriptid=${wfId}]`);
        }
    } else if (xmlTag === "gotorecordaction" || xmlTag === "createrecordaction") {
        if (input.recordType !== undefined) {
            setVal("recordtype", formatWorkflowRecordTypesForSdf(input.recordType));
        }
        if (input.recordIdField !== undefined) {
            setVal(
                "recordidfield",
                formatWorkflowFieldRefForSdf(input.recordIdField, workflowScriptId, stateScriptId)
            );
        }
        if (input.isOpenRecord !== undefined) {
            setVal("isopenrecord", input.isOpenRecord ? "T" : "F");
        }
    } else if (xmlTag === "customaction") {
        if (input.script !== undefined) {
            setVal("scripttype", formatScriptIdRefForSdf(input.script, "customscript_"));
        }
        if (input.resultField !== undefined) {
            setVal(
                "resultfield",
                formatWorkflowFieldRefForSdf(input.resultField, workflowScriptId, stateScriptId)
            );
        }
    }

    if (input.rawProperties && typeof input.rawProperties === "object") {
        for (const [k, v] of Object.entries(input.rawProperties)) {
            if (k === "@scriptid") continue;
            node[k] = v;
        }
    }

    return {
        xmlTag,
        triggerOn,
        node
    };
};

/**
 * Parses a `<workflowtransition>` XML node into a structured transition object.
 */
export const parseWorkflowTransitionNode = (transNode: Record<string, any>): Record<string, any> => {
    const scriptId = String(transNode["@scriptid"] || "").trim().toLowerCase();
    const rawToNode = transNode.tostate ?? transNode.to;
    const rawTo = simplifyScriptIdRefForOutput(rawToNode);
    const toState = rawTo && rawTo.includes(".") ? rawTo.split(".").pop()! : rawTo;
    const triggerOn = extractNodeText(transNode.triggertype);
    const rawButtonNode = transNode.buttonaction ?? transNode.button;
    const rawButton = simplifyScriptIdRefForOutput(rawButtonNode);
    const button = rawButton && rawButton.includes(".") ? rawButton.split(".").pop()! : rawButton;
    const savedSearch = simplifyScriptIdRefForOutput(
        transNode.conditionsavedsearch ?? transNode.savedsearch
    );
    const eventTypes = parsePipeListFromSdf(extractNodeText(transNode.eventtypes));
    const contextTypes = parsePipeListFromSdf(extractNodeText(transNode.contexttypes));
    const waitForWorkflow = simplifyScriptIdRefForOutput(transNode.waitforworkflow);
    const waitForWorkflowState = simplifyScriptIdRefForOutput(transNode.waitforworkflowstate);
    const delayDuration = parseSdfInt(transNode.scheduledelay ?? transNode.delayduration);
    const delayUnit = extractNodeText(transNode.scheduletimeunit ?? transNode.delayunit);
    const condInfo = parseConditionNodeForOutput(transNode.initcondition || transNode.transitioncondition);

    return {
        scriptId,
        ...(toState ? { toState, rawToState: extractNodeText(rawToNode) } : {}),
        ...(triggerOn !== undefined && triggerOn !== "" ? { triggerOn } : {}),
        ...(button ? { button, rawButton: extractNodeText(rawButtonNode) } : {}),
        ...(condInfo?.formula ? { conditionFormula: condInfo.formula } : {}),
        ...(savedSearch ? { savedSearch } : {}),
        ...(eventTypes && eventTypes.length > 0 ? { eventTypes } : {}),
        ...(contextTypes && contextTypes.length > 0 ? { contextTypes } : {}),
        ...(waitForWorkflow ? { waitForWorkflow } : {}),
        ...(waitForWorkflowState ? { waitForWorkflowState } : {}),
        ...(delayDuration !== undefined ? { delayDuration } : {}),
        ...(delayUnit ? { delayUnit } : {})
    };
};

/**
 * Builds or updates a `<workflowtransition>` XML node.
 */
export const buildOrMergeWorkflowTransitionNode = (
    input: WorkflowTransitionInput,
    workflowScriptId: string,
    stateScriptId: string,
    existingNode?: Record<string, any>
): Record<string, any> => {
    const scriptId = normalizeWorkflowTransitionScriptId(input.scriptId);
    if (!existingNode && (!input.toState || !input.toState.trim())) {
        throw new Error(`Transition '${scriptId}' in state '${stateScriptId}' requires 'toState'.`);
    }

    const node: Record<string, any> = existingNode
        ? { ...existingNode, "@scriptid": scriptId }
        : {
              "@scriptid": scriptId,
              buttonaction: "",
              conditionsavedsearch: "",
              contexttypes: "",
              eventtypes: "",
              scheduledelay: "",
              scheduletimeunit: "",
              tostate: "",
              triggertype: "",
              waitforworkflow: "",
              waitforworkflowstate: "",
              initcondition: {
                  formula: "",
                  type: "VISUAL_BUILDER"
              }
          };

    // Strip any legacy invalid transition child tags if present
    delete node.to;
    delete node.button;
    delete node.savedsearch;
    delete node.delayduration;
    delete node.delayunit;

    const setVal = (key: string, val: string) => {
        node[key] = existingNode ? setNodeTextPreservingAttrs(node[key], val) : val;
    };

    if (input.toState !== undefined) {
        setVal("tostate", formatStateRefForSdf(input.toState, workflowScriptId));
    }
    if (input.triggerOn !== undefined) {
        setVal("triggertype", normalizeWorkflowTriggerType(input.triggerOn));
    }
    if (input.button !== undefined) {
        setVal(
            "buttonaction",
            input.button.trim()
                ? formatButtonRefForSdf(input.button, workflowScriptId, stateScriptId)
                : ""
        );
    }
    if (input.savedSearch !== undefined) {
        setVal(
            "conditionsavedsearch",
            input.savedSearch.trim()
                ? formatScriptIdRefForSdf(input.savedSearch, "customsearch_")
                : ""
        );
    }
    if (input.eventTypes !== undefined) {
        setVal("eventtypes", formatPipeListForSdf(input.eventTypes) ?? "");
    }
    if (input.contextTypes !== undefined) {
        setVal("contexttypes", formatPipeListForSdf(input.contextTypes) ?? "");
    }
    if (input.waitForWorkflow !== undefined) {
        setVal(
            "waitforworkflow",
            input.waitForWorkflow.trim()
                ? `[scriptid=${normalizeWorkflowScriptId(input.waitForWorkflow)}]`
                : ""
        );
    }
    if (input.waitForWorkflowState !== undefined) {
        setVal("waitforworkflowstate", input.waitForWorkflowState.trim());
    }
    if (input.delayDuration !== undefined) {
        setVal("scheduledelay", String(Math.trunc(input.delayDuration)));
    }
    if (input.delayUnit !== undefined) {
        setVal("scheduletimeunit", input.delayUnit.trim().toUpperCase());
    }
    if (input.conditionFormula !== undefined) {
        const formula = input.conditionFormula.trim();
        node.initcondition = formula
            ? buildFormulaConditionNode(formula)
            : { formula: "", type: "VISUAL_BUILDER" };
    }

    return node;
};

/**
 * Extracts all action nodes from a `<workflowstate>` node across all `<workflowactions triggertype="...">` groups.
 */
export const extractActionsFromStateNode = (
    stateNode: Record<string, any>
): { xmlTag: string; triggerOn: string; node: Record<string, any> }[] => {
    const results: { xmlTag: string; triggerOn: string; node: Record<string, any> }[] = [];
    const rawGroups = stateNode.workflowactions;
    if (!rawGroups) return results;

    const groups = Array.isArray(rawGroups) ? rawGroups : [rawGroups];
    for (const grp of groups) {
        if (!grp || typeof grp !== "object") continue;
        const triggerOn = String(grp["@triggertype"] || "ONENTRY").trim().toUpperCase();

        for (const [key, val] of Object.entries(grp)) {
            if (key.startsWith("@") || key.startsWith("?") || key === "#") continue;
            if (!val) continue;
            const actionItems = Array.isArray(val) ? val : [val];
            for (const item of actionItems) {
                if (item && typeof item === "object") {
                    results.push({
                        xmlTag: key,
                        triggerOn,
                        node: item
                    });
                }
            }
        }
    }

    return results;
};

/**
 * Rebuilds `<workflowactions>` array on a `<workflowstate>` node from a flat list of `{ xmlTag, triggerOn, node }` items.
 */
export const applyActionsToStateNode = (
    stateNode: Record<string, any>,
    actionEntries: { xmlTag: string; triggerOn: string; node: Record<string, any> }[]
): void => {
    if (actionEntries.length === 0) {
        delete stateNode.workflowactions;
        return;
    }

    const groupOrder: string[] = [];
    const groupsByTrigger = new Map<string, Map<string, Record<string, any>[]>>();

    for (const entry of actionEntries) {
        const trig = normalizeWorkflowTriggerType(entry.triggerOn || "ONENTRY") || "ONENTRY";
        if (!groupsByTrigger.has(trig)) {
            groupsByTrigger.set(trig, new Map());
            groupOrder.push(trig);
        }
        const tagMap = groupsByTrigger.get(trig)!;
        if (!tagMap.has(entry.xmlTag)) {
            tagMap.set(entry.xmlTag, []);
        }
        delete entry.node.triggertype;
        tagMap.get(entry.xmlTag)!.push(entry.node);
    }

    const builtGroups: Record<string, any>[] = [];
    for (const trig of groupOrder) {
        const tagMap = groupsByTrigger.get(trig)!;
        const grpObj: Record<string, any> = {
            "@triggertype": trig
        };
        for (const [xmlTag, nodes] of tagMap.entries()) {
            grpObj[xmlTag] = nodes;
        }
        builtGroups.push(grpObj);
    }

    stateNode.workflowactions = builtGroups;
};

/**
 * Parses a `<workflowstate>` node into a structured state definition.
 */
export const parseWorkflowStateNode = (stateNode: Record<string, any>): Record<string, any> => {
    const scriptId = String(stateNode["@scriptid"] || "").trim().toLowerCase();
    const name = extractNodeText(stateNode.name);
    const description = extractNodeText(stateNode.description);
    const doNotExitWorkflow = parseSdfBool(stateNode.donotexitworkflow);
    const positionX = parseSdfInt(stateNode.positionx);
    const positionY = parseSdfInt(stateNode.positiony);

    const rawStateFields = stateNode.workflowstatecustomfields?.workflowstatecustomfield;
    const stateFieldNodes: Record<string, any>[] = rawStateFields
        ? Array.isArray(rawStateFields)
            ? rawStateFields
            : [rawStateFields]
        : [];
    const stateFields = stateFieldNodes
        .filter((f) => f && typeof f === "object")
        .map((f) => parseWorkflowCustomFieldNode(f));

    const extractedActions = extractActionsFromStateNode(stateNode);
    const actions = extractedActions.map((a) =>
        parseWorkflowActionNode(a.xmlTag, a.node, a.triggerOn)
    );

    const rawTransitions = stateNode.workflowtransitions?.workflowtransition;
    const transitionNodes: Record<string, any>[] = rawTransitions
        ? Array.isArray(rawTransitions)
            ? rawTransitions
            : [rawTransitions]
        : [];
    const transitions = transitionNodes
        .filter((t) => t && typeof t === "object")
        .map((t) => parseWorkflowTransitionNode(t));

    return {
        scriptId,
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined && description !== "" ? { description } : {}),
        ...(doNotExitWorkflow !== undefined ? { doNotExitWorkflow } : {}),
        ...(positionX !== undefined ? { positionX } : {}),
        ...(positionY !== undefined ? { positionY } : {}),
        ...(stateFields.length > 0 ? { stateFieldsCount: stateFields.length, stateFields } : {}),
        actionsCount: actions.length,
        actions,
        transitionsCount: transitions.length,
        transitions
    };
};

/**
 * Builds or updates a `<workflowstate>` XML node.
 */
export const buildOrMergeWorkflowStateNode = (
    input: WorkflowStateInput,
    workflowScriptId: string,
    stateIndex: number,
    existingStateNode?: Record<string, any>
): {
    node: Record<string, any>;
    addedActions: number;
    updatedActions: number;
    addedTransitions: number;
    updatedTransitions: number;
} => {
    const scriptId = normalizeWorkflowStateScriptId(input.scriptId);
    if (!existingStateNode && (!input.name || !input.name.trim())) {
        throw new Error(`'name' is required when creating a new workflow state ('${scriptId}').`);
    }

    const defaultX = 150 + (stateIndex % 3) * 250;
    const defaultY = 50 + Math.floor(stateIndex / 3) * 150;

    const stateNode: Record<string, any> = existingStateNode
        ? { ...existingStateNode, "@scriptid": scriptId }
        : {
              "@scriptid": scriptId,
              description: "",
              donotexitworkflow: "F",
              name: input.name!.trim(),
              positionx: String(input.positionX ?? defaultX),
              positiony: String(input.positionY ?? defaultY)
          };

    const setVal = (key: string, val: string) => {
        stateNode[key] = existingStateNode
            ? setNodeTextPreservingAttrs(stateNode[key], val)
            : val;
    };

    if (input.name !== undefined && input.name.trim() !== "") {
        setVal("name", input.name.trim());
    }
    if (input.description !== undefined) {
        setVal("description", input.description);
    }
    if (input.doNotExitWorkflow !== undefined) {
        setVal("donotexitworkflow", input.doNotExitWorkflow ? "T" : "F");
    }
    if (input.positionX !== undefined) {
        setVal("positionx", String(Math.trunc(input.positionX)));
    }
    if (input.positionY !== undefined) {
        setVal("positiony", String(Math.trunc(input.positionY)));
    }

    // 1. State custom fields (custwfstate_*)
    if (Array.isArray(input.stateFields) && input.stateFields.length > 0) {
        let existingStateFields: Record<string, any>[] = [];
        const rawSf = stateNode.workflowstatecustomfields?.workflowstatecustomfield;
        if (rawSf) {
            existingStateFields = Array.isArray(rawSf) ? [...rawSf] : [rawSf];
        }

        for (const sfInput of input.stateFields) {
            const normSfId = normalizeWorkflowStateFieldScriptId(sfInput.scriptId);
            const idx = existingStateFields.findIndex(
                (ef) => String(ef?.["@scriptid"] || "").trim().toLowerCase() === normSfId
            );
            if (idx >= 0) {
                existingStateFields[idx] = buildOrMergeWorkflowCustomFieldNode(
                    sfInput,
                    true,
                    existingStateFields[idx]
                );
            } else {
                existingStateFields.push(buildOrMergeWorkflowCustomFieldNode(sfInput, true));
            }
        }

        stateNode.workflowstatecustomfields = {
            workflowstatecustomfield: existingStateFields
        };
    }

    // 2. Workflow actions in this state
    let existingActions = extractActionsFromStateNode(stateNode);
    if (Array.isArray(input.removeActionIds) && input.removeActionIds.length > 0) {
        const removeSet = new Set(
            input.removeActionIds.map((id) => normalizeWorkflowActionScriptId(id))
        );
        existingActions = existingActions.filter(
            (a) => !removeSet.has(String(a.node["@scriptid"] || "").trim().toLowerCase())
        );
    }

    let addedActions = 0;
    let updatedActions = 0;

    if (Array.isArray(input.actions) && input.actions.length > 0) {
        for (const actInput of input.actions) {
            const normActId = normalizeWorkflowActionScriptId(actInput.scriptId);
            const existingIdx = existingActions.findIndex(
                (a) => String(a.node["@scriptid"] || "").trim().toLowerCase() === normActId
            );

            if (existingIdx >= 0) {
                const prev = existingActions[existingIdx];
                const built = buildOrMergeWorkflowActionNode(
                    {
                        ...actInput,
                        triggerOn: (actInput.triggerOn || prev.triggerOn) as WorkflowTriggerType
                    },
                    workflowScriptId,
                    scriptId,
                    prev.node,
                    prev.xmlTag
                );
                existingActions[existingIdx] = built;
                updatedActions++;
            } else {
                const built = buildOrMergeWorkflowActionNode(
                    actInput,
                    workflowScriptId,
                    scriptId
                );
                existingActions.push(built);
                addedActions++;
            }
        }
    }

    applyActionsToStateNode(stateNode, existingActions);

    // 3. Workflow transitions in this state
    let existingTransitions: Record<string, any>[] = [];
    const rawTrans = stateNode.workflowtransitions?.workflowtransition;
    if (rawTrans) {
        existingTransitions = Array.isArray(rawTrans) ? [...rawTrans] : [rawTrans];
    }

    if (Array.isArray(input.removeTransitionIds) && input.removeTransitionIds.length > 0) {
        const removeTransSet = new Set(
            input.removeTransitionIds.map((id) => normalizeWorkflowTransitionScriptId(id))
        );
        existingTransitions = existingTransitions.filter(
            (t) => !removeTransSet.has(String(t?.["@scriptid"] || "").trim().toLowerCase())
        );
    }

    let addedTransitions = 0;
    let updatedTransitions = 0;

    if (Array.isArray(input.transitions) && input.transitions.length > 0) {
        for (const trInput of input.transitions) {
            const normTrId = normalizeWorkflowTransitionScriptId(trInput.scriptId);
            const existingIdx = existingTransitions.findIndex(
                (t) => String(t?.["@scriptid"] || "").trim().toLowerCase() === normTrId
            );
            if (existingIdx >= 0) {
                existingTransitions[existingIdx] = buildOrMergeWorkflowTransitionNode(
                    trInput,
                    workflowScriptId,
                    scriptId,
                    existingTransitions[existingIdx]
                );
                updatedTransitions++;
            } else {
                existingTransitions.push(
                    buildOrMergeWorkflowTransitionNode(trInput, workflowScriptId, scriptId)
                );
                addedTransitions++;
            }
        }
    }

    if (existingTransitions.length > 0) {
        stateNode.workflowtransitions = {
            workflowtransition: existingTransitions
        };
    } else {
        delete stateNode.workflowtransitions;
    }

    return {
        node: stateNode,
        addedActions,
        updatedActions,
        addedTransitions,
        updatedTransitions
    };
};

/**
 * Parses a full `<workflow>` SDF XML string into a clean JSON object matching `netsuite_upsert_workflow`.
 */
export const parseWorkflowSdfXml = (
    xmlContent: string,
    fallbackScriptId: string
): Record<string, any> => {
    const parsed = create(xmlContent).toObject() as Record<string, any>;
    const rootElement = Object.keys(parsed).find((k) => !k.startsWith("?") && !k.startsWith("@"));

    if (rootElement !== "workflow" || !parsed.workflow || typeof parsed.workflow !== "object") {
        throw new Error(
            `Expected SDF root element '<workflow>' for '${fallbackScriptId}', but found '${rootElement || "none"}'.`
        );
    }

    const wf = parsed.workflow as Record<string, any>;
    const scriptId = String(wf["@scriptid"] || fallbackScriptId).trim().toLowerCase();
    const name = extractNodeText(wf.name);
    const description = extractNodeText(wf.description);
    const recordTypes = parseWorkflowRecordTypesFromSdf(extractNodeText(wf.recordtypes));
    const releaseStatus = extractNodeText(wf.releasestatus);
    const isInactive = parseSdfBool(wf.isinactive);
    const enableLogging = parseSdfBool(wf.islogenabled ?? wf.enablelogging);
    const keepHistory = extractNodeText(wf.keephistory);
    const runAsAdmin = parseSdfBool(wf.runasadmin);
    const initOnCreate = parseSdfBool(wf.initoncreate);
    const initOnViewOrUpdate = parseSdfBool(wf.initonvieworupdate);
    const hasScheduleFilterOrRecurrence =
        Boolean(extractNodeText(wf.initsavedsearchfilter)?.trim()) ||
        Boolean(wf.recurrence && typeof wf.recurrence === "object");
    const initOnSchedule =
        parseSdfBool(wf.isscheduled ?? wf.initonschedule) ??
        (hasScheduleFilterOrRecurrence ? true : undefined);
    const initTriggerType = extractNodeText(wf.inittriggertype);
    const initEventTypes = parsePipeListFromSdf(extractNodeText(wf.initeventtypes));
    const initContexts = parsePipeListFromSdf(extractNodeText(wf.initcontexts));
    const initSavedSearch = simplifyScriptIdRefForOutput(wf.initsavedsearchcondition || wf.initsavedsearchfilter);
    const initCondInfo = parseConditionNodeForOutput(wf.initcondition);

    const rawWfFields = wf.workflowcustomfields?.workflowcustomfield;
    const wfFieldNodes: Record<string, any>[] = rawWfFields
        ? Array.isArray(rawWfFields)
            ? rawWfFields
            : [rawWfFields]
        : [];
    const workflowFields = wfFieldNodes
        .filter((f) => f && typeof f === "object")
        .map((f) => parseWorkflowCustomFieldNode(f));

    const rawStates = wf.workflowstates?.workflowstate;
    const stateNodes: Record<string, any>[] = rawStates
        ? Array.isArray(rawStates)
            ? rawStates
            : [rawStates]
        : [];
    const states = stateNodes
        .filter((s) => s && typeof s === "object")
        .map((s) => parseWorkflowStateNode(s));

    return {
        objectType: "workflow",
        rootElement: "workflow",
        scriptId,
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined && description !== "" ? { description } : {}),
        recordTypes,
        ...(releaseStatus !== undefined && releaseStatus !== "" ? { releaseStatus } : {}),
        ...(isInactive !== undefined ? { isInactive } : {}),
        ...(enableLogging !== undefined ? { enableLogging } : {}),
        ...(keepHistory !== undefined && keepHistory !== "" ? { keepHistory } : {}),
        ...(runAsAdmin !== undefined ? { runAsAdmin } : {}),
        ...(initOnCreate !== undefined ? { initOnCreate } : {}),
        ...(initOnViewOrUpdate !== undefined ? { initOnViewOrUpdate } : {}),
        ...(initOnSchedule !== undefined ? { initOnSchedule } : {}),
        ...(initTriggerType !== undefined && initTriggerType !== "" ? { initTriggerType } : {}),
        ...(initEventTypes && initEventTypes.length > 0 ? { initEventTypes } : {}),
        ...(initContexts && initContexts.length > 0 ? { initContexts } : {}),
        ...(initSavedSearch ? { initSavedSearch } : {}),
        ...(initCondInfo?.formula ? { initConditionFormula: initCondInfo.formula } : {}),
        workflowFieldsCount: workflowFields.length,
        workflowFields,
        statesCount: states.length,
        states
    };
};

/**
 * Scans a `<workflow>` XML string for `[scriptid=...]` references and returns a `ManifestDependencies`
 * object containing `<feature required="true">WORKFLOW</feature>` plus any external custom objects
 * referenced by the workflow (excluding self-references to `customworkflow_<self>.*`).
 */
export const collectWorkflowDependencies = (
    xmlContent: string,
    selfWorkflowScriptId: string
): ManifestDependencies => {
    const selfLower = selfWorkflowScriptId.toLowerCase();
    const objects = new Set<string>();

    const regex = /\[scriptid=([^\]]+)\]/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(xmlContent)) !== null) {
        const fullRef = (match[1] || "").trim().toLowerCase();
        if (!fullRef) continue;
        // Take the top-level object scriptId before any dot (e.g. customrecord_foo.custrecord_bar -> customrecord_foo)
        const topObjectId = fullRef.split(".")[0].trim();
        if (!topObjectId || topObjectId === selfLower) continue;
        objects.add(topObjectId);
    }

    return {
        features: ["WORKFLOW"],
        ...(objects.size > 0 ? { objects: Array.from(objects) } : {})
    };
};
