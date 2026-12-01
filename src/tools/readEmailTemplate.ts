import { ToolDefinition } from "../types/index.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { getProjectRoot } from "../utils/mcp.js";
import { getProjectConfig } from "../utils/project.js";
import {
    DEFAULT_TEMPLATE_MAX_CHARS,
    formatPaginatedTemplateContent,
    readEmailTemplateFromSdf
} from "../utils/templates.js";

type ReadEmailTemplateArgs = {
    scriptId: string;
    startLine?: number;
    endLine?: number;
    maxChars?: number;
    includeRawXml?: boolean;
};

export const readEmailTemplateTool: ToolDefinition = {
    name: "netsuite_read_email_template",
    description:
        "Downloads and reads an Email Template (custemailtmpl_*) and its inline HTML / FreeMarker body (<scriptId>.template.html) or File Cabinet media item reference (<mediaitem>) from the active NetSuite environment via an isolated temporary SDF project. When usesmedia is false, always saves a clean local copy of the raw HTML template file to 'templateFilePath' (e.g., '/tmp/netsuite-mcp-previews/<scriptId>.template.html') and supports optional 'startLine', 'endLine', and 'maxChars' pagination.",
    meta: {
        isDestructive: false,
        requiresSdf: true
    },
    inputSchema: {
        type: "object",
        properties: {
            scriptId: {
                type: "string",
                description:
                    "The script ID of the Email Template (e.g., 'custemailtmpl_order_confirm'). Case-insensitive; automatically prepends 'custemailtmpl_' if omitted."
            },
            startLine: {
                type: "number",
                description:
                    "Optional 1-based starting line number of 'htmlContent' to return inline (when usesmedia is false). Omit to start from line 1."
            },
            endLine: {
                type: "number",
                description:
                    "Optional 1-based ending line number (inclusive) of 'htmlContent' to return inline (when usesmedia is false). Omit to read through the end of the template (subject to 'maxChars')."
            },
            maxChars: {
                type: "number",
                description:
                    `Optional maximum number of characters of 'htmlContent' to return inline (defaults to ${DEFAULT_TEMPLATE_MAX_CHARS}). The complete, unescaped HTML template is always saved to 'templateFilePath' on disk.`
            },
            includeRawXml: {
                type: "boolean",
                description:
                    "Optional flag (default false). If true, also includes the raw '<emailtemplate>' SDF XML definition ('rawXml') in the response."
            }
        },
        required: ["scriptId"]
    },
    execute: async (args: ReadEmailTemplateArgs, server: Server) => {
        try {
            const rawScriptId = (args?.scriptId || "").trim();
            if (!rawScriptId) {
                return {
                    content: [
                        {
                            type: "text",
                            text: "Error: 'scriptId' is required."
                        }
                    ],
                    isError: true
                };
            }

            const projectRoot = await getProjectRoot(server);
            const projectConfig = await getProjectConfig(projectRoot);

            const parsed = await readEmailTemplateFromSdf(
                projectRoot,
                rawScriptId,
                projectConfig
            );

            let paginationFields: Record<string, any> = {};
            if (parsed.htmlContent !== undefined) {
                const paginated = await formatPaginatedTemplateContent({
                    fileName: `${parsed.scriptId}.template.html`,
                    fullText: parsed.htmlContent,
                    startLine: args?.startLine,
                    endLine: args?.endLine,
                    maxChars: args?.maxChars,
                    upsertToolName: "netsuite_upsert_email_template"
                });

                paginationFields = {
                    templateFilePath: paginated.templateFilePath,
                    previewFilePath: paginated.previewFilePath,
                    totalLines: paginated.totalLines,
                    totalChars: paginated.totalChars,
                    startLine: paginated.startLine,
                    endLine: paginated.endLine,
                    truncated: paginated.truncated,
                    ...(paginated.truncationNote
                        ? { truncationNote: paginated.truncationNote }
                        : {}),
                    htmlContent: paginated.content
                };
            }

            const payload: Record<string, any> = {
                scriptId: parsed.scriptId,
                name: parsed.name,
                ...(parsed.subject !== undefined ? { subject: parsed.subject } : {}),
                ...(parsed.description !== undefined ? { description: parsed.description } : {}),
                ...(parsed.recordtype !== undefined ? { recordtype: parsed.recordtype } : {}),
                usesmedia: parsed.usesmedia,
                ...(parsed.mediaitem !== undefined ? { mediaitem: parsed.mediaitem } : {}),
                addunsubscribelink: parsed.addunsubscribelink,
                addcompanyaddress: parsed.addcompanyaddress,
                isprivate: parsed.isprivate,
                isinactive: parsed.isinactive,
                ...(parsed.version !== undefined ? { version: parsed.version } : {}),
                ...paginationFields,
                ...(args?.includeRawXml ? { rawXml: parsed.rawXml } : {})
            };

            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify(payload, null, 2)
                    }
                ]
            };
        } catch (error: any) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error reading Email Template: ${error.message}`
                    }
                ],
                isError: true
            };
        }
    }
};
