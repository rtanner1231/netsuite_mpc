import { ToolDefinition } from "../types/index.js";
import { callNetsuiteRestlet } from "../utils/api.js";
import {
    DEFAULT_TEMPLATE_MAX_CHARS,
    writeManagedTemplatePreviewFile
} from "../utils/templates.js";

type RunSuiteQlArgs = {
    query: string;
    limit?: number;
    offset?: number;
};

const DEFAULT_SUITEQL_ROW_LIMIT = 200;

export const runSuiteQlTool: ToolDefinition = {
    name: "netsuite_run_suite_ql",
    description:
        "Execute a SuiteQL query within NetSuite via the MCP RESTlet and return the mapped result rows, total row count ('totalRows'), and elapsed execution time ('timeElapsedMS'). Supports optional 'limit' (default 200 rows returned inline) and 'offset' pagination; if a query returns more rows than 'limit' (or exceeds the inline character threshold), the complete result set is automatically saved to 'resultsFilePath' on disk so large result sets never overflow tool output limits.",
    meta: {
        isDestructive: false,
        requiresSdf: false
    },
    inputSchema: {
        type: "object",
        properties: {
            query: {
                type: "string",
                description: "The SuiteQL query string to execute."
            },
            limit: {
                type: "number",
                description:
                    `Optional maximum number of rows to return inline (defaults to ${DEFAULT_SUITEQL_ROW_LIMIT}, max 5000). If the query returns more rows than 'limit', the full result set is saved to 'resultsFilePath' on disk.`
            },
            offset: {
                type: "number",
                description:
                    "Optional 0-based starting row index for paging through inline results (defaults to 0)."
            }
        },
        required: ["query"]
    },
    execute: async (args: RunSuiteQlArgs) => {
        try {
            const payload = { action: "RUN_SUITE_QL", query: args.query };
            const response = await callNetsuiteRestlet(payload);

            if (!response || !response.success || !Array.isArray(response.results)) {
                return {
                    content: [{ type: "text", text: JSON.stringify(response, null, 2) }],
                    ...(response && !response.success ? { isError: true } : {})
                };
            }

            const allRows: any[] = response.results;
            const totalRows = allRows.length;

            const offset =
                typeof args?.offset === "number" &&
                Number.isFinite(args.offset) &&
                args.offset > 0
                    ? Math.floor(args.offset)
                    : 0;
            const limit =
                typeof args?.limit === "number" &&
                Number.isFinite(args.limit) &&
                args.limit > 0
                    ? Math.min(5000, Math.floor(args.limit))
                    : DEFAULT_SUITEQL_ROW_LIMIT;

            let slicedRows = allRows.slice(offset, offset + limit);
            let isTruncated = offset > 0 || offset + slicedRows.length < totalRows;
            let charTruncated = false;

            // Also guard against wide rows (e.g. 200 rows x 50 columns exceeding DEFAULT_TEMPLATE_MAX_CHARS)
            if (
                slicedRows.length > 1 &&
                JSON.stringify(slicedRows).length > DEFAULT_TEMPLATE_MAX_CHARS
            ) {
                charTruncated = true;
                isTruncated = true;
                while (
                    slicedRows.length > 1 &&
                    JSON.stringify(slicedRows).length > DEFAULT_TEMPLATE_MAX_CHARS
                ) {
                    slicedRows = slicedRows.slice(
                        0,
                        Math.max(1, Math.floor(slicedRows.length / 2))
                    );
                }
            }

            let resultsFilePath: string | undefined;
            if (isTruncated) {
                resultsFilePath = await writeManagedTemplatePreviewFile(
                    "suiteql_results.json",
                    JSON.stringify(
                        {
                            query: args.query,
                            totalRows,
                            timeElapsedMS: response.timeElapsedMS,
                            results: allRows
                        },
                        null,
                        2
                    )
                );
            }

            const outputPayload: Record<string, any> = {
                success: true,
                totalRows,
                returnedRows: slicedRows.length,
                ...(offset > 0 ? { offset } : {}),
                truncated: isTruncated,
                ...(isTruncated
                    ? {
                          resultsFilePath,
                          truncationNote: charTruncated
                              ? `Result rows were capped at ${slicedRows.length} rows (out of ${totalRows}) to stay within the ${DEFAULT_TEMPLATE_MAX_CHARS}-character inline output budget. Use 'offset'/'limit' to page, add a WHERE / FETCH FIRST clause, or inspect '${resultsFilePath}' on disk for all ${totalRows} rows.`
                              : `Showing rows ${offset + 1}-${offset + slicedRows.length} of ${totalRows} total rows (limit=${limit}). Pass 'offset: ${offset + slicedRows.length}' to view the next page, or inspect '${resultsFilePath}' on disk for all ${totalRows} rows.`
                      }
                    : {}),
                timeElapsedMS: response.timeElapsedMS,
                results: slicedRows
            };

            return {
                content: [{ type: "text", text: JSON.stringify(outputPayload, null, 2) }]
            };
        } catch (error: any) {
            return {
                content: [
                    { type: "text", text: `RESTlet Execution Error: ${error.message}` }
                ],
                isError: true
            };
        }
    }
};
