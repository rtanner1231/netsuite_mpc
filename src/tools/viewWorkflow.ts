import fs from "fs/promises";
import path from "path";
import util from "util";
import { exec } from "child_process";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { ToolDefinition } from "../types/index.js";
import { getProjectRoot } from "../utils/mcp.js";
import { getProjectConfig, getSdfSrcDir } from "../utils/project.js";
import { TempSdfProject, withTempSdfProject } from "../utils/tempSdfProject.js";
import { formatCliErrorOutput } from "../utils/deploy.js";
import {
    SdfObjectNotFoundError,
    downloadSdfObjectInTempProject,
    findExistingObjectFile
} from "../utils/objects.js";
import { callNetsuiteRestlet } from "../utils/api.js";
import {
    WORKFLOW_RELEASE_STATUSES,
    WorkflowReleaseStatus,
    normalizeWorkflowScriptId,
    parseWorkflowRecordTypesFromSdf,
    parseWorkflowSdfXml
} from "../utils/workflows.js";

const execAsync = util.promisify(exec);
const EXEC_MAX_BUFFER = 20 * 1024 * 1024; // 20 MB

export interface ViewWorkflowArgs {
    scriptId?: string;
    searchTerm?: string;
    recordType?: string;
    releaseStatus?: WorkflowReleaseStatus;
    limit?: number;
    includeRawXml?: boolean;
}

const fileExists = async (targetPath: string): Promise<boolean> => {
    try {
        await fs.access(targetPath);
        return true;
    } catch {
        return false;
    }
};

export interface WorkflowSummaryMeta {
    id?: number;
    scriptId: string;
    name?: string;
    description?: string;
    recordTypes?: string[];
    recordType?: string;
    releaseStatus?: string;
    isInactive?: boolean;
    enableLogging?: boolean;
    keepHistory?: string;
    initOnCreate?: boolean;
    initOnViewOrUpdate?: boolean;
    initOnSchedule?: boolean;
    statesCount?: number;
    targetFields?: string[];
    customActionScripts?: string[];
}

// In-memory cache of workflow header summaries keyed by "<sdfId>:<scriptId>"
const workflowSummaryCache = new Map<string, WorkflowSummaryMeta>();

export const cacheWorkflowSummary = (sdfId: string, meta: WorkflowSummaryMeta) => {
    if (!sdfId || !meta.scriptId) return;
    const key = `${sdfId}:${meta.scriptId.toLowerCase()}`;
    const existing = workflowSummaryCache.get(key);
    workflowSummaryCache.set(key, {
        ...existing,
        ...meta,
        scriptId: meta.scriptId.toLowerCase()
    });
};

export const updateWorkflowSummaryCacheFromXml = (
    sdfId: string,
    xmlContent: string,
    fallbackScriptId: string
) => {
    const summary = extractSummaryFromWorkflowXml(xmlContent, fallbackScriptId);
    if (summary) {
        cacheWorkflowSummary(sdfId, summary);
    }
};

const getCachedWorkflowSummary = (sdfId: string, scriptId: string): WorkflowSummaryMeta | undefined => {
    if (!sdfId || !scriptId) return undefined;
    return workflowSummaryCache.get(`${sdfId}:${scriptId.toLowerCase()}`);
};

/**
 * Normalizes a recordType string for comparison (e.g., "Sales Order", "sales_order", "SALESORDER" -> "salesorder";
 * "[scriptid=customrecord_foo]" -> "customrecord_foo").
 */
const normalizeRecordTypeForComparison = (raw: string): string => {
    const trimmed = (raw || "").trim();
    if (!trimmed) return "";
    const bracketMatch = trimmed.match(/^\[scriptid=([^\]]+)\]$/i);
    const unwrapped = bracketMatch && bracketMatch[1] ? bracketMatch[1].trim() : trimmed;
    const lower = unwrapped.toLowerCase();
    if (lower.startsWith("customrecord_") || lower.startsWith("customtransaction_")) {
        return lower;
    }
    return lower.replace(/[\s_-]+/g, "");
};

/**
 * Checks whether a workflow's `recordTypes` array (or `recordType` string) matches the user's `recordTypeFilter`.
 */
