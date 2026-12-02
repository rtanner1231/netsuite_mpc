import { ToolDefinition } from "../types/index.js";
import { callNetsuiteRestlet } from "../utils/api.js";
import { writeManagedTemplatePreviewFile } from "../utils/templates.js";

type LoadRecordSampleArgs = {
    record_type: string;
    id?: string;
    maxSublistLines?: number;
    includeSystemSublists?: boolean;
};

const DEFAULT_MAX_SUBLIST_LINES = 5;

const SYSTEM_AUDIT_SUBLISTS = new Set([
    "systemnotes",
    "systemnotes2",
    "activeworkflows",
    "workflowhistory",
    "calls",
    "tasks",
    "events",
    "messages",
    "usernotes",
    "mediaitem"
]);

/**
 * Trims a serialized NetSuite `N/record.Record` JSON structure (`{ id, type, isDynamic, fields, sublists }`)
 * so that records with hundreds of line items or 500+ `systemnotes` entries do not overflow the inline MCP response.
 * Returns the trimmed record along with `sublistLineCounts` and `truncatedSublists` metadata.
 */
const trimRecordSampleSublists = (
    rawRecordData: any,
    maxSublistLines: number,
    includeSystemSublists: boolean
): {
    recordData: any;
    sublistLineCounts: Record<string, number>;
    truncatedSublists: Record<string, { returnedLines: number; totalLines: number }>;
    omittedSystemSublists: string[];
    wasTruncated: boolean;
} => {
    const sublistLineCounts: Record<string, number> = {};
    const truncatedSublists: Record<
        string,
        { returnedLines: number; totalLines: number }
    > = {};
    const omittedSystemSublists: string[] = [];

    if (
        !rawRecordData ||
        typeof rawRecordData !== "object" ||
        !rawRecordData.sublists ||
        typeof rawRecordData.sublists !== "object"
    ) {
        return {
            recordData: rawRecordData,
            sublistLineCounts,
            truncatedSublists,
            omittedSystemSublists,
            wasTruncated: false
        };
    }

    const trimmedSublists: Record<string, any> = {};
    let wasTruncated = false;

    for (const [sublistId, sublistVal] of Object.entries(rawRecordData.sublists)) {
        if (!sublistVal || typeof sublistVal !== "object" || Array.isArray(sublistVal)) {
            trimmedSublists[sublistId] = sublistVal;
            continue;
        }

        // NetSuite serializes each sublist as an object with keys like "line 1", "line 2", ... (or "currentline")
        const allKeys = Object.keys(sublistVal);
        const lineKeys = allKeys.filter((k) => k !== "currentline");
        const totalLines = lineKeys.length;
        sublistLineCounts[sublistId] = totalLines;

        const lowerSublistId = sublistId.toLowerCase();
        if (!includeSystemSublists && SYSTEM_AUDIT_SUBLISTS.has(lowerSublistId)) {
            if (totalLines > 0) {
                omittedSystemSublists.push(`${sublistId} (${totalLines} lines)`);
                wasTruncated = true;
            }
            continue;
        }

        if (totalLines <= maxSublistLines) {
            trimmedSublists[sublistId] = sublistVal;
        } else {
            wasTruncated = true;
            const slicedObj: Record<string, any> = {};
            const keptKeys = lineKeys.slice(0, maxSublistLines);
            for (const k of keptKeys) {
                slicedObj[k] = (sublistVal as Record<string, any>)[k];
            }
            trimmedSublists[sublistId] = slicedObj;
            truncatedSublists[sublistId] = {
                returnedLines: keptKeys.length,
                totalLines
            };
        }
    }

    return {
        recordData: {
            ...rawRecordData,
            sublists: trimmedSublists
        },
        sublistLineCounts,
        truncatedSublists,
        omittedSystemSublists,
        wasTruncated
    };
};

