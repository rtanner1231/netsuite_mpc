import { ToolDefinition } from "../types/index.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { getProjectRoot } from "../utils/mcp.js";
import { getProjectConfig } from "../utils/project.js";
import { getSaveToProjectSchemaProperty } from "../utils/objects.js";
import {
    UpsertAdvancedPdfTemplateInput,
    upsertAdvancedPdfTemplateInSdf
} from "../utils/templates.js";

export const upsertAdvancedPdfTemplateTool: ToolDefinition = {
    name: "netsuite_upsert_advanced_pdf_template",
    description:
        "Creates or updates an Advanced PDF/HTML Template (custtmpl_*) and its companion BFO XML / FreeMarker file (<scriptId>.template.xml) in NetSuite via an isolated temporary SDF project. If the template already exists in NetSuite, its current definition is downloaded first and merged with the provided parameters so omitted properties are preserved. For large templates (which can exceed LLM output token limits), pass 'patches' (an array of { oldText, newText, replaceAll? } search-and-replace edits) or 'pdfContentFilePath' (e.g., '/tmp/netsuite-mcp-previews/<scriptId>.template.xml') instead of passing the entire 'pdfContent' inline. When creating a new template, 'title' and either 'pdfContent' or 'pdfContentFilePath' are required.",
    meta: {
        isDestructive: true,
        requiresSdf: true
    },
    inputSchema: {
        type: "object",
        properties: {
            scriptId: {
                type: "string",
                description:
                    "Maps to the scriptid attribute (max 98 chars). Case-insensitive; automatically prepends 'custtmpl_' if omitted."
            },
            title: {
                type: "string",
                description:
                    "Maps to <title> (max 297 chars). Required when creating a new template; optional when updating an existing template."
            },
            pdfContent: {
                type: "string",
                description:
                    "Full BFO XML + FreeMarker source written to <scriptId>.template.xml (<?xml version=\"1.0\"?><!DOCTYPE pdf ...><pdf>...</pdf>). For updating large existing templates, prefer 'patches' or 'pdfContentFilePath' to avoid hitting output token limits."
            },
            pdfContentFilePath: {
                type: "string",
                description:
                    "Optional local file path on disk containing the full BFO XML + FreeMarker source (for example, the 'templateFilePath' '/tmp/netsuite-mcp-previews/<scriptId>.template.xml' returned by netsuite_read_advanced_pdf_template). Mutually exclusive with inline 'pdfContent'."
            },
            patches: {
                type: "array",
                description:
                    "Optional array of search-and-replace edits applied sequentially against the existing template downloaded from NetSuite (or against 'pdfContentFilePath' / 'pdfContent' if provided). Ideal for updating large templates without emitting the full XML string. Line endings (CRLF/LF) are normalized automatically during matching.",
                items: {
                    type: "object",
                    properties: {
                        oldText: {
                            type: "string",
                            description:
                                "Exact text in the existing template to find and replace."
                        },
                        newText: {
                            type: "string",
                            description:
                                "Replacement text to substitute for 'oldText'."
                        },
                        replaceAll: {
                            type: "boolean",
                            description:
                                "Whether to replace all occurrences of 'oldText' (default false). When false, the tool fails with an error if 'oldText' matches 0 or more than 1 location."
                        }
                    },
                    required: ["oldText", "newText"]
                }
            },
            standard: {
                type: "string",
                description:
                    "Maps to the standard attribute (e.g., 'STDTMPLCUSTINVC', 'STDTMPLEMPTY'). Defaults to 'STDTMPLEMPTY' for standalone/saved search templates when creating a new template."
            },
            trantype: {
                type: "string",
                description:
                    "Maps to <trantype> (e.g., 'CUSTINVC', 'SALESORD', 'VENDBILL', 'ITEMSHIP')."
            },
            printtype: {
                type: "string",
                description:
                    "Maps to <printtype> (e.g., 'TRANSACTION', 'PACKINGSLIP', 'PICKINGTICKET', 'ITEMLABEL', 'CUSTOMRECORD', 'CUSTOMTRANSACTION', 'SEARCH'). Note: 'STATEMENT' is rejected up front because NetSuite SDF does not support Customer Statement templates."
            },
            recordtype: {
                type: "string",
                description:
                    "Maps to <recordtype> for custom records (or <customtransaction> if a 'customtransaction_*' script ID is passed). Accepts raw script IDs (e.g., 'customrecord_foo' or 'customtransaction_bar') and wraps them in '[scriptid=...]' automatically."
            },
            savedsearch: {
                type: "string",
                description:
                    "Maps to <savedsearch>. Accepts a raw search ID (e.g., 'customsearch_foo') and wraps it in '[scriptid=...]' automatically."
            },
            preferred: {
                type: "boolean",
                description:
                    "Maps to <preferred> ('T' / 'F', defaults to false on creation)."
            },
            displaysourcecode: {
                type: "boolean",
                description:
                    "Maps to <displaysourcecode> ('T' / 'F', defaults to true on creation to prevent users from accidentally breaking FreeMarker loops in the NetSuite WYSIWYG editor)."
            },
            description: {
                type: "string",
                description: "Maps to <description> (max 4000 chars)."
            },
            isinactive: {
                type: "boolean",
                description: "Maps to <isinactive> ('T' / 'F', defaults to false on creation)."
            },
            saveToProject: getSaveToProjectSchemaProperty()
        },
        required: ["scriptId"]
    },
    execute: async (args: UpsertAdvancedPdfTemplateInput, server: Server) => {
        try {
            const projectRoot = await getProjectRoot(server);
            const projectConfig = await getProjectConfig(projectRoot);

            const output = await upsertAdvancedPdfTemplateInSdf(
                projectRoot,
                args,
                projectConfig
            );

            return {
                content: [
                    {
                        type: "text",
                        text: output
                    }
                ]
            };
        } catch (error: any) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error upserting Advanced PDF Template: ${error.message}`
                    }
                ]
            };
        }
    }
};