const matchesRecordTypeFilter = (meta: WorkflowSummaryMeta, rawFilter: string): boolean => {
    const normFilter = normalizeRecordTypeForComparison(rawFilter);
    if (!normFilter) return true;

    const candidates: string[] = [];
    if (Array.isArray(meta.recordTypes)) {
        candidates.push(...meta.recordTypes);
    }
    if (meta.recordType) {
        candidates.push(...parseWorkflowRecordTypesFromSdf(meta.recordType));
    }

    if (candidates.length === 0) return false;

    for (const candidate of candidates) {
        const normCandidate = normalizeRecordTypeForComparison(candidate);
        if (
            normCandidate === normFilter ||
            normCandidate.includes(normFilter) ||
            candidate.toLowerCase().includes(rawFilter.trim().toLowerCase())
        ) {
            return true;
        }
    }

    return false;
};

/**
 * Extracts a `WorkflowSummaryMeta` object from a full `<workflow>` SDF XML string.
 */
const extractSummaryFromWorkflowXml = (
    xmlContent: string,
    fallbackScriptId: string
): WorkflowSummaryMeta | null => {
    try {
        const parsed = parseWorkflowSdfXml(xmlContent, fallbackScriptId);
        const recordTypes: string[] = Array.isArray(parsed.recordTypes) ? parsed.recordTypes : [];
        const selfLower = String(parsed.scriptId || fallbackScriptId).toLowerCase();

        const targetFieldsSet = new Set<string>();
        const customActionScriptsSet = new Set<string>();

        const addFieldRef = (rawField?: string) => {
            if (!rawField || typeof rawField !== "string") return;
            const trimmed = rawField.trim();
            if (!trimmed) return;
            // Strip self workflow/state prefix on custworkflow_* / custwfstate_* if present
            if (trimmed.toLowerCase().startsWith(`${selfLower}.`)) {
                const parts = trimmed.split(".");
                targetFieldsSet.add(parts[parts.length - 1]);
            } else {
                targetFieldsSet.add(trimmed);
            }
        };

        const addScriptRef = (rawScript?: string) => {
            if (!rawScript || typeof rawScript !== "string") return;
            const trimmed = rawScript.trim().toLowerCase();
            if (!trimmed) return;
            const baseScriptId = trimmed.split(".")[0];
            if (baseScriptId.startsWith("customscript_")) {
                customActionScriptsSet.add(baseScriptId);
            }
        };

        if (Array.isArray(parsed.states)) {
            for (const st of parsed.states) {
                if (!st || !Array.isArray(st.actions)) continue;
                for (const act of st.actions) {
                    if (!act || typeof act !== "object") continue;
                    addFieldRef(act.field);
                    addFieldRef(act.resultField);
                    addScriptRef(act.script);
                }
            }
        }

        // Also scan XML for any [scriptid=customscript_...] references
        const scriptRegex = /\[scriptid=(customscript_[a-zA-Z0-9_]+)(?:\.[a-zA-Z0-9_]+)*\]/gi;
        let match: RegExpExecArray | null;
        while ((match = scriptRegex.exec(xmlContent)) !== null) {
            if (match[1]) {
                customActionScriptsSet.add(match[1].toLowerCase());
            }
        }

        const targetFields = Array.from(targetFieldsSet);
        const customActionScripts = Array.from(customActionScriptsSet);

        return {
            scriptId: selfLower,
            ...(parsed.name !== undefined ? { name: parsed.name } : {}),
            ...(parsed.description !== undefined ? { description: parsed.description } : {}),
            ...(recordTypes.length > 0
                ? {
                      recordTypes,
                      recordType: recordTypes.join("|")
                  }
                : {}),
            ...(parsed.releaseStatus !== undefined ? { releaseStatus: parsed.releaseStatus } : {}),
            ...(parsed.isInactive !== undefined ? { isInactive: parsed.isInactive } : {}),
            ...(parsed.enableLogging !== undefined ? { enableLogging: parsed.enableLogging } : {}),
            ...(parsed.keepHistory !== undefined ? { keepHistory: parsed.keepHistory } : {}),
            ...(parsed.initOnCreate !== undefined ? { initOnCreate: parsed.initOnCreate } : {}),
            ...(parsed.initOnViewOrUpdate !== undefined
                ? { initOnViewOrUpdate: parsed.initOnViewOrUpdate }
                : {}),
            ...(parsed.initOnSchedule !== undefined ? { initOnSchedule: parsed.initOnSchedule } : {}),
            ...(typeof parsed.statesCount === "number" ? { statesCount: parsed.statesCount } : {}),
            ...(targetFields.length > 0 ? { targetFields } : {}),
            ...(customActionScripts.length > 0 ? { customActionScripts } : {})
        };
    } catch {
        return null;
    }
};

