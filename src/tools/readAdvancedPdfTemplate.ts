import { ToolDefinition } from "../types/index.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { getProjectRoot } from "../utils/mcp.js";
import { getProjectConfig } from "../utils/project.js";
import {
    DEFAULT_TEMPLATE_MAX_CHARS,
    formatPaginatedTemplateContent,
    readAdvancedPdfTemplateFromSdf
} from "../utils/templates.js";

type ReadAdvancedPdfTemplateArgs = {
    scriptId: string;
    startLine?: number;
    endLine?: number;
    maxChars?: number;
    includeRawXml?: boolean;
};

export const readAdvancedPdfTemplateTool: ToolDefinition = {
    name: "netsuite_read_advanced_pdf_template",
    description:
        "Downloads and reads an Advanced PDF/HTML Template (custtmpl_*) and its BFO XML / FreeMarker source code (<scriptId>.template.xml) from the active NetSuite environment via an isolated temporary SDF project. Always saves a clean local copy of the raw template file to 'templateFilePath' (e.g., '/tmp/netsuite-mcp-previews/<scriptId>.template.xml') so large templates can be searched/inspected or edited on disk, and supports optional 'startLine', 'endLine', and 'maxChars' pagination.",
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
                    "The script ID of the Advanced PDF Template (e.g., 'custtmpl_custom_invoice'). Case-insensitive; automatically prepends 'custtmpl_' if omitted."
            },
            startLine: {
                type: "number",
                description:
                    "Optional 1-based starting line number of 'pdfContent' to return inline. Omit to start from line 1."
            },
            endLine: {
                type: "number",
                description:
                    "Optional 1-based ending line number (inclusive) of 'pdfContent' to return inline. Omit to read through the end of the template (subject to 'maxChars')."
            },
            maxChars: {
                type: "number",
                description:
                    `Optional maximum number of characters of 'pdfContent' to return inline (defaults to ${DEFAULT_TEMPLATE_MAX_CHARS}). The complete, unescaped template is always saved to 'templateFilePath' on disk.`
            },
            includeRawXml: {
                type: "boolean",
                description:
                    "Optional flag (default false). If true, also includes the raw '<advancedpdftemplate>' SDF XML definition ('rawXml') in the response."
            }
        },
        required: ["scriptId"]
    },
    execute: async (args: ReadAdvancedPdfTemplateArgs, server: Server) => {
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

            const parsed = await readAdvancedPdfTemplateFromSdf(
                projectRoot,
                rawScriptId,
                projectConfig
            );

            const fullPdfContent = parsed.pdfContent ?? "";
            const paginated = await formatPaginatedTemplateContent({
                fileName: `${parsed.scriptId}.template.xml`,
                fullText: fullPdfContent,
                startLine: args?.startLine,
                endLine: args?.endLine,
                maxChars: args?.maxChars,
                upsertToolName: "netsuite_upsert_advanced_pdf_template"
            });

            const payload: Record<string, any> = {
                scriptId: parsed.scriptId,
                standard: parsed.standard,
                title: parsed.title,
                ...(parsed.description !== undefined ? { description: parsed.description } : {}),
                ...(parsed.trantype !== undefined ? { trantype: parsed.trantype } : {}),
                ...(parsed.printtype !== undefined ? { printtype: parsed.printtype } : {}),
                ...(parsed.recordtype !== undefined ? { recordtype: parsed.recordtype } : {}),
                ...(parsed.customtransaction !== undefined
                    ? { customtransaction: parsed.customtransaction }
                    : {}),
                ...(parsed.savedsearch !== undefined ? { savedsearch: parsed.savedsearch } : {}),
                preferred: parsed.preferred,
                displaysourcecode: parsed.displaysourcecode,
                isinactive: parsed.isinactive,
                ...(parsed.version !== undefined ? { version: parsed.version } : {}),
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
                pdfContent: paginated.content,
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
                        text: `Error reading Advanced PDF Template: ${error.message}`
                    }
                ],
                isError: true
            };
        }
    }
};
