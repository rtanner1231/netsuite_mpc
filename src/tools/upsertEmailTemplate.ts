import { ToolDefinition } from "../types/index.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { getProjectRoot } from "../utils/mcp.js";
import { getProjectConfig } from "../utils/project.js";
import { getSaveToProjectSchemaProperty } from "../utils/objects.js";
import {
    EMAIL_RECORD_TYPES,
    UpsertEmailTemplateInput,
    upsertEmailTemplateInSdf
} from "../utils/templates.js";

export const upsertEmailTemplateTool: ToolDefinition = {
    name: "netsuite_upsert_email_template",
    description:
        "Creates or updates an Email Template (custemailtmpl_*) and its inline HTML / FreeMarker file (<scriptId>.template.html) or File Cabinet <mediaitem> reference in NetSuite via an isolated temporary SDF project. If the template already exists in NetSuite, its current definition is downloaded first and merged with the provided parameters so omitted properties are preserved. For large inline HTML templates, pass 'patches' (an array of { oldText, newText, replaceAll? } search-and-replace edits) or 'htmlContentFilePath' (e.g., '/tmp/netsuite-mcp-previews/<scriptId>.template.html') instead of passing the entire 'htmlContent' inline. When creating a new template, 'name' and either 'htmlContent' (or 'htmlContentFilePath') or 'mediaItemPath' are required.",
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
                    "Maps to the scriptid attribute (max 99 chars). Case-insensitive; automatically prepends 'custemailtmpl_' if omitted."
            },
            name: {
                type: "string",
                description:
                    "Maps to <name> (max 60 chars). Required when creating a new template; optional when updating an existing template."
            },
            subject: {
                type: "string",
                description:
                    "Maps to <subject> (max 199 chars). Supports FreeMarker expressions (e.g., 'Order ${transaction.tranid}')."
            },
            htmlContent: {
                type: "string",
                description:
                    "Full HTML + FreeMarker body written to <scriptId>.template.html with <usesmedia>F</usesmedia>. For updating large existing templates, prefer 'patches' or 'htmlContentFilePath' to avoid hitting output token limits."
            },
            htmlContentFilePath: {
                type: "string",
                description:
                    "Optional local file path on disk containing the full HTML + FreeMarker body (for example, the 'templateFilePath' '/tmp/netsuite-mcp-previews/<scriptId>.template.html' returned by netsuite_read_email_template). Mutually exclusive with inline 'htmlContent' and 'mediaItemPath'."
            },
            patches: {
                type: "array",
                description:
                    "Optional array of search-and-replace edits applied sequentially against the existing inline HTML template downloaded from NetSuite (or against 'htmlContentFilePath' / 'htmlContent' if provided). Ideal for updating large email templates without emitting the full HTML string. Line endings (CRLF/LF) are normalized automatically during matching.",
                items: {
                    type: "object",
                    properties: {
                        oldText: {
                            type: "string",
                            description:
                                "Exact text in the existing HTML template to find and replace."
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
            mediaItemPath: {
                type: "string",
                description:
                    "Optional File Cabinet path (.html, .htm, .ftl, .txt). When set, emits <usesmedia>T</usesmedia> and <mediaitem>[/Templates/...]</mediaitem> instead of writing <scriptId>.template.html."
            },
            recordtype: {
                type: "string",
                enum: [...EMAIL_RECORD_TYPES],
                description:
                    "Maps to <recordtype>. Must be one of: CUSTOM, ENTITY, EVENT, PROJECT, TRANSACTION."
            },
            addunsubscribelink: {
                type: "boolean",
                description:
                    "Maps to <addunsubscribelink> ('T' / 'F'; SDF schema default is T on creation, though false is often cleaner for transactional emails)."
            },
            addcompanyaddress: {
                type: "boolean",
                description:
                    "Maps to <addcompanyaddress> ('T' / 'F', SDF default T on creation)."
            },
            isprivate: {
                type: "boolean",
                description:
                    "Maps to <isprivate> ('T' / 'F', defaults to false on creation)."
            },
            description: {
                type: "string",
                description: "Maps to <description> (max 1000 chars)."
            },
            isinactive: {
                type: "boolean",
                description:
                    "Maps to <isinactive> ('T' / 'F', defaults to false on creation)."
            },
            saveToProject: getSaveToProjectSchemaProperty()
        },
        required: ["scriptId"]
    },
    execute: async (args: UpsertEmailTemplateInput, server: Server) => {
        try {
            const projectRoot = await getProjectRoot(server);
            const projectConfig = await getProjectConfig(projectRoot);

            const output = await upsertEmailTemplateInSdf(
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
                        text: `Error upserting Email Template: ${error.message}`
                    }
                ]
            };
        }
    }
};