/**
 * Attempts to fetch workflow metadata rows via SuiteQL (`SELECT * FROM workflow`) for fast listing / enrichment.
 * Uses `SELECT *` so NetSuite never rejects the query due to account-specific or version-specific column names.
 * Never throws; returns a map keyed by lowercase scriptId.
 */
const tryQueryWorkflowMetadataMap = async (
    sdfId: string
): Promise<Map<string, WorkflowSummaryMeta>> => {
    const map = new Map<string, WorkflowSummaryMeta>();
    const candidateQueries = [
        `SELECT * FROM workflow ORDER BY id DESC`,
        `SELECT id, scriptid, name, description, recordtype, releasestatus, isinactive FROM workflow`
    ];

    for (const sql of candidateQueries) {
        try {
            const res = await callNetsuiteRestlet({
                action: "RUN_SUITE_QL",
                query: sql
            });

            if (res && res.success && Array.isArray(res.results) && res.results.length > 0) {
                for (const row of res.results) {
                    if (!row || typeof row !== "object") continue;
                    const rawScriptId =
                        row.scriptid != null ? String(row.scriptid).trim().toLowerCase() : "";
                    if (!rawScriptId) continue;

                    const rawRecType =
                        row.recordtype ??
                        row.recordtypes ??
                        row.subrecordtype ??
                        row. targetrecordtype;
                    const recordTypes =
                        rawRecType != null
                            ? parseWorkflowRecordTypesFromSdf(String(rawRecType))
                            : undefined;

                    const rawLogging = row.islogenabled ?? row.logging ?? row.enablelogging;
                    const meta: WorkflowSummaryMeta = {
                        ...(row.id != null && !Number.isNaN(Number(row.id))
                            ? { id: Number(row.id) }
                            : {}),
                        scriptId: rawScriptId,
                        ...(row.name != null ? { name: String(row.name) } : {}),
                        ...(row.description != null && String(row.description) !== ""
                            ? { description: String(row.description) }
                            : {}),
                        ...(recordTypes && recordTypes.length > 0
                            ? {
                                  recordTypes,
                                  recordType: recordTypes.join("|")
                              }
                            : {}),
                        ...(row.releasestatus != null
                            ? { releaseStatus: String(row.releasestatus) }
                            : {}),
                        ...(row.isinactive != null
                            ? { isInactive: String(row.isinactive).toUpperCase() === "T" }
                            : {}),
                        ...(rawLogging != null
                            ? { enableLogging: String(rawLogging).toUpperCase() === "T" }
                            : {}),
                        ...(row.keephistory != null ? { keepHistory: String(row.keephistory) } : {})
                    };

                    map.set(rawScriptId, meta);
                    cacheWorkflowSummary(sdfId, meta);
                }
                break;
            }
        } catch {
            // Try next fallback query or fall back to SDF batch import
        }
    }

    return map;
};

/**
 * Batch-imports workflow XML files into `tempProject` (or reads from local `objectsDir` / in-memory cache)
 * to populate `name`, `recordTypes`, `releaseStatus`, `isInactive`, `initOnCreate`, `initOnViewOrUpdate`,
 * and `statesCount` for workflows whose metadata is not yet known.
 */
