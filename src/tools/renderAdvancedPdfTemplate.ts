import fs from "fs/promises";
import path from "path";
import { pathToFileURL } from "url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { ToolDefinition } from "../types/index.js";
import { callNetsuiteRestlet } from "../utils/api.js";
import { getProjectRoot } from "../utils/mcp.js";
import { getProjectConfig } from "../utils/project.js";
import {
    applyTemplatePatches,
    DEFAULT_TEMPLATE_MAX_CHARS,
    ensureManagedPreviewDir,
    FreemarkerDiagnostic,
    normalizeAdvancedPdfScriptId,
    readAdvancedPdfTemplateFromSdf,
    readTemplateContentFromFilePath,
    TemplatePatch,
    validateBfoPdfContent,
    validateFreemarkerSyntax,
    writeManagedTemplatePreviewFile
} from "../utils/templates.js";

type RenderAdvancedPdfTemplateArgs = {
    scriptId?: string;
    pdfContent?: string;
    pdfContentFilePath?: string;
    patches?: TemplatePatch[];
    recordType?: string;
    recordId?: string | number;
    searchId?: string;
    customData?: Record<string, any>;
    returnEvaluatedXml?: boolean;
};

export const renderAdvancedPdfTemplateTool: ToolDefinition = {
    name: "netsuite_render_advanced_pdf_template",
    description:
        "Renders an Advanced PDF/HTML Template (by deployed 'scriptId', inline 'pdfContent', local 'pdfContentFilePath', or targeted 'patches' applied in memory without requiring SDF deployment first) using NetSuite's N/render module via the MCP RESTlet. Automatically binds '${record}' (plus '${subsidiary}' and '${companyInformation}' when a record with a subsidiary is loaded), '${results}' (when 'searchId' is provided), and/or 'customData'. Returns the binary PDF as an embedded MCP resource ('application/pdf' base64 blob) and saves a temporary copy in an auto-cleaned preview directory ('previewFilePath').",
    meta: {
        isDestructive: false,
        requiresSdf: false
    },
    inputSchema: {
        type: "object",
        properties: {
            scriptId: {
                type: "string",
                description:
                    "The script ID of a deployed Advanced PDF Template (e.g., 'custtmpl_custom_invoice'). Case-insensitive; automatically prepends 'custtmpl_' if omitted. Required unless 'pdfContent' or 'pdfContentFilePath' is provided."
            },
            pdfContent: {
                type: "string",
                description:
                    "Optional raw BFO XML + FreeMarker string (<?xml version=\"1.0\"?><!DOCTYPE pdf ...><pdf>...</pdf>). When provided, renders this inline template content directly without requiring it to be deployed via SDF first. For large templates, prefer 'pdfContentFilePath' or 'patches' instead of inline 'pdfContent'."
            },
            pdfContentFilePath: {
                type: "string",
                description:
                    "Optional local file path on disk containing the BFO XML + FreeMarker source (e.g., '/tmp/netsuite-mcp-previews/<scriptId>.template.xml' returned by netsuite_read_advanced_pdf_template). Allows live-previewing edits to large templates without passing the full XML inline."
            },
            patches: {
                type: "array",
                description:
                    "Optional array of search-and-replace edits ({ oldText, newText, replaceAll? }) to apply in memory before rendering. Can be combined with 'pdfContentFilePath', 'scriptId' (uses the local preview cache or downloads the template), or 'pdfContent' to live-preview targeted changes without deploying to NetSuite first.",
                items: {
                    type: "object",
                    properties: {
                        oldText: {
                            type: "string",
                            description: "Exact text in the template to find and replace."
                        },
                        newText: {
                            type: "string",
                            description: "Replacement text to substitute for 'oldText'."
                        },
                        replaceAll: {
                            type: "boolean",
                            description:
                                "Whether to replace all occurrences of 'oldText' (default false)."
                        }
                    },
                    required: ["oldText", "newText"]
                }
            },
            recordType: {
                type: "string",
                description:
                    "Optional NetSuite record type to load and bind to the '${record}' FreeMarker variable (e.g., 'invoice', 'salesorder', 'vendorbill', 'itemfulfillment', or 'customrecord_foo'). Also automatically loads and binds the record's '${subsidiary}' (in OneWorld accounts) and '${companyInformation}'."
            },
            recordId: {
                anyOf: [{ type: "number" }, { type: "string" }],
                description:
                    "Optional internal ID of the record to bind when 'recordType' is specified. If 'recordType' is provided and 'recordId' is omitted, the tool automatically samples the most recently created record of that type."
            },
            searchId: {
                type: "string",
                description:
                    "Optional Saved Search ID (e.g., 'customsearch_my_search') to execute and bind to the '${results}' FreeMarker variable for saved-search PDF templates."
            },
            customData: {
                type: "object",
                description:
                    "Optional map of custom FreeMarker data source aliases to JSON objects (e.g., { \"customObj\": { \"title\": \"Hello\" } }) bound via renderer.addCustomDataSource."
            },
            returnEvaluatedXml: {
                type: "boolean",
                description:
                    "Optional flag (default false). If true, also returns the intermediate BFO XML string after FreeMarker evaluation ('evaluatedXml' and 'evaluatedXmlFilePath'). Note: If BFO PDF rendering fails, 'evaluatedXml' and 'evaluatedXmlFilePath' are included automatically to aid debugging."
            }
        }
    },
    execute: async (args: RenderAdvancedPdfTemplateArgs, server: Server) => {
        try {
            const hasScriptId = typeof args?.scriptId === "string" && args.scriptId.trim() !== "";
            const hasPdfContent =
                typeof args?.pdfContent === "string" && args.pdfContent.trim() !== "";
            const hasPdfContentFilePath =
                typeof args?.pdfContentFilePath === "string" &&
                args.pdfContentFilePath.trim() !== "";
            const hasPatches = Array.isArray(args?.patches) && args.patches.length > 0;

            if (hasPdfContent && hasPdfContentFilePath) {
                return {
                    content: [
                        {
                            type: "text",
                            text: "Error: Cannot provide both 'pdfContent' and 'pdfContentFilePath' at the same time."
                        }
                    ],
                    isError: true
                };
            }

            if (!hasScriptId && !hasPdfContent && !hasPdfContentFilePath) {
                return {
                    content: [
                        {
                            type: "text",
                            text: "Error: Either 'scriptId' (for a deployed template), 'pdfContentFilePath' (for a local template file), or 'pdfContent' (for inline BFO XML previewing) must be provided."
                        }
                    ],
                    isError: true
                };
            }

            const normalizedScriptId = hasScriptId
                ? normalizeAdvancedPdfScriptId(args.scriptId!)
                : undefined;

            let effectivePdfContent: string | undefined;

            if (hasPdfContent) {
                effectivePdfContent = args.pdfContent!;
            } else if (hasPdfContentFilePath) {
                effectivePdfContent = await readTemplateContentFromFilePath(
                    args.pdfContentFilePath!,
                    "pdfContentFilePath"
                );
            } else if (hasPatches && normalizedScriptId) {
                // Check if the template is already cached in the managed preview directory from a previous read call;
                // if not, download it via SDF so we can apply the patches in memory for previewing.
                const previewDir = await ensureManagedPreviewDir();
                const cachedTemplatePath = path.join(
                    previewDir,
                    `${normalizedScriptId}.template.xml`
                );
                try {
                    await fs.access(cachedTemplatePath);
                    effectivePdfContent = await fs.readFile(cachedTemplatePath, "utf-8");
                } catch {
                    const projectRoot = await getProjectRoot(server);
                    const projectConfig = await getProjectConfig(projectRoot);
                    const downloaded = await readAdvancedPdfTemplateFromSdf(
                        projectRoot,
                        normalizedScriptId,
                        projectConfig
                    );
                    effectivePdfContent = downloaded.pdfContent ?? "";
                    if (effectivePdfContent) {
                        await writeManagedTemplatePreviewFile(
                            `${normalizedScriptId}.template.xml`,
                            effectivePdfContent
                        );
                    }
                }
            }

            if (hasPatches) {
                if (effectivePdfContent === undefined || !effectivePdfContent.trim()) {
                    return {
                        content: [
                            {
                                type: "text",
                                text: "Error: Could not resolve base template content to apply 'patches' against."
                            }
                        ],
                        isError: true
                    };
                }
                effectivePdfContent = applyTemplatePatches(effectivePdfContent, args.patches!);
            }

            if (effectivePdfContent !== undefined) {
                validateBfoPdfContent(effectivePdfContent);
            }

            const response = await callNetsuiteRestlet({
                action: "RENDER_PDF_TEMPLATE",
                ...(normalizedScriptId ? { scriptId: normalizedScriptId } : {}),
                ...(effectivePdfContent !== undefined ? { pdfContent: effectivePdfContent } : {}),
                ...(args?.recordType ? { recordType: args.recordType.trim() } : {}),
                ...(args?.recordId !== undefined && args?.recordId !== null
                    ? { recordId: args.recordId }
                    : {}),
                ...(args?.searchId ? { searchId: args.searchId.trim() } : {}),
                ...(args?.customData ? { customData: args.customData } : {}),
                returnEvaluatedXml: Boolean(args?.returnEvaluatedXml)
            });

            const formatEvaluatedXmlFields = async (rawEvalXml: unknown) => {
                if (typeof rawEvalXml !== "string" || !rawEvalXml) return {};
                const evalFileName = normalizedScriptId
                    ? `${normalizedScriptId}.evaluated.xml`
                    : "inline_preview.evaluated.xml";
                const evaluatedXmlFilePath = await writeManagedTemplatePreviewFile(
                    evalFileName,
                    rawEvalXml
                );
                const isTruncated = rawEvalXml.length > DEFAULT_TEMPLATE_MAX_CHARS;
                return {
                    evaluatedXmlFilePath,
                    evaluatedXmlTotalChars: rawEvalXml.length,
                    evaluatedXmlTruncated: isTruncated,
                    evaluatedXml: isTruncated
                        ? rawEvalXml.slice(0, DEFAULT_TEMPLATE_MAX_CHARS)
                        : rawEvalXml,
                    ...(isTruncated
                        ? {
                              evaluatedXmlTruncationNote: `evaluatedXml was truncated to ${DEFAULT_TEMPLATE_MAX_CHARS} chars (out of ${rawEvalXml.length}). Inspect '${evaluatedXmlFilePath}' on disk to read or grep the full evaluated BFO XML.`
                          }
                        : {})
                };
            };

            if (!response || !response.success) {
                const evalFields = await formatEvaluatedXmlFields(response?.evaluatedXml);

                // If rendering failed during FreeMarker evaluation (for example, NetSuite's N/render threw
                // a generic UNEXPECTED_ERROR on a deployed template that was stored as invalid),
                // inspect the template's FreeMarker block balance so we can report the exact line & column!
                let freemarkerDiagnostics: FreemarkerDiagnostic[] = [];
                if (response?.failureStage === "freemarker_evaluation" || !response?.evaluatedXml) {
                    let sourceToAnalyze = effectivePdfContent;
                    if (!sourceToAnalyze && normalizedScriptId) {
                        try {
                            const previewDir = await ensureManagedPreviewDir();
                            const cachedTemplatePath = path.join(
                                previewDir,
                                `${normalizedScriptId}.template.xml`
                            );
                            try {
                                await fs.access(cachedTemplatePath);
                                sourceToAnalyze = await fs.readFile(cachedTemplatePath, "utf-8");
                            } catch {
                                const projectRoot = await getProjectRoot(server);
                                const projectConfig = await getProjectConfig(projectRoot);
                                const downloaded = await readAdvancedPdfTemplateFromSdf(
                                    projectRoot,
                                    normalizedScriptId,
                                    projectConfig
                                );
                                sourceToAnalyze = downloaded.pdfContent ?? "";
                                if (sourceToAnalyze) {
                                    await writeManagedTemplatePreviewFile(
                                        `${normalizedScriptId}.template.xml`,
                                        sourceToAnalyze
                                    );
                                }
                            }
                        } catch {
                            // Ignore SDF fallback failure during error enrichment
                        }
                    }

                    if (sourceToAnalyze) {
                        freemarkerDiagnostics = validateFreemarkerSyntax(sourceToAnalyze);
                    }
                }

                const baseErrorMessage =
                    response?.errorMessage || "NetSuite RESTlet RENDER_PDF_TEMPLATE failed.";
                const enrichedErrorMessage =
                    freemarkerDiagnostics.length > 0
                        ? `${baseErrorMessage} — Detected FreeMarker syntax issue: ${freemarkerDiagnostics[0].message}`
                        : baseErrorMessage;

                const errorPayload: Record<string, any> = {
                    success: false,
                    ...(response?.failureStage ? { failureStage: response.failureStage } : {}),
                    errorMessage: enrichedErrorMessage,
                    ...(freemarkerDiagnostics.length > 0
                        ? { freemarkerDiagnostics }
                        : {}),
                    ...(response?.errorDetails ? { errorDetails: response.errorDetails } : {}),
                    ...(Array.isArray(response?.warnings) && response.warnings.length > 0
                        ? { warnings: response.warnings }
                        : {}),
                    ...evalFields
                };
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify(errorPayload, null, 2)
                        }
                    ],
                    isError: true
                };
            }

            const pdfBase64 = String(response.pdfBase64 || "");
            const pdfBuffer = Buffer.from(pdfBase64, "base64");

            const baseFileName = normalizedScriptId
                ? `${normalizedScriptId}.pdf`
                : "inline_preview.pdf";
            const previewFilePath = await writeManagedTemplatePreviewFile(
                baseFileName,
                pdfBuffer
            );
            const fileUri = pathToFileURL(previewFilePath).href;

            const evalFields =
                response.evaluatedXml !== undefined
                    ? await formatEvaluatedXmlFields(response.evaluatedXml)
                    : {};

            const metadataSummary: Record<string, any> = {
                success: true,
                scriptId: normalizedScriptId ?? null,
                usedInlinePdfContent: Boolean(response.usedInlinePdfContent),
                ...(hasPatches ? { patchesAppliedCount: args.patches!.length } : {}),
                recordType: response.recordType ?? null,
                resolvedRecordId: response.resolvedRecordId ?? null,
                isAutoSampled: Boolean(response.isAutoSampled),
                ...(response.boundSubsidiaryId !== undefined
                    ? { boundSubsidiaryId: response.boundSubsidiaryId }
                    : {}),
                ...(response.boundCompanyInformation !== undefined
                    ? { boundCompanyInformation: Boolean(response.boundCompanyInformation) }
                    : {}),
                searchId: response.searchId ?? null,
                pdfByteSize: pdfBuffer.byteLength,
                previewFilePath,
                timeElapsedMS: response.timeElapsedMS,
                governanceUsed: response.governanceUsed,
                ...(Array.isArray(response.warnings) && response.warnings.length > 0
                    ? { warnings: response.warnings }
                    : {}),
                ...evalFields
            };

            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify(metadataSummary, null, 2)
                    },
                    {
                        type: "resource",
                        resource: {
                            uri: fileUri,
                            mimeType: "application/pdf",
                            blob: pdfBase64
                        }
                    }
                ]
            };
        } catch (error: any) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error rendering Advanced PDF Template: ${error.message}`
                    }
                ],
                isError: true
            };
        }
    }
};