export const loadRecordSampleTool: ToolDefinition = {
    name: "netsuite_load_record_sample",
    description:
        "Loads a NetSuite record in dynamic mode as JSON via the MCP RESTlet to inspect its body fields and sublist structure. If 'id' is omitted, automatically searches for and samples the most recently created record of the specified 'record_type'. By default, caps each sublist to the first 'maxSublistLines' (default 5) and omits noisy audit sublists ('systemnotes', 'workflowhistory', etc.) so large transactions/items never overflow context limits, while always saving the complete untruncated record JSON to 'fullRecordFilePath' when any sublist is truncated.",
    meta: {
        isDestructive: false,
        requiresSdf: false
    },
    inputSchema: {
        type: "object",
        properties: {
            record_type: {
                type: "string",
                description:
                    "The NetSuite record type ID (e.g., 'salesorder', 'invoice', 'customer', or a custom record scriptId)."
            },
            id: {
                type: "string",
                description:
                    "(Optional) The internal ID of a specific record to load. If omitted, the latest record of 'record_type' is automatically sampled."
            },
            maxSublistLines: {
                type: "number",
                description:
                    `Optional maximum number of lines to return inline per sublist (defaults to ${DEFAULT_MAX_SUBLIST_LINES}). Pass a larger number (e.g. 100) if you need more sublist lines inline.`
            },
            includeSystemSublists: {
                type: "boolean",
                description:
                    "Optional flag (default false). If true, also includes noisy system/audit sublists such as 'systemnotes', 'activeworkflows', 'workflowhistory', 'messages', and 'usernotes' (still subject to 'maxSublistLines')."
            }
        },
        required: ["record_type"]
    },
    execute: async (args: LoadRecordSampleArgs) => {
        try {
            const payload = {
                action: "RECORD_SAMPLE",
                recordType: args.record_type,
                recordId: args.id
            };
            const response = await callNetsuiteRestlet(payload);

            if (!response || !response.success || !response.recordData) {
                return {
                    content: [{ type: "text", text: JSON.stringify(response, null, 2) }],
                    ...(response && !response.success ? { isError: true } : {})
                };
            }

            const maxSublistLines =
                typeof args?.maxSublistLines === "number" &&
                Number.isFinite(args.maxSublistLines) &&
                args.maxSublistLines >= 0
                    ? Math.floor(args.maxSublistLines)
                    : DEFAULT_MAX_SUBLIST_LINES;
            const includeSystemSublists = Boolean(args?.includeSystemSublists);

            const trimmed = trimRecordSampleSublists(
                response.recordData,
                maxSublistLines,
                includeSystemSublists
            );

            let fullRecordFilePath: string | undefined;
            if (trimmed.wasTruncated) {
                const resolvedId =
                    response.metadata?.resolved_id ?? args.id ?? "sample";
                const safeType = String(args.record_type || "record").toLowerCase();
                fullRecordFilePath = await writeManagedTemplatePreviewFile(
                    `record_sample_${safeType}_${resolvedId}.json`,
                    JSON.stringify(response, null, 2)
                );
            }

            const finalPayload: Record<string, any> = {
                success: true,
                metadata: {
                    ...(response.metadata || {}),
                    maxSublistLines,
                    sublistLineCounts: trimmed.sublistLineCounts,
                    ...(Object.keys(trimmed.truncatedSublists).length > 0
                        ? { truncatedSublists: trimmed.truncatedSublists }
                        : {}),
                    ...(trimmed.omittedSystemSublists.length > 0
                        ? { omittedSystemSublists: trimmed.omittedSystemSublists }
                        : {}),
                    ...(fullRecordFilePath
                        ? {
                              fullRecordFilePath,
                              truncationNote: `Sublists were capped at ${maxSublistLines} lines per sublist (and system audit sublists were omitted) to keep the sample concise. The complete untruncated record JSON is saved at '${fullRecordFilePath}'.`
                          }
                        : {})
                },
                recordData: trimmed.recordData
            };

            return {
                content: [{ type: "text", text: JSON.stringify(finalPayload, null, 2) }]
            };
        } catch (error: any) {
            return {
                content: [{ type: "text", text: `RESTlet Error: ${error.message}` }],
                isError: true
            };
        }
    }
};