const enrichWorkflowSummariesFromSdf = async (args: {
    tempProject: TempSdfProject;
    localObjectsDir: string;
    scriptIdsToEnrich: string[];
    metaMap: Map<string, WorkflowSummaryMeta>;
}): Promise<void> => {
    const { tempProject, localObjectsDir, scriptIdsToEnrich, metaMap } = args;
    const sdfId = tempProject.sdfId;
    const hasLocalObjectsDir = await fileExists(localObjectsDir);

    const needsRemoteImport: string[] = [];

    for (const sId of scriptIdsToEnrich) {
        const lowerId = sId.toLowerCase();
        const existing = metaMap.get(lowerId);
        if (
            existing &&
            existing.recordTypes &&
            existing.recordTypes.length > 0 &&
            existing.name &&
            existing.statesCount !== undefined
        ) {
            continue;
        }

        // 1. Check in-memory cache
        const cached = getCachedWorkflowSummary(sdfId, lowerId);
        if (
            cached &&
            cached.recordTypes &&
            cached.recordTypes.length > 0 &&
            cached.statesCount !== undefined
        ) {
            metaMap.set(lowerId, { ...existing, ...cached });
            continue;
        }

        // 2. Check local project Objects/ directory
        if (hasLocalObjectsDir) {
            const localXmlPath = await findExistingObjectFile(localObjectsDir, lowerId);
            if (localXmlPath && (await fileExists(localXmlPath))) {
                try {
                    const localXml = await fs.readFile(localXmlPath, "utf-8");
                    const summary = extractSummaryFromWorkflowXml(localXml, lowerId);
                    if (summary) {
                        const merged = { ...existing, ...summary };
                        metaMap.set(lowerId, merged);
                        cacheWorkflowSummary(sdfId, merged);
                        continue;
                    }
                } catch {
                    // Fall through to remote import
                }
            }
        }

        needsRemoteImport.push(lowerId);
    }

    if (needsRemoteImport.length === 0) {
        return;
    }

    // 3. Batch-import from NetSuite via `suitecloud object:import --type workflow --scriptid ...`
    // If we need most/all workflows in the account, `--scriptid ALL` imports all workflows in a single CLI request.
    // Otherwise, chunk explicit scriptIds into batches of 40.
    const IMPORT_CHUNK_SIZE = 40;
    const useImportAll = needsRemoteImport.length > IMPORT_CHUNK_SIZE;

    if (useImportAll) {
        try {
            await execAsync(
                `suitecloud object:import --type workflow --scriptid ALL --destinationfolder /Objects`,
                { cwd: tempProject.tempDir, maxBuffer: EXEC_MAX_BUFFER }
            );
        } catch {
            // If `--scriptid ALL` fails on a partial object, fall back to chunked imports below
        }
    }

    const stillMissingAfterAll: string[] = [];
    for (const sId of needsRemoteImport) {
        const downloadedPath = tempProject.getLocalObjectPath(sId);
        if (await fileExists(downloadedPath)) {
            try {
                const xmlContent = await fs.readFile(downloadedPath, "utf-8");
                const summary = extractSummaryFromWorkflowXml(xmlContent, sId);
                if (summary) {
                    const merged = { ...metaMap.get(sId), ...summary };
                    metaMap.set(sId, merged);
                    cacheWorkflowSummary(sdfId, merged);
                }
            } catch {
                // Ignore parse error on individual workflow
            }
        } else {
            stillMissingAfterAll.push(sId);
        }
    }

    // If we didn't run `--scriptid ALL` (or if `--scriptid ALL` didn't import everything), import in chunks
    if (stillMissingAfterAll.length > 0 && !useImportAll) {
        for (let i = 0; i < stillMissingAfterAll.length; i += IMPORT_CHUNK_SIZE) {
            const chunk = stillMissingAfterAll.slice(i, i + IMPORT_CHUNK_SIZE);
            try {
                await execAsync(
                    `suitecloud object:import --type workflow --scriptid ${chunk.join(" ")} --destinationfolder /Objects`,
                    { cwd: tempProject.tempDir, maxBuffer: EXEC_MAX_BUFFER }
                );
            } catch {
                // Ignore batch failure if one workflow in the chunk could not be imported
            }

            for (const sId of chunk) {
                const downloadedPath = tempProject.getLocalObjectPath(sId);
                if (await fileExists(downloadedPath)) {
                    try {
                        const xmlContent = await fs.readFile(downloadedPath, "utf-8");
                        const summary = extractSummaryFromWorkflowXml(xmlContent, sId);
                        if (summary) {
                            const merged = { ...metaMap.get(sId), ...summary };
                            metaMap.set(sId, merged);
                            cacheWorkflowSummary(sdfId, merged);
                        }
                    } catch {
                        // Ignore parse error
                    }
                }
            }
        }
    }
};

export const viewWorkflowTool: ToolDefinition = {
    name: "netsuite_view_workflow",
    description:
        "Inspects an existing NetSuite SuiteFlow Workflow (`customworkflow_*`) via SDF in an isolated temporary SDF project, OR lists/searches existing workflows (including which record types each workflow is deployed to) when `scriptId` is omitted.\n\n" +
        "HOW TO USE (TWO MODES):\n" +
        "1. Inspect a Specific Workflow (`scriptId` provided):\n" +
        "   - Pass `scriptId` (e.g., `'customworkflow_so_approval'`) to download and parse its full SDF `<workflow>` XML definition.\n" +
        "   - Returns the workflow's header properties, target `recordTypes`, initiation triggers (`initOnCreate`, `initOnViewOrUpdate`, `initConditionFormula`, `initSavedSearch`), workflow custom fields (`custworkflow_*`), and all states (`workflowstate_*`) with their state fields (`custwfstate_*`), actions (`workflowaction_*`), and state transitions (`workflowtransition_*`) in the exact JSON structure accepted by `netsuite_upsert_workflow`.\n" +
        "   - Always call this tool before updating an existing workflow in a new session so you know its current state IDs, action IDs, transition IDs, and trigger settings.\n" +
        "2. List / Search Workflows by Record Type, Status, Field, Script, or Keyword (`scriptId` omitted):\n" +
        "   - Omit `scriptId` and optionally pass `recordType` (e.g., `'SALESORDER'`, `'Sales Order'`, `'CUSTOMER'`, `'customrecord_my_rec'`), `releaseStatus` (`'RELEASED'`, `'TESTING'`, `'NOTINITIATING'`, `'SUSPENDED'`), and/or `searchTerm` (matches workflow `scriptId`, `name`, `description`, `recordTypes`, `targetFields`, or `customActionScripts`) to discover existing workflows in the active NetSuite environment.\n" +
        "   - Each listed workflow includes its `scriptId`, `name`, `recordTypes` (the record type(s) the workflow is deployed to), `releaseStatus`, `isInactive`, `enableLogging`, `initOnCreate`, `initOnViewOrUpdate`, `statesCount`, `targetFields` (fields modified or targeted by actions in the workflow), and `customActionScripts` (Workflow Action Scripts `customscript_*` invoked by the workflow).",
    meta: {
        isDestructive: false,
        requiresSdf: true,
        category: "workflows"
    },
    inputSchema: {
        type: "object",
        properties: {
            scriptId: {
                type: "string",
                description:
                    "(Optional) The script ID of the workflow (`customworkflow_*`) to download and inspect. If provided without the 'customworkflow_' prefix, 'customworkflow_' is automatically prepended. Omit `scriptId` to list/search workflows."
            },
            searchTerm: {
                type: "string",
                description:
                    "(Optional, used when `scriptId` is omitted) Case-insensitive partial search term to filter workflows by scriptId, name, description, recordType, targetFields (e.g. 'custbody_approval_status'), or customActionScripts (e.g. 'customscript_my_wa')."
            },
            recordType: {
                type: "string",
                description:
                    "(Optional, used when `scriptId` is omitted) Case-insensitive target record type filter to find workflows deployed to a specific record (e.g., `'SALESORDER'`, `'Sales Order'`, `'CUSTOMER'`, `'INVOICE'`, or `'customrecord_my_rec'`)."
            },
            releaseStatus: {
                type: "string",
                enum: WORKFLOW_RELEASE_STATUSES,
                description:
                    "(Optional, used when `scriptId` is omitted) Filter listed workflows by release status ('RELEASED', 'TESTING', 'NOTINITIATING', 'SUSPENDED')."
            },
            limit: {
                type: "number",
                description:
                    "(Optional, used when `scriptId` is omitted) Maximum number of matching workflows to return (1 to 1000, default: 100)."
            },
            includeRawXml: {
                type: "boolean",
                description:
                    "(Optional, used when `scriptId` is provided) Whether to include the raw SDF `<workflow>` XML string (`rawXml`) in the response alongside the parsed JSON definition. Defaults to false."
            }
        }
    },
    execute: async (args: ViewWorkflowArgs, server: Server) => {
        try {
            const rawScriptId = typeof args?.scriptId === "string" ? args.scriptId.trim() : "";
            const projectRoot = await getProjectRoot(server);
            const projectConfig = await getProjectConfig(projectRoot);
            const sdfSrcDir = await getSdfSrcDir(projectRoot, projectConfig);
            const objectsDir = path.join(sdfSrcDir, "Objects");

            // =================================================================
            // MODE 1: INSPECT A SPECIFIC WORKFLOW BY SCRIPT ID
            // =================================================================
            if (rawScriptId) {
                const scriptId = normalizeWorkflowScriptId(rawScriptId);
                const localXmlPath = (await fileExists(objectsDir))
                    ? await findExistingObjectFile(objectsDir, scriptId)
                    : null;

                return await withTempSdfProject(
                    {
                        projectRoot,
                        projectConfig,
                        tempDirPrefix: "netsuite-mcp-wf-view-"
                    },
                    async (tempProject) => {
                        let xmlContent: string | null = null;
                        let source: "netsuite_sdf" | "local_sdf_only" = "netsuite_sdf";
                        let importError: string | undefined;
                        let notFoundOnly = false;

                        try {
                            const downloadedPath = await downloadSdfObjectInTempProject(
                                tempProject,
                                scriptId,
                                "workflow"
                            );
                            if (await fileExists(downloadedPath)) {
                                xmlContent = await fs.readFile(downloadedPath, "utf-8");
                            }
                        } catch (err: any) {
                            importError = formatCliErrorOutput(err);
                            notFoundOnly = err instanceof SdfObjectNotFoundError;
                            if (notFoundOnly) {
                                try {
                                    const fallbackPath = await downloadSdfObjectInTempProject(
                                        tempProject,
                                        scriptId,
                                        "ALL"
                                    );
                                    if (await fileExists(fallbackPath)) {
                                        xmlContent = await fs.readFile(fallbackPath, "utf-8");
                                        importError = undefined;
                                        notFoundOnly = false;
                                    }
                                } catch (fallbackErr: any) {
                                    notFoundOnly = fallbackErr instanceof SdfObjectNotFoundError;
                                    if (!notFoundOnly) {
                                        importError = formatCliErrorOutput(fallbackErr);
                                    }
                                }
                            }
                        }

                        if (!xmlContent && localXmlPath && (await fileExists(localXmlPath))) {
                            xmlContent = await fs.readFile(localXmlPath, "utf-8");
                            source = "local_sdf_only";
                        }

                        if (!xmlContent) {
                            const errorMessage = notFoundOnly
                                ? `Workflow '${scriptId}' was not found in the active NetSuite environment via SDF or in the local project.`
                                : `Failed to import workflow '${scriptId}' via SDF (NetSuite could not be queried).`;
                            return {
                                content: [
                                    {
                                        type: "text",
                                        text: JSON.stringify(
                                            {
                                                success: false,
                                                scriptId,
                                                foundInNetsuite: false,
                                                foundLocally: false,
                                                errorMessage,
                                                ...(importError ? { sdfDetails: importError.trim() } : {})
                                            },
                                            null,
                                            2
                                        )
                                    }
                                ],
                                isError: true
                            };
                        }

                        const parsedWorkflow = parseWorkflowSdfXml(xmlContent, scriptId);
                        const summary = extractSummaryFromWorkflowXml(xmlContent, scriptId);
                        if (summary) {
                            cacheWorkflowSummary(tempProject.sdfId, summary);
                        }

                        const payload: Record<string, any> = {
                            success: true,
                            mode: "view",
                            source,
                            foundInNetsuite: source === "netsuite_sdf",
                            localSdfObjectXml: localXmlPath
                                ? {
                                      exists: true,
                                      path: (
                                          path.relative(projectRoot, localXmlPath) || localXmlPath
                                      ).replace(/\\/g, "/")
                                  }
                                : { exists: false },
                            ...parsedWorkflow,
                            ...(args.includeRawXml ? { rawXml: xmlContent } : {})
                        };

                        return {
                            content: [
                                {
                                    type: "text",
                                    text: JSON.stringify(payload, null, 2)
                                }
                            ]
                        };
                    }
                );
            }

            // =================================================================
            // MODE 2: LIST / SEARCH WORKFLOWS WHEN SCRIPT ID IS OMITTED
            // =================================================================
            const searchTerm = typeof args?.searchTerm === "string" ? args.searchTerm.trim() : "";
            const lowerTerm = searchTerm.toLowerCase();
            const recordTypeFilter =
                typeof args?.recordType === "string" ? args.recordType.trim() : "";
            const releaseStatusFilter =
                typeof args?.releaseStatus === "string"
                    ? args.releaseStatus.trim().toUpperCase()
                    : "";
            const rawLimit = args?.limit != null ? Number(args.limit) : 100;
            const limit =
                !Number.isNaN(rawLimit) && rawLimit > 0
                    ? Math.min(Math.floor(rawLimit), 1000)
                    : 100;

            return await withTempSdfProject(
                {
                    projectRoot,
                    projectConfig,
                    tempDirPrefix: "netsuite-mcp-wf-list-"
                },
                async (tempProject) => {
                    const [sdfResult, suiteQlMetaMap] = await Promise.all([
                        execAsync(`suitecloud object:list --type workflow`, {
                            cwd: tempProject.tempDir,
                            maxBuffer: EXEC_MAX_BUFFER
                        })
                            .then((res) => ({ stdout: res.stdout, error: undefined as string | undefined }))
                            .catch((err: any) => ({
                                stdout: "",
                                error: formatCliErrorOutput(err)
                            })),
                        tryQueryWorkflowMetadataMap(tempProject.sdfId)
                    ]);

                    if (sdfResult.error) {
                        return {
                            content: [
                                {
                                    type: "text",
                                    text: `Error listing workflows via SDF.\nSuiteCloud CLI output: ${sdfResult.error}`
                                }
                            ],
                            isError: true
                        };
                    }

                    const allScriptIds = new Set<string>();
                    if (sdfResult && typeof sdfResult.stdout === "string") {
                        for (const rawLine of sdfResult.stdout.split(/\r?\n/)) {
                            const line = rawLine.trim();
                            if (!line) continue;
                            const match = line.match(/^(?:workflow:)?(customworkflow_[a-zA-Z0-9_]+)$/i);
                            if (match && match[1]) {
                                allScriptIds.add(match[1].toLowerCase());
                            }
                        }
                    }

                    for (const sId of suiteQlMetaMap.keys()) {
                        allScriptIds.add(sId);
                    }

                    const allScriptIdsArray = Array.from(allScriptIds);

                    // Enrich workflows with name, recordTypes, releaseStatus, etc. from cache / local Objects / SDF batch import.
                    // - When filtering by recordType, releaseStatus, or searchTerm, we enrich all workflows first so we can filter accurately on name/recordTypes/releaseStatus.
                    // - When no filter is passed, we enrich the first `limit` workflows (or all if <= 150) so every returned item shows its deployed recordTypes and status.
                    const needsFullScanForFilter = Boolean(
                        recordTypeFilter || releaseStatusFilter || lowerTerm
                    );
                    const idsToEnrich = needsFullScanForFilter
                        ? allScriptIdsArray
                        : allScriptIdsArray.slice(0, Math.max(limit, 150));

                    await enrichWorkflowSummariesFromSdf({
                        tempProject,
                        localObjectsDir: objectsDir,
                        scriptIdsToEnrich: idsToEnrich,
                        metaMap: suiteQlMetaMap
                    });

                    const matchedWorkflows: Record<string, any>[] = [];
                    for (const sId of allScriptIdsArray) {
                        const meta =
                            suiteQlMetaMap.get(sId) ||
                            getCachedWorkflowSummary(tempProject.sdfId, sId) || {
                                scriptId: sId
                            };

                        if (releaseStatusFilter) {
                            const itemStatus = String(meta.releaseStatus || "").toUpperCase();
                            if (itemStatus !== releaseStatusFilter) continue;
                        }

                        if (recordTypeFilter) {
                            if (!matchesRecordTypeFilter(meta, recordTypeFilter)) {
                                continue;
                            }
                        }

                        if (lowerTerm) {
                            const matchId = sId.includes(lowerTerm);
                            const matchName = meta.name
                                ? String(meta.name).toLowerCase().includes(lowerTerm)
                                : false;
                            const matchDesc = meta.description
                                ? String(meta.description).toLowerCase().includes(lowerTerm)
                                : false;
                            const matchRecType = matchesRecordTypeFilter(meta, lowerTerm);
                            const matchTargetField = Array.isArray(meta.targetFields)
                                ? meta.targetFields.some((f) => f.toLowerCase().includes(lowerTerm))
                                : false;
                            const matchCustomScript = Array.isArray(meta.customActionScripts)
                                ? meta.customActionScripts.some((sc) =>
                                      sc.toLowerCase().includes(lowerTerm)
                                  )
                                : false;
                            if (
                                !matchId &&
                                !matchName &&
                                !matchDesc &&
                                !matchRecType &&
                                !matchTargetField &&
                                !matchCustomScript
                            ) {
                                continue;
                            }
                        }

                        const item: Record<string, any> = {
                            scriptId: sId,
                            ...(meta.id !== undefined ? { internalId: meta.id } : {}),
                            ...(meta.name !== undefined ? { name: meta.name } : {}),
                            ...(meta.description !== undefined && meta.description !== ""
                                ? { description: meta.description }
                                : {}),
                            ...(meta.recordTypes && meta.recordTypes.length > 0
                                ? {
                                      recordTypes: meta.recordTypes,
                                      recordType: meta.recordTypes.join("|")
                                  }
                                : meta.recordType !== undefined
                                  ? { recordType: meta.recordType }
                                  : {}),
                            ...(meta.releaseStatus !== undefined
                                ? { releaseStatus: meta.releaseStatus }
                                : {}),
                            ...(meta.isInactive !== undefined ? { isInactive: meta.isInactive } : {}),
                            ...(meta.enableLogging !== undefined
                                ? { enableLogging: meta.enableLogging }
                                : {}),
                            ...(meta.keepHistory !== undefined ? { keepHistory: meta.keepHistory } : {}),
                            ...(meta.initOnCreate !== undefined
                                ? { initOnCreate: meta.initOnCreate }
                                : {}),
                            ...(meta.initOnViewOrUpdate !== undefined
                                ? { initOnViewOrUpdate: meta.initOnViewOrUpdate }
                                : {}),
                            ...(meta.initOnSchedule !== undefined
                                ? { initOnSchedule: meta.initOnSchedule }
                                : {}),
                            ...(meta.statesCount !== undefined ? { statesCount: meta.statesCount } : {}),
                            ...(meta.targetFields && meta.targetFields.length > 0
                                ? { targetFields: meta.targetFields }
                                : {}),
                            ...(meta.customActionScripts && meta.customActionScripts.length > 0
                                ? { customActionScripts: meta.customActionScripts }
                                : {})
                        };

                        matchedWorkflows.push(item);
                    }

                    const limitedWorkflows = matchedWorkflows.slice(0, limit);
                    const payload: Record<string, any> = {
                        success: true,
                        mode: "list",
                        ...(searchTerm ? { searchTerm } : {}),
                        ...(recordTypeFilter ? { recordType: args.recordType } : {}),
                        ...(releaseStatusFilter ? { releaseStatus: releaseStatusFilter } : {}),
                        totalMatchingCount: matchedWorkflows.length,
                        count: limitedWorkflows.length,
                        workflows: limitedWorkflows
                    };

                    return {
                        content: [
                            {
                                type: "text",
                                text: JSON.stringify(payload, null, 2)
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
                        text: `Error viewing workflow: ${error.message}`
                    }
                ],
                isError: true
            };
        }
    }
};
