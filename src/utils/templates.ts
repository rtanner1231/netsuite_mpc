import fsSync from "fs";
import fs from "fs/promises";
import os from "os";
import path from "path";
import util from "util";
import { exec } from "child_process";
import { create } from "xmlbuilder2";
import { TempSdfProject, withTempSdfProject } from "./tempSdfProject.js";
import {
    ManifestDependencies,
    formatCliErrorOutput,
    formatCliOutput,
    runSdfDeployInDir
} from "./deploy.js";
import { getProjectConfig, ProjectConfig, resolveEffectiveSaveToProject } from "./project.js";
import {
    DeploySdfObjectOptions,
    isSdfObjectNotFoundOutput,
    syncSdfObjectToMainProject
} from "./objects.js";

const execAsync = util.promisify(exec);
const EXEC_MAX_BUFFER = 10 * 1024 * 1024; // 10 MB

export type SdfTemplateType = "advancedpdftemplate" | "emailtemplate";

export const EMAIL_RECORD_TYPES = [
    "CUSTOM",
    "ENTITY",
    "EVENT",
    "PROJECT",
    "TRANSACTION"
] as const;

export type EmailRecordType = (typeof EMAIL_RECORD_TYPES)[number];

export interface TemplatePatch {
    oldText: string;
    newText: string;
    replaceAll?: boolean;
}

export interface ParsedAdvancedPdfTemplate {
    scriptId: string;
    standard: string;
    title: string;
    description?: string;
    trantype?: string;
    printtype?: string;
    recordtype?: string;
    customtransaction?: string;
    savedsearch?: string;
    preferred: boolean;
    displaysourcecode: boolean;
    isinactive: boolean;
    version?: string;
    pdfContent?: string;
    rawXml?: string;
    rawObject?: Record<string, any>;
}

export interface UpsertAdvancedPdfTemplateInput {
    scriptId: string;
    title?: string;
    pdfContent?: string;
    pdfContentFilePath?: string;
    patches?: TemplatePatch[];
    standard?: string;
    trantype?: string;
    printtype?: string;
    recordtype?: string;
    savedsearch?: string;
    preferred?: boolean;
    displaysourcecode?: boolean;
    description?: string;
    isinactive?: boolean;
    saveToProject?: boolean;
}

export interface ParsedEmailTemplate {
    scriptId: string;
    name: string;
    subject?: string;
    description?: string;
    recordtype?: string;
    usesmedia: boolean;
    mediaitem?: string;
    addunsubscribelink: boolean;
    addcompanyaddress: boolean;
    isprivate: boolean;
    isinactive: boolean;
    version?: string;
    htmlContent?: string;
    rawXml?: string;
    rawObject?: Record<string, any>;
}

export interface UpsertEmailTemplateInput {
    scriptId: string;
    name?: string;
    subject?: string;
    htmlContent?: string;
    htmlContentFilePath?: string;
    patches?: TemplatePatch[];
    mediaItemPath?: string;
    recordtype?: EmailRecordType | string;
    addunsubscribelink?: boolean;
    addcompanyaddress?: boolean;
    isprivate?: boolean;
    description?: string;
    isinactive?: boolean;
    saveToProject?: boolean;
}

const fileExists = async (targetPath: string): Promise<boolean> => {
    try {
        await fs.access(targetPath);
        return true;
    } catch {
        return false;
    }
};

/**
 * Normalizes and validates an Advanced PDF Template script ID.
 * Auto-prepends `custtmpl_` if omitted, strips `.template.xml` or `.xml` suffixes,
 * and enforces the SDF max length of 98 characters.
 */
export const normalizeAdvancedPdfScriptId = (rawScriptId: string): string => {
    let id = (rawScriptId || "").trim();
    if (!id) {
        throw new Error("'scriptId' is required.");
    }

    if (id.toLowerCase().endsWith(".template.xml")) {
        id = id.slice(0, -".template.xml".length);
    } else if (id.toLowerCase().endsWith(".xml")) {
        id = id.slice(0, -".xml".length);
    }

    id = id.trim().toLowerCase();
    if (!id) {
        throw new Error("'scriptId' cannot be empty.");
    }

    if (!id.startsWith("custtmpl_")) {
        id = `custtmpl_${id.replace(/^_+/, "")}`;
    }

    if (!/^custtmpl_[a-z0-9_]+$/.test(id)) {
        throw new Error(
            `Invalid Advanced PDF Template scriptId '${id}'. Only lowercase letters, digits, and underscores are allowed after 'custtmpl_'.`
        );
    }

    if (id.length > 98) {
        throw new Error(
            `Advanced PDF Template scriptId '${id}' is ${id.length} characters long, exceeding the NetSuite SDF limit of 98 characters.`
        );
    }

    return id;
};

/**
 * Normalizes and validates an Email Template script ID.
 * Auto-prepends `custemailtmpl_` if omitted, strips `.template.html` or `.xml` suffixes,
 * and enforces the SDF max length of 99 characters.
 */
export const normalizeEmailTemplateScriptId = (rawScriptId: string): string => {
    let id = (rawScriptId || "").trim();
    if (!id) {
        throw new Error("'scriptId' is required.");
    }

    if (id.toLowerCase().endsWith(".template.html")) {
        id = id.slice(0, -".template.html".length);
    } else if (id.toLowerCase().endsWith(".xml")) {
        id = id.slice(0, -".xml".length);
    }

    id = id.trim().toLowerCase();
    if (!id) {
        throw new Error("'scriptId' cannot be empty.");
    }

    if (!id.startsWith("custemailtmpl_")) {
        id = `custemailtmpl_${id.replace(/^_+/, "")}`;
    }

    if (!/^custemailtmpl_[a-z0-9_]+$/.test(id)) {
        throw new Error(
            `Invalid Email Template scriptId '${id}'. Only lowercase letters, digits, and underscores are allowed after 'custemailtmpl_'.`
        );
    }

    if (id.length > 99) {
        throw new Error(
            `Email Template scriptId '${id}' is ${id.length} characters long, exceeding the NetSuite SDF limit of 99 characters.`
        );
    }

    return id;
};

/**
 * Wraps a raw script ID reference (e.g. `customrecord_foo` or `customsearch_foo`) into `[scriptid=...]`,
 * and returns both the formatted SDF attribute value and the raw script ID for `manifest.xml` dependencies.
 */
export const normalizeScriptIdReference = (
    rawRef: string
): { formatted: string; rawId: string } => {
    const trimmed = rawRef.trim();
    const match = trimmed.match(/^\[scriptid=([^\]]+)\]$/i);
    const rawId = (match ? match[1] : trimmed).trim();

    if (!rawId) {
        throw new Error(`Invalid empty scriptId reference: '${rawRef}'.`);
    }

    return {
        formatted: `[scriptid=${rawId}]`,
        rawId
    };
};

/**
 * Normalizes a File Cabinet media item path (e.g., `/Templates/foo.html`, `Templates/foo.html`, or `[/Templates/foo.html]`)
 * into `[/Templates/foo.html]` and validates the extension (`.html`, `.ftl`, `.txt`).
 */
export const normalizeMediaItemPath = (
    rawPath: string
): { formatted: string; fileCabinetPath: string } => {
    let cleaned = rawPath.trim();
    if (!cleaned) {
        throw new Error("'mediaItemPath' cannot be empty.");
    }

    if (cleaned.startsWith("[") && cleaned.endsWith("]")) {
        cleaned = cleaned.slice(1, -1).trim();
    }

    cleaned = cleaned.replace(/\\/g, "/");
    if (!cleaned.startsWith("/")) {
        cleaned = `/${cleaned}`;
    }

    const lower = cleaned.toLowerCase();
    if (!lower.endsWith(".html") && !lower.endsWith(".htm") && !lower.endsWith(".ftl") && !lower.endsWith(".txt")) {
        throw new Error(
            `Invalid mediaItemPath '${rawPath}'. Email template media items must be a File Cabinet path ending in .html, .htm, .ftl, or .txt.`
        );
    }

    return {
        formatted: `[${cleaned}]`,
        fileCabinetPath: cleaned
    };
};

/**
 * Validates BFO XML + FreeMarker content for Advanced PDF Templates.
 */
export const validateBfoPdfContent = (pdfContent: string): void => {
    const trimmed = (pdfContent || "").trim();
    if (!trimmed) {
        throw new Error("'pdfContent' cannot be empty.");
    }

    if (!/<pdf[\s>]/i.test(trimmed) || !/<\/pdf\s*>/i.test(trimmed)) {
        throw new Error(
            "Invalid 'pdfContent': Advanced PDF template content must be valid BFO XML containing a root <pdf>...</pdf> element (e.g., <?xml version=\"1.0\"?><!DOCTYPE pdf PUBLIC \"-//big.faceless.org//report\" \"report-1.1.dtd\"><pdf>...</pdf>)."
        );
    }

    assertValidFreemarkerSyntax(pdfContent, "pdfContent");
};

export interface FreemarkerDiagnostic {
    line: number;
    column: number;
    tag: string;
    message: string;
    openedAt?: {
        tag: string;
        line: number;
        column: number;
    };
    snippet?: string;
}

const FREEMARKER_ALWAYS_BLOCK_TAGS = new Set([
    "if",
    "list",
    "macro",
    "function",
    "attempt",
    "switch",
    "compress",
    "escape",
    "noescape",
    "items",
    "sep",
    "autoesc",
    "noautoesc",
    "outputformat",
    "transform"
]);

const FREEMARKER_ASSIGN_TAGS = new Set(["assign", "local", "global"]);

const FREEMARKER_MID_BLOCK_PARENTS: Record<string, string[]> = {
    else: ["if", "list"],
    elseif: ["if"],
    recover: ["attempt"],
    case: ["switch"],
    default: ["switch"],
    fallback: ["switch"]
};

/**
 * Scans a FreeMarker template string for block/directive balance and syntax errors
 * (e.g., mismatched `<#if>` / `</#macro>` / `</#list>`, unclosed `<#if>`, `<#else>` outside `<#if>`,
 * or unclosed `<#--` comments).
 *
 * Respects FreeMarker comments (`<#-- ... -->`), `<#noparse>...</#noparse>`, and quoted strings/parentheses
 * inside directive headers so `>` inside `<#if a > b>` or `<#if x == "</#if>">` is handled accurately.
 */
export const validateFreemarkerSyntax = (content: string): FreemarkerDiagnostic[] => {
    const diagnostics: FreemarkerDiagnostic[] = [];
    if (!content || typeof content !== "string") {
        return diagnostics;
    }

    // Build line-start offset index for fast 1-based line/column lookups and snippet generation
    const lines = content.split(/\r?\n/);
    const lineStartOffsets: number[] = [];
    let offset = 0;
    for (let i = 0; i < content.length; i++) {
        if (i === 0) {
            lineStartOffsets.push(0);
        }
        if (content[i] === "\n") {
            lineStartOffsets.push(i + 1);
        }
    }
    if (lineStartOffsets.length === 0) {
        lineStartOffsets.push(0);
    }

    const getLineCol = (index: number): { line: number; column: number } => {
        let low = 0;
        let high = lineStartOffsets.length - 1;
        while (low <= high) {
            const mid = (low + high) >> 1;
            if (lineStartOffsets[mid] <= index) {
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }
        const lineIdx = Math.max(0, high);
        return {
            line: lineIdx + 1,
            column: index - lineStartOffsets[lineIdx] + 1
        };
    };

    const getSnippet = (line: number, column: number): string => {
        const rawLine = lines[line - 1] ?? "";
        if (rawLine.length <= 180) {
            return rawLine.trim();
        }
        const start = Math.max(0, column - 80);
        const end = Math.min(rawLine.length, column + 80);
        return (start > 0 ? "..." : "") + rawLine.slice(start, end) + (end < rawLine.length ? "..." : "");
    };

    interface StackEntry {
        tag: string;
        line: number;
        column: number;
        hasSeenElse?: boolean;
    }

    const stack: StackEntry[] = [];
    const len = content.length;
    let i = 0;

    while (i < len) {
        // 1. Check for FreeMarker comment: <#-- ... -->
        if (
            content[i] === "<" &&
            content[i + 1] === "#" &&
            content[i + 2] === "-" &&
            content[i + 3] === "-"
        ) {
            const { line, column } = getLineCol(i);
            const closeIdx = content.indexOf("-->", i + 4);
            if (closeIdx === -1) {
                diagnostics.push({
                    line,
                    column,
                    tag: "<#--",
                    message: `Line ${line}, Column ${column}: Unclosed FreeMarker comment '<#--' (missing '-->').`,
                    snippet: getSnippet(line, column)
                });
                break;
            }
            i = closeIdx + 3;
            continue;
        }

        // 2. Check for FreeMarker directive: <#tag ...> or </#tag ...>
        if (
            content[i] === "<" &&
            (content[i + 1] === "#" || (content[i + 1] === "/" && content[i + 2] === "#"))
        ) {
            const isClosing = content[i + 1] === "/";
            const nameStart = isClosing ? i + 3 : i + 2;
            let nameEnd = nameStart;
            while (nameEnd < len && /[a-zA-Z0-9_]/.test(content[nameEnd])) {
                nameEnd++;
            }

            const tagName = content.slice(nameStart, nameEnd).toLowerCase();
            if (!tagName) {
                i++;
                continue;
            }

            const { line, column } = getLineCol(i);

            // Scan to the closing '>' of this directive while respecting quoted strings and parentheses
            let cursor = nameEnd;
            let inQuote: string | null = null;
            let parenDepth = 0;
            let tagCloseIdx = -1;

            while (cursor < len) {
                const ch = content[cursor];
                if (inQuote) {
                    if (ch === "\\" && cursor + 1 < len) {
                        cursor += 2;
                        continue;
                    }
                    if (ch === inQuote) {
                        inQuote = null;
                    }
                } else {
                    if (ch === '"' || ch === "'") {
                        inQuote = ch;
                    } else if (ch === "(") {
                        parenDepth++;
                    } else if (ch === ")") {
                        if (parenDepth > 0) parenDepth--;
                    } else if (ch === ">" && parenDepth === 0) {
                        // Also guard against '->' lambda arrow inside FreeMarker expressions
                        if (cursor > nameEnd && content[cursor - 1] === "-") {
                            cursor++;
                            continue;
                        }
                        // Guard against unparenthesized '>=' or '>' comparison operators in <#if> / <#elseif> conditions
                        // (e.g., <#if a > 10 && b == 1> or <#if a >= 10>)
                        if (!isClosing && (tagName === "if" || tagName === "elseif")) {
                            if (content[cursor + 1] === "=") {
                                cursor += 2;
                                continue;
                            }
                            // Peek ahead on the same line: if '>' is followed by whitespace and then an expression operand
                            // (or '&&' / '||' later before another '>'), it's a comparison operator rather than the directive end.
                            let peek = cursor + 1;
                            while (
                                peek < len &&
                                (content[peek] === " " || content[peek] === "\t")
                            ) {
                                peek++;
                            }
                            if (
                                peek > cursor + 1 &&
                                peek < len &&
                                content[peek] !== "<" &&
                                content[peek] !== "\n" &&
                                content[peek] !== "\r"
                            ) {
                                // Check if there is another '>' on this line before any '<'
                                let scanAhead = peek;
                                let foundLaterCloseOnLine = false;
                                let aheadQuote: string | null = null;
                                while (
                                    scanAhead < len &&
                                    content[scanAhead] !== "\n" &&
                                    content[scanAhead] !== "\r"
                                ) {
                                    const ac = content[scanAhead];
                                    if (aheadQuote) {
                                        if (ac === "\\" && scanAhead + 1 < len) {
                                            scanAhead += 2;
                                            continue;
                                        }
                                        if (ac === aheadQuote) aheadQuote = null;
                                    } else if (ac === '"' || ac === "'") {
                                        aheadQuote = ac;
                                    } else if (ac === "<") {
                                        break;
                                    } else if (ac === ">") {
                                        foundLaterCloseOnLine = true;
                                        break;
                                    }
                                    scanAhead++;
                                }
                                if (foundLaterCloseOnLine) {
                                    cursor++;
                                    continue;
                                }
                            }
                        }
                        tagCloseIdx = cursor;
                        break;
                    }
                }
                cursor++;
            }

            if (tagCloseIdx === -1) {
                diagnostics.push({
                    line,
                    column,
                    tag: isClosing ? `</#${tagName}>` : `<#${tagName}>`,
                    message: `Line ${line}, Column ${column}: Unclosed FreeMarker directive '${isClosing ? `</#${tagName}` : `<#${tagName}`}' (missing closing '>').`,
                    snippet: getSnippet(line, column)
                });
                break;
            }

            const innerExpr = content.slice(nameEnd, tagCloseIdx).trim();
            const isSelfClosing = !isClosing && innerExpr.endsWith("/");

            // Handle <#noparse>...</#noparse>
            if (!isClosing && tagName === "noparse" && !isSelfClosing) {
                const closeNoparseMatch = /<\/#noparse\s*>/i.exec(content.slice(tagCloseIdx + 1));
                if (!closeNoparseMatch) {
                    diagnostics.push({
                        line,
                        column,
                        tag: "<#noparse>",
                        message: `Line ${line}, Column ${column}: Unclosed '<#noparse>' block (missing '</#noparse>').`,
                        snippet: getSnippet(line, column)
                    });
                    break;
                }
                i = tagCloseIdx + 1 + closeNoparseMatch.index + closeNoparseMatch[0].length;
                continue;
            }

            if (isClosing) {
                const displayClose = `</#${tagName}>`;
                if (stack.length === 0) {
                    diagnostics.push({
                        line,
                        column,
                        tag: displayClose,
                        message: `Line ${line}, Column ${column}: Encountered '${displayClose}', but there is no matching open '<#${tagName}>' block.`,
                        snippet: getSnippet(line, column)
                    });
                } else {
                    const top = stack[stack.length - 1];
                    if (top.tag === tagName) {
                        stack.pop();
                    } else {
                        diagnostics.push({
                            line,
                            column,
                            tag: displayClose,
                            openedAt: {
                                tag: `<#${top.tag}>`,
                                line: top.line,
                                column: top.column
                            },
                            message: `Line ${line}, Column ${column}: Encountered '${displayClose}', but at this place only '<#${top.tag}>' (opened at Line ${top.line}, Column ${top.column}) can be closed with '</#${top.tag}>'.`,
                            snippet: getSnippet(line, column)
                        });
                        // If the closed tag exists deeper in the stack, pop down to it so subsequent analysis stays aligned
                        const deeperIdx = stack.map((s) => s.tag).lastIndexOf(tagName);
                        if (deeperIdx !== -1) {
                            stack.length = deeperIdx;
                        }
                    }
                }
            } else if (!isSelfClosing) {
                // Check mid-block directives (<#else>, <#elseif>, <#recover>, <#case>, <#default>)
                if (FREEMARKER_MID_BLOCK_PARENTS[tagName]) {
                    const allowedParents = FREEMARKER_MID_BLOCK_PARENTS[tagName];
                    const top = stack.length > 0 ? stack[stack.length - 1] : null;
                    if (!top || !allowedParents.includes(top.tag)) {
                        const expectedStr = allowedParents.map((p) => `<#${p}>`).join(" or ");
                        const currentContext = top
                            ? `inside '<#${top.tag}>' (opened at Line ${top.line}, Column ${top.column})`
                            : "at the root level";
                        diagnostics.push({
                            line,
                            column,
                            tag: `<#${tagName}>`,
                            ...(top
                                ? {
                                      openedAt: {
                                          tag: `<#${top.tag}>`,
                                          line: top.line,
                                          column: top.column
                                      }
                                  }
                                : {}),
                            message: `Line ${line}, Column ${column}: Unexpected '<#${tagName}>' ${currentContext}; '<#${tagName}>' must be directly inside ${expectedStr}.`,
                            snippet: getSnippet(line, column)
                        });
                    } else if (top.tag === "if") {
                        if (tagName === "elseif" && top.hasSeenElse) {
                            diagnostics.push({
                                line,
                                column,
                                tag: "<#elseif>",
                                openedAt: {
                                    tag: "<#if>",
                                    line: top.line,
                                    column: top.column
                                },
                                message: `Line ${line}, Column ${column}: '<#elseif>' cannot appear after '<#else>' inside '<#if>' (opened at Line ${top.line}, Column ${top.column}).`,
                                snippet: getSnippet(line, column)
                            });
                        } else if (tagName === "else") {
                            if (top.hasSeenElse) {
                                diagnostics.push({
                                    line,
                                    column,
                                    tag: "<#else>",
                                    openedAt: {
                                        tag: "<#if>",
                                        line: top.line,
                                        column: top.column
                                    },
                                    message: `Line ${line}, Column ${column}: Duplicate '<#else>' inside '<#if>' (opened at Line ${top.line}, Column ${top.column}).`,
                                    snippet: getSnippet(line, column)
                                });
                            }
                            top.hasSeenElse = true;
                        }
                    }
                } else if (FREEMARKER_ALWAYS_BLOCK_TAGS.has(tagName)) {
                    stack.push({ tag: tagName, line, column });
                } else if (FREEMARKER_ASSIGN_TAGS.has(tagName)) {
                    // <#assign x = 1> has an '=' outside quotes, whereas block <#assign x>...</#assign> (or <#assign x in ns>...</#assign>) does not
                    let hasEqualsOutsideQuotes = false;
                    let q: string | null = null;
                    for (let k = 0; k < innerExpr.length; k++) {
                        const c = innerExpr[k];
                        if (q) {
                            if (c === "\\" && k + 1 < innerExpr.length) {
                                k++;
                                continue;
                            }
                            if (c === q) q = null;
                        } else if (c === '"' || c === "'") {
                            q = c;
                        } else if (c === "=") {
                            hasEqualsOutsideQuotes = true;
                            break;
                        }
                    }
                    if (!hasEqualsOutsideQuotes) {
                        stack.push({ tag: tagName, line, column });
                    }
                }
            }

            i = tagCloseIdx + 1;
            continue;
        }

        i++;
    }

    // Any remaining entries on the stack are unclosed FreeMarker blocks
    for (let s = stack.length - 1; s >= 0; s--) {
        const unclosed = stack[s];
        diagnostics.push({
            line: unclosed.line,
            column: unclosed.column,
            tag: `<#${unclosed.tag}>`,
            message: `Line ${unclosed.line}, Column ${unclosed.column}: Unclosed FreeMarker '<#${unclosed.tag}>' block (missing '</#${unclosed.tag}>' before end of template).`,
            snippet: getSnippet(unclosed.line, unclosed.column)
        });
    }

    return diagnostics;
};

/**
 * Throws a detailed error with exact line/column numbers and code snippets if FreeMarker tag-balance
 * or block syntax errors are detected in `content`.
 */
export const assertValidFreemarkerSyntax = (
    content: string,
    label = "template"
): void => {
    const diagnostics = validateFreemarkerSyntax(content);
    if (diagnostics.length === 0) return;

    const formattedList = diagnostics
        .slice(0, 5)
        .map(
            (d, idx) =>
                `  ${idx + 1}. ${d.message}${d.snippet ? `\n     Excerpt: ${d.snippet}` : ""}`
        )
        .join("\n");
    const moreSuffix =
        diagnostics.length > 5 ? `\n  ...and ${diagnostics.length - 5} more issue(s).` : "";

    throw new Error(
        `FreeMarker syntax error(s) detected in '${label}':\n${formattedList}${moreSuffix}`
    );
};

/**
 * Unescapes LLM-double-escaped line endings (`\\r\\n` or `\\n` -> `\n`) in XML/HTML/FreeMarker patch strings
 * when an agent passes a literal two-character `\n` sequence instead of a newline character in JSON tool arguments.
 */
const unescapeLiteralNewlinesAroundTags = (text: string, unescapeAll = false): string => {
    if (!text.includes("\\n") && !text.includes("\\r\\n")) {
        return text;
    }
    if (unescapeAll) {
        return text.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n");
    }
    // In BFO XML / HTML / FreeMarker templates, a literal `\n` (or `\r\n`) immediately after `>`
    // or immediately before `<` (e.g., `<!-- test -->\n</pdf>` or `</tr>\n<tr>`) is always an escaped newline.
    return text
        .replace(/>([ \t]*)(?:\\r\\n|\\n)+([ \t]*)/g, ">\n$2")
        .replace(/([ \t]*)(?:\\r\\n|\\n)+([ \t]*)</g, "$1\n$2<");
};

/**
 * Applies an array of search-and-replace patches (`oldText` -> `newText`) sequentially to a template string.
 * Automatically normalizes CRLF/LF line endings during matching so `\r\n` vs `\n` differences never cause false mismatches,
 * while preserving the original template's dominant line ending style.
 */
export const applyTemplatePatches = (
    baseContent: string,
    patches: TemplatePatch[]
): string => {
    if (!Array.isArray(patches) || patches.length === 0) {
        throw new Error("'patches' must be a non-empty array of { oldText, newText, replaceAll? } objects.");
    }

    const crlfCount = (baseContent.match(/\r\n/g) || []).length;
    const lfOnlyCount = (baseContent.replace(/\r\n/g, "").match(/\n/g) || []).length;
    const useCrlf = crlfCount > lfOnlyCount;

    let working = baseContent.replace(/\r\n/g, "\n");

    const countOccurrences = (haystack: string, needle: string): number => {
        let count = 0;
        let pos = 0;
        while (true) {
            const idx = haystack.indexOf(needle, pos);
            if (idx === -1) break;
            count++;
            pos = idx + needle.length;
        }
        return count;
    };

    for (let i = 0; i < patches.length; i++) {
        const patch = patches[i];
        if (!patch || typeof patch !== "object") {
            throw new Error(`Invalid patch at index ${i}: expected an object with 'oldText' and 'newText'.`);
        }
        if (typeof patch.oldText !== "string" || patch.oldText.length === 0) {
            throw new Error(`Invalid patch at index ${i}: 'oldText' must be a non-empty string.`);
        }
        if (typeof patch.newText !== "string") {
            throw new Error(`Invalid patch at index ${i}: 'newText' must be a string.`);
        }

        let normOld = patch.oldText.replace(/\r\n/g, "\n");
        let normNew = patch.newText.replace(/\r\n/g, "\n");
        const replaceAll = Boolean(patch.replaceAll);

        let matchCount = countOccurrences(working, normOld);
        let usedDoubleEscapeFallback = false;

        // If 0 matches and oldText contains literal `\n` sequences (LLM double-escaped JSON string),
        // test if unescaping `\r\n` / `\n` matches the template.
        if (matchCount === 0 && (normOld.includes("\\n") || normOld.includes("\\r\\n"))) {
            const unescapedOld = unescapeLiteralNewlinesAroundTags(normOld, true);
            const fallbackCount = countOccurrences(working, unescapedOld);
            if (fallbackCount > 0) {
                normOld = unescapedOld;
                matchCount = fallbackCount;
                usedDoubleEscapeFallback = true;
            }
        }

        // Normalize double-escaped `\n` around XML/HTML/FreeMarker tags in newText
        normNew = unescapeLiteralNewlinesAroundTags(normNew, usedDoubleEscapeFallback);

        if (matchCount === 0) {
            const preview =
                normOld.length > 140 ? `${normOld.slice(0, 140)}...` : normOld;
            throw new Error(
                `Patch #${i + 1} failed: 'oldText' was not found in the template content (0 matches). Preview of oldText: ${JSON.stringify(preview)}`
            );
        }

        if (matchCount > 1 && !replaceAll) {
            const preview =
                normOld.length > 140 ? `${normOld.slice(0, 140)}...` : normOld;
            throw new Error(
                `Patch #${i + 1} failed: 'oldText' matched ${matchCount} locations in the template, but 'replaceAll' is false. Include more surrounding lines in 'oldText' to make it unique, or set 'replaceAll: true'. Preview of oldText: ${JSON.stringify(preview)}`
            );
        }

        if (replaceAll) {
            working = working.split(normOld).join(normNew);
        } else {
            const idx = working.indexOf(normOld);
            working =
                working.slice(0, idx) + normNew + working.slice(idx + normOld.length);
        }
    }

    return useCrlf ? working.replace(/\n/g, "\r\n") : working;
};

/**
 * Reads template source content from a local file path on disk (e.g., `/tmp/netsuite-mcp-previews/<scriptId>.template.xml`).
 */
export const readTemplateContentFromFilePath = async (
    rawFilePath: string,
    paramName: string
): Promise<string> => {
    const cleaned = (rawFilePath || "").trim();
    if (!cleaned) {
        throw new Error(`'${paramName}' cannot be empty.`);
    }
    const resolvedPath = path.resolve(cleaned);
    if (!(await fileExists(resolvedPath))) {
        throw new Error(
            `File specified in '${paramName}' does not exist on disk: '${resolvedPath}'.`
        );
    }
    return await fs.readFile(resolvedPath, "utf-8");
};

const extractNodeText = (node: any): string | undefined => {
    if (node === undefined || node === null) return undefined;
    if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") {
        return String(node);
    }
    if (typeof node === "object") {
        if (node["#"] !== undefined && node["#"] !== null) {
            return String(node["#"]);
        }
        return "";
    }
    return undefined;
};

const parseSdfBoolean = (node: any, defaultValue: boolean): boolean => {
    const text = extractNodeText(node);
    if (text === undefined) return defaultValue;
    const upper = text.trim().toUpperCase();
    if (upper === "T" || upper === "TRUE") return true;
    if (upper === "F" || upper === "FALSE") return false;
    return defaultValue;
};

/**
 * Parses an `<advancedpdftemplate>` SDF XML string and optional `.template.xml` body content.
 */
export const parseAdvancedPdfTemplateXml = (
    xmlContent: string,
    pdfContent?: string,
    fallbackScriptId = ""
): ParsedAdvancedPdfTemplate => {
    const obj = create(xmlContent).toObject() as any;
    const root = obj?.advancedpdftemplate;

    if (!root || typeof root !== "object") {
        throw new Error("Could not parse <advancedpdftemplate> root element from XML.");
    }

    const scriptId = String(root["@scriptid"] || fallbackScriptId).trim();
    const standard = root["@standard"] !== undefined ? String(root["@standard"]).trim() : "STDTMPLEMPTY";
    const title = extractNodeText(root.title) ?? "";
    const description = extractNodeText(root.description);
    const trantype = extractNodeText(root.trantype);
    const printtype = extractNodeText(root.printtype);
    const recordtype = extractNodeText(root.recordtype);
    const customtransaction = extractNodeText(root.customtransaction);
    const savedsearch = extractNodeText(root.savedsearch);
    const version = extractNodeText(root.version);

    const preferred = parseSdfBoolean(root.preferred, false);
    const displaysourcecode = parseSdfBoolean(root.displaysourcecode, true);
    const isinactive = parseSdfBoolean(root.isinactive, false);

    return {
        scriptId,
        standard,
        title,
        ...(description !== undefined ? { description } : {}),
        ...(trantype !== undefined ? { trantype } : {}),
        ...(printtype !== undefined ? { printtype } : {}),
        ...(recordtype !== undefined ? { recordtype } : {}),
        ...(customtransaction !== undefined ? { customtransaction } : {}),
        ...(savedsearch !== undefined ? { savedsearch } : {}),
        preferred,
        displaysourcecode,
        isinactive,
        ...(version !== undefined ? { version } : {}),
        ...(pdfContent !== undefined ? { pdfContent } : {}),
        rawXml: xmlContent,
        rawObject: root
    };
};

/**
 * Parses an `<emailtemplate>` SDF XML string and optional `.template.html` body content.
 */
export const parseEmailTemplateXml = (
    xmlContent: string,
    htmlContent?: string,
    fallbackScriptId = ""
): ParsedEmailTemplate => {
    const obj = create(xmlContent).toObject() as any;
    const root = obj?.emailtemplate;

    if (!root || typeof root !== "object") {
        throw new Error("Could not parse <emailtemplate> root element from XML.");
    }

    const scriptId = String(root["@scriptid"] || fallbackScriptId).trim();
    const name = extractNodeText(root.name) ?? "";
    const subject = extractNodeText(root.subject);
    const description = extractNodeText(root.description);
    const recordtype = extractNodeText(root.recordtype);
    const mediaitem = extractNodeText(root.mediaitem);
    const version = extractNodeText(root.version);

    const usesmedia = parseSdfBoolean(root.usesmedia, Boolean(mediaitem));
    const addunsubscribelink = parseSdfBoolean(root.addunsubscribelink, true);
    const addcompanyaddress = parseSdfBoolean(root.addcompanyaddress, true);
    const isprivate = parseSdfBoolean(root.isprivate, false);
    const isinactive = parseSdfBoolean(root.isinactive, false);

    return {
        scriptId,
        name,
        ...(subject !== undefined ? { subject } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(recordtype !== undefined ? { recordtype } : {}),
        usesmedia,
        ...(mediaitem !== undefined ? { mediaitem } : {}),
        addunsubscribelink,
        addcompanyaddress,
        isprivate,
        isinactive,
        ...(version !== undefined ? { version } : {}),
        ...(htmlContent !== undefined ? { htmlContent } : {}),
        rawXml: xmlContent,
        rawObject: root
    };
};

/**
 * Lists Advanced PDF Templates (`custtmpl_*`) and/or Email Templates (`custemailtmpl_*`)
 * in the active NetSuite account via `suitecloud object:list`.
 */
export const listSdfTemplates = async (
    projectRoot: string,
    filterType: "all" | SdfTemplateType = "all",
    projectConfig?: ProjectConfig
): Promise<{
    advancedPdfTemplates: string[];
    emailTemplates: string[];
}> => {
    const resolvedConfig = projectConfig ?? (await getProjectConfig(projectRoot));

    return withTempSdfProject(
        {
            projectRoot,
            projectConfig: resolvedConfig,
            tempDirPrefix: "netsuite-mcp-tmpl-list-"
        },
        async (tempProject) => {
            const typesToQuery: SdfTemplateType[] =
                filterType === "all"
                    ? ["advancedpdftemplate", "emailtemplate"]
                    : [filterType];

            const advancedPdfTemplates: string[] = [];
            const emailTemplates: string[] = [];
            const seenPdf = new Set<string>();
            const seenEmail = new Set<string>();

            for (const type of typesToQuery) {
                let stdout = "";
                try {
                    const result = await execAsync(
                        `suitecloud object:list --type ${type}`,
                        { cwd: tempProject.tempDir, maxBuffer: EXEC_MAX_BUFFER }
                    );
                    stdout = result.stdout;
                } catch (err: any) {
                    throw new Error(
                        `Failed to list SDF objects of type '${type}'.\nSuiteCloud CLI output: ${formatCliErrorOutput(err)}`
                    );
                }

                for (const rawLine of stdout.split(/\r?\n/)) {
                    const line = rawLine.trim();
                    if (!line) continue;

                    if (type === "advancedpdftemplate") {
                        const match = line.match(/(?:^|:)(custtmpl_[a-zA-Z0-9_]+)$/i);
                        if (match && match[1]) {
                            const id = match[1].toLowerCase();
                            if (!seenPdf.has(id)) {
                                seenPdf.add(id);
                                advancedPdfTemplates.push(match[1]);
                            }
                        }
                    } else if (type === "emailtemplate") {
                        const match = line.match(/(?:^|:)(custemailtmpl_[a-zA-Z0-9_]+)$/i);
                        if (match && match[1]) {
                            const id = match[1].toLowerCase();
                            if (!seenEmail.has(id)) {
                                seenEmail.add(id);
                                emailTemplates.push(match[1]);
                            }
                        }
                    }
                }
            }

            return {
                advancedPdfTemplates,
                emailTemplates
            };
        }
    );
};

const sleepMs = (ms: number): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, ms));

export interface ImportedTemplateFiles {
    xmlPath: string;
    xmlContent: string;
    companionPath: string;
    companionContent?: string;
}

export interface TemplateImportAttemptResult {
    imported: ImportedTemplateFiles | null;
    notFound: boolean;
    cliOutput?: string;
}

/**
 * Attempts to import an existing template (`advancedpdftemplate` or `emailtemplate`)
 * and its companion `.template.xml` or `.template.html` file into `tempProject`,
 * automatically retrying once if the first SuiteCloud CLI invocation experiences a transient failure,
 * and returning detailed CLI stderr/stdout diagnostics.
 */
export const tryImportTemplateWithDetails = async (
    tempProject: TempSdfProject,
    scriptId: string,
    type: SdfTemplateType,
    maxAttempts = 2
): Promise<TemplateImportAttemptResult> => {
    const command = `suitecloud object:import --type ${type} --scriptid ${scriptId} --destinationfolder /Objects`;
    const xmlPath = tempProject.getLocalObjectPath(scriptId);
    let lastCliOutput = "";

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            const { stdout, stderr } = await execAsync(command, {
                cwd: tempProject.tempDir,
                maxBuffer: EXEC_MAX_BUFFER
            });
            lastCliOutput = formatCliOutput(stdout, stderr);
        } catch (err: any) {
            lastCliOutput = formatCliErrorOutput(err);
        }

        if (await fileExists(xmlPath)) {
            const xmlContent = await fs.readFile(xmlPath, "utf-8");
            const companionFileName =
                type === "advancedpdftemplate"
                    ? `${scriptId}.template.xml`
                    : `${scriptId}.template.html`;
            const companionPath = path.join(tempProject.objectsDir, companionFileName);

            let companionContent: string | undefined;
            if (await fileExists(companionPath)) {
                companionContent = await fs.readFile(companionPath, "utf-8");
            }

            return {
                imported: {
                    xmlPath,
                    xmlContent,
                    companionPath,
                    companionContent
                },
                notFound: false,
                ...(lastCliOutput ? { cliOutput: lastCliOutput } : {})
            };
        }

        // If the object wasn't written and we have another attempt, wait briefly and retry
        if (attempt < maxAttempts) {
            if (/Invalid SuiteCloud project context/i.test(lastCliOutput)) {
                break;
            }
            await sleepMs(900);
        }
    }

    return {
        imported: null,
        notFound: isSdfObjectNotFoundOutput(lastCliOutput),
        ...(lastCliOutput ? { cliOutput: lastCliOutput } : {})
    };
};

/**
 * Attempts to import an existing template (`advancedpdftemplate` or `emailtemplate`)
 * and its companion `.template.xml` or `.template.html` file into `tempProject`.
 * Returns `null` if the template does not exist in NetSuite.
 */
export const tryImportTemplateInTempProject = async (
    tempProject: TempSdfProject,
    scriptId: string,
    type: SdfTemplateType
): Promise<ImportedTemplateFiles | null> => {
    const result = await tryImportTemplateWithDetails(tempProject, scriptId, type, 2);
    return result.imported;
};

/**
 * Reads an Advanced PDF Template from NetSuite via an isolated temporary SDF project.
 */
export const readAdvancedPdfTemplateFromSdf = async (
    projectRoot: string,
    rawScriptId: string,
    projectConfig?: ProjectConfig
): Promise<ParsedAdvancedPdfTemplate> => {
    const scriptId = normalizeAdvancedPdfScriptId(rawScriptId);
    const resolvedConfig = projectConfig ?? (await getProjectConfig(projectRoot));

    return withTempSdfProject(
        {
            projectRoot,
            projectConfig: resolvedConfig,
            tempDirPrefix: "netsuite-mcp-pdf-read-"
        },
        async (tempProject) => {
            const { imported, notFound, cliOutput } = await tryImportTemplateWithDetails(
                tempProject,
                scriptId,
                "advancedpdftemplate",
                2
            );

            if (!imported) {
                const detailSuffix = cliOutput ? `\nSuiteCloud CLI output: ${cliOutput}` : "";
                if (notFound) {
                    throw new Error(
                        `Advanced PDF Template '${scriptId}' was not found in the active NetSuite environment.${detailSuffix}`
                    );
                }
                throw new Error(
                    `Failed to import Advanced PDF Template '${scriptId}' via SDF.${detailSuffix}`
                );
            }

            return parseAdvancedPdfTemplateXml(
                imported.xmlContent,
                imported.companionContent,
                scriptId
            );
        }
    );
};

/**
 * Reads an Email Template from NetSuite via an isolated temporary SDF project.
 */
export const readEmailTemplateFromSdf = async (
    projectRoot: string,
    rawScriptId: string,
    projectConfig?: ProjectConfig
): Promise<ParsedEmailTemplate> => {
    const scriptId = normalizeEmailTemplateScriptId(rawScriptId);
    const resolvedConfig = projectConfig ?? (await getProjectConfig(projectRoot));

    return withTempSdfProject(
        {
            projectRoot,
            projectConfig: resolvedConfig,
            tempDirPrefix: "netsuite-mcp-email-read-"
        },
        async (tempProject) => {
            const { imported, notFound, cliOutput } = await tryImportTemplateWithDetails(
                tempProject,
                scriptId,
                "emailtemplate",
                2
            );

            if (!imported) {
                const detailSuffix = cliOutput ? `\nSuiteCloud CLI output: ${cliOutput}` : "";
                if (notFound) {
                    throw new Error(
                        `Email Template '${scriptId}' was not found in the active NetSuite environment.${detailSuffix}`
                    );
                }
                throw new Error(
                    `Failed to import Email Template '${scriptId}' via SDF.${detailSuffix}`
                );
            }

            return parseEmailTemplateXml(
                imported.xmlContent,
                imported.companionContent,
                scriptId
            );
        }
    );
};

/**
 * Extracts raw script IDs from `[scriptid=...]` references for `manifest.xml` object dependencies.
 */
const extractScriptIdFromBracketRef = (value: unknown): string | null => {
    if (typeof value !== "string") return null;
    const match = value.trim().match(/^\[scriptid=([^\]]+)\]$/i);
    if (!match || !match[1]) return null;
    const rawId = match[1].trim().split(".")[0];
    return rawId || null;
};

/**
 * Extracts raw File Cabinet path from `[/Templates/...]` mediaitem reference.
 */
const extractFileCabinetPathFromBracketRef = (value: unknown): string | null => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
        const inner = trimmed.slice(1, -1).trim();
        return inner.startsWith("/") ? inner : `/${inner}`;
    }
    return null;
};

/**
 * Deploys a template object XML and its optional companion file (`.template.xml` or `.template.html`)
 * from `tempProject`, and optionally syncs both files into the local project's `Objects/` directory.
 */
export const deployTemplateFromTempProject = async (args: {
    tempProject: TempSdfProject;
    projectRoot: string;
    scriptId: string;
    xmlContent: string;
    companionFileName?: string;
    companionContent?: string;
    staleCompanionFileNameToDelete?: string;
    manifestDependencies?: ManifestDependencies;
    options?: DeploySdfObjectOptions;
}): Promise<string> => {
    const {
        tempProject,
        projectRoot,
        scriptId,
        xmlContent,
        companionFileName,
        companionContent,
        staleCompanionFileNameToDelete,
        manifestDependencies,
        options
    } = args;

    const projectConfig = options?.projectConfig ?? (await getProjectConfig(projectRoot));

    // 1. Write <scriptId>.xml to <tempDir>/Objects/<scriptId>.xml
    const tempObjectPath = tempProject.getLocalObjectPath(scriptId);
    await fs.mkdir(path.dirname(tempObjectPath), { recursive: true });
    await fs.writeFile(tempObjectPath, xmlContent, "utf-8");

    // 2. Write or clean up companion file in <tempDir>/Objects/
    if (companionFileName && companionContent !== undefined) {
        const tempCompanionPath = path.join(path.dirname(tempObjectPath), companionFileName);
        await fs.writeFile(tempCompanionPath, companionContent, "utf-8");
    }
    if (staleCompanionFileNameToDelete) {
        const staleTempPath = path.join(path.dirname(tempObjectPath), staleCompanionFileNameToDelete);
        try {
            await fs.unlink(staleTempPath);
        } catch {
            // Ignore if it wasn't present
        }
    }

    // 3. Configure deploy.xml and manifest.xml
    // Include ~/Objects/* so both <scriptId>.xml and its companion <scriptId>.template.xml / .template.html
    // are packaged by SuiteCloud CLI into the deployment archive.
    await tempProject.setDeployConfig({
        objects: [`~/Objects/*`]
    });

    if (manifestDependencies) {
        await tempProject.addManifestDependencies(manifestDependencies);
    }

    // 4. Deploy via SuiteCloud CLI
    const deployResult = await runSdfDeployInDir(tempProject.tempDir);
    if (!deployResult.success) {
        return deployResult.output;
    }

    // Check if NetSuite SDF emitted a warning that the template was stored as invalid (e.g. FreeMarker or BFO syntax warning)
    let invalidTemplateWarning = "";
    if (/stored as invalid|syntax error in template/i.test(deployResult.output)) {
        invalidTemplateWarning =
            "\n[WARNING: NetSuite SDF reported a template compiler warning above ('The template was stored as invalid' or 'Syntax error in template'). Even though the deployment succeeded, NetSuite's N/render module will throw UNEXPECTED_ERROR when rendering this template until the reported syntax warning is fixed.]";
    }

    // 5. Sync to main project if saveToProject is enabled
    const effectiveSaveInfo = await resolveEffectiveSaveToProject(projectRoot, projectConfig);
    const shouldSave =
        typeof options?.saveToProject === "boolean"
            ? options.saveToProject
            : effectiveSaveInfo.effectiveDefault;

    if (shouldSave) {
        const syncResult = await syncSdfObjectToMainProject({
            projectRoot,
            sdfSrcDir: effectiveSaveInfo.sdfSrcDir,
            scriptId,
            xmlContent,
            strategy: effectiveSaveInfo.objectsFolderStrategy,
            explicitSubFolder: options?.subFolder,
            rootElement: options?.rootElement,
            manifestDependencies
        });

        const savedDir = path.dirname(syncResult.savedPath);
        let companionNote = "";

        if (companionFileName && companionContent !== undefined) {
            const targetCompanionPath = path.join(savedDir, companionFileName);
            await fs.writeFile(targetCompanionPath, companionContent, "utf-8");
            const relCompanion = (path.relative(projectRoot, targetCompanionPath) || targetCompanionPath).replace(/\\/g, "/");
            companionNote = `, companion: ${relCompanion}`;
        }

        if (staleCompanionFileNameToDelete) {
            const staleProjectPath = path.join(savedDir, staleCompanionFileNameToDelete);
            try {
                await fs.unlink(staleProjectPath);
            } catch {
                // Ignore if not present
            }
        }

        const actionLabel = syncResult.updatedExisting
            ? "Updated existing project file"
            : "Saved to project";
        const manifestNote = syncResult.manifestUpdated ? " (and updated manifest.xml dependencies)" : "";

        return `${deployResult.output}${invalidTemplateWarning}\n[${actionLabel}: ${syncResult.relativePath}${companionNote}${manifestNote}]`;
    }

    const skipReason =
        typeof options?.saveToProject === "boolean"
            ? "saveToProject=false"
            : effectiveSaveInfo.reason;
    return `${deployResult.output}${invalidTemplateWarning}\n[Background deployment only — XML/template files were not copied to the local project (${skipReason}).]`;
};

/**
 * Builds, validates, and deploys an Advanced PDF Template (`<advancedpdftemplate>` + `<scriptId>.template.xml`).
 * Performs an upsert: if the template already exists in NetSuite, downloads it first and merges provided properties.
 */
export const upsertAdvancedPdfTemplateInSdf = async (
    projectRoot: string,
    input: UpsertAdvancedPdfTemplateInput,
    projectConfig?: ProjectConfig
): Promise<string> => {
    const scriptId = normalizeAdvancedPdfScriptId(input.scriptId);

    // Up-front field validations
    if (input.title !== undefined) {
        if (!input.title.trim()) {
            throw new Error("'title' cannot be empty.");
        }
        if (input.title.length > 297) {
            throw new Error(
                `'title' is ${input.title.length} characters long, exceeding the NetSuite SDF limit of 297 characters.`
            );
        }
    }

    if (input.description !== undefined && input.description.length > 4000) {
        throw new Error(
            `'description' is ${input.description.length} characters long, exceeding the NetSuite SDF limit of 4000 characters.`
        );
    }

    if (input.printtype !== undefined) {
        const normalizedPrintType = input.printtype.trim().toUpperCase();
        if (normalizedPrintType === "STATEMENT") {
            throw new Error(
                "Invalid printtype 'STATEMENT': NetSuite SDF does not support Customer Statement (STATEMENT) Advanced PDF templates."
            );
        }
    }

    if (input.pdfContent !== undefined && input.pdfContentFilePath !== undefined) {
        throw new Error(
            "Cannot provide both 'pdfContent' and 'pdfContentFilePath' at the same time. Provide one or the other (or omit both to patch the existing template)."
        );
    }

    let fileBasedPdfContent: string | undefined;
    if (input.pdfContentFilePath !== undefined) {
        fileBasedPdfContent = await readTemplateContentFromFilePath(
            input.pdfContentFilePath,
            "pdfContentFilePath"
        );
    }

    const hasPatches = Array.isArray(input.patches) && input.patches.length > 0;
    const explicitBasePdfContent =
        input.pdfContent !== undefined ? input.pdfContent : fileBasedPdfContent;

    if (explicitBasePdfContent !== undefined && !hasPatches) {
        validateBfoPdfContent(explicitBasePdfContent);
    }

    const resolvedConfig = projectConfig ?? (await getProjectConfig(projectRoot));

    return withTempSdfProject(
        {
            projectRoot,
            projectConfig: resolvedConfig,
            tempDirPrefix: "netsuite-mcp-pdf-upsert-"
        },
        async (tempProject) => {
            const { imported: existing, notFound, cliOutput } =
                await tryImportTemplateWithDetails(
                    tempProject,
                    scriptId,
                    "advancedpdftemplate",
                    2
                );

            let rootObj: Record<string, any>;
            let finalPdfContent: string;

            if (existing) {
                const parsedXml = create(existing.xmlContent).toObject() as any;
                rootObj =
                    parsedXml?.advancedpdftemplate && typeof parsedXml.advancedpdftemplate === "object"
                        ? { ...parsedXml.advancedpdftemplate }
                        : { "@scriptid": scriptId };

                const baseContent =
                    explicitBasePdfContent !== undefined
                        ? explicitBasePdfContent
                        : existing.companionContent ?? "";

                if (!baseContent.trim()) {
                    throw new Error(
                        `Existing Advanced PDF Template '${scriptId}' had no companion .template.xml body and neither 'pdfContent' nor 'pdfContentFilePath' was provided.`
                    );
                }

                finalPdfContent = hasPatches
                    ? applyTemplatePatches(baseContent, input.patches!)
                    : baseContent;

                validateBfoPdfContent(finalPdfContent);
            } else {
                // If SDF failed with a non-"not found" error, abort early instead of falling through to create mode
                if (!notFound) {
                    throw new Error(
                        `Failed to import existing Advanced PDF Template '${scriptId}' via SDF before upserting.${
                            cliOutput ? `\nSuiteCloud CLI output: ${cliOutput}` : ""
                        }`
                    );
                }

                // Create mode: title and pdfContent (or pdfContentFilePath) are required
                if (input.title === undefined || !input.title.trim()) {
                    throw new Error(
                        `'title' is required when creating a new Advanced PDF Template ('${scriptId}' does not exist in NetSuite yet).`
                    );
                }
                if (explicitBasePdfContent === undefined || !explicitBasePdfContent.trim()) {
                    throw new Error(
                        `'pdfContent' (or 'pdfContentFilePath') is required when creating a new Advanced PDF Template ('${scriptId}' does not exist in NetSuite yet).`
                    );
                }

                finalPdfContent = hasPatches
                    ? applyTemplatePatches(explicitBasePdfContent, input.patches!)
                    : explicitBasePdfContent;

                validateBfoPdfContent(finalPdfContent);

                rootObj = {
                    "@scriptid": scriptId,
                    "@standard": "STDTMPLEMPTY",
                    title: input.title.trim(),
                    displaysourcecode: "T",
                    preferred: "F",
                    isinactive: "F"
                };
            }

            // Apply provided properties onto rootObj
            rootObj["@scriptid"] = scriptId;

            if (input.standard !== undefined && input.standard.trim() !== "") {
                rootObj["@standard"] = input.standard.trim();
            } else if (!rootObj["@standard"]) {
                rootObj["@standard"] = "STDTMPLEMPTY";
            }

            if (input.title !== undefined) {
                rootObj.title = input.title.trim();
            }

            if (input.description !== undefined) {
                rootObj.description = input.description;
            }

            if (input.trantype !== undefined) {
                rootObj.trantype = input.trantype.trim().toUpperCase();
            }

            if (input.printtype !== undefined) {
                rootObj.printtype = input.printtype.trim().toUpperCase();
            }

            if (input.recordtype !== undefined && input.recordtype.trim() !== "") {
                const { formatted, rawId } = normalizeScriptIdReference(input.recordtype);
                if (rawId.toLowerCase().startsWith("customtransaction_")) {
                    rootObj.customtransaction = formatted;
                    delete rootObj.recordtype;
                    if (input.printtype === undefined && !rootObj.printtype) {
                        rootObj.printtype = "CUSTOMTRANSACTION";
                    }
                } else {
                    rootObj.recordtype = formatted;
                    delete rootObj.customtransaction;
                    if (input.printtype === undefined && !rootObj.printtype) {
                        rootObj.printtype = "CUSTOMRECORD";
                    }
                }
            }

            if (input.savedsearch !== undefined && input.savedsearch.trim() !== "") {
                const { formatted } = normalizeScriptIdReference(input.savedsearch);
                rootObj.savedsearch = formatted;
                if (input.printtype === undefined && !rootObj.printtype) {
                    rootObj.printtype = "SEARCH";
                }
            }

            if (input.displaysourcecode !== undefined) {
                rootObj.displaysourcecode = input.displaysourcecode ? "T" : "F";
            } else if (rootObj.displaysourcecode === undefined) {
                rootObj.displaysourcecode = "T";
            }

            if (input.preferred !== undefined) {
                rootObj.preferred = input.preferred ? "T" : "F";
            } else if (rootObj.preferred === undefined) {
                rootObj.preferred = "F";
            }

            if (input.isinactive !== undefined) {
                rootObj.isinactive = input.isinactive ? "T" : "F";
            } else if (rootObj.isinactive === undefined) {
                rootObj.isinactive = "F";
            }

            // Collect manifest dependencies (ADVANCEDPRINTING feature + any referenced objects)
            const objectDeps = new Set<string>();
            for (const refCandidate of [rootObj.recordtype, rootObj.customtransaction, rootObj.savedsearch]) {
                const depId = extractScriptIdFromBracketRef(refCandidate);
                if (depId) {
                    objectDeps.add(depId);
                }
            }

            const manifestDependencies: ManifestDependencies = {
                features: ["ADVANCEDPRINTING"],
                ...(objectDeps.size > 0 ? { objects: Array.from(objectDeps) } : {})
            };

            const xmlContent = create(
                { version: "1.0", encoding: "UTF-8" },
                { advancedpdftemplate: rootObj }
            ).end({ prettyPrint: true });

            return deployTemplateFromTempProject({
                tempProject,
                projectRoot,
                scriptId,
                xmlContent,
                companionFileName: `${scriptId}.template.xml`,
                companionContent: finalPdfContent,
                manifestDependencies,
                options: {
                    saveToProject: input.saveToProject,
                    rootElement: "advancedpdftemplate",
                    projectConfig: resolvedConfig
                }
            });
        }
    );
};

/**
 * Builds, validates, and deploys an Email Template (`<emailtemplate>` + optional `<scriptId>.template.html`).
 * Performs an upsert: if the template already exists in NetSuite, downloads it first and merges provided properties.
 */
export const upsertEmailTemplateInSdf = async (
    projectRoot: string,
    input: UpsertEmailTemplateInput,
    projectConfig?: ProjectConfig
): Promise<string> => {
    const scriptId = normalizeEmailTemplateScriptId(input.scriptId);

    // Up-front field validations
    if (input.name !== undefined) {
        if (!input.name.trim()) {
            throw new Error("'name' cannot be empty.");
        }
        if (input.name.length > 60) {
            throw new Error(
                `'name' is ${input.name.length} characters long, exceeding the NetSuite SDF limit of 60 characters.`
            );
        }
    }

    if (input.subject !== undefined && input.subject.length > 199) {
        throw new Error(
            `'subject' is ${input.subject.length} characters long, exceeding the NetSuite SDF limit of 199 characters.`
        );
    }

    if (input.description !== undefined && input.description.length > 1000) {
        throw new Error(
            `'description' is ${input.description.length} characters long, exceeding the NetSuite SDF limit of 1000 characters.`
        );
    }

    if (input.recordtype !== undefined && input.recordtype.trim() !== "") {
        const upperRecType = input.recordtype.trim().toUpperCase();
        if (!EMAIL_RECORD_TYPES.includes(upperRecType as EmailRecordType)) {
            throw new Error(
                `Invalid recordtype '${input.recordtype}'. Must be one of: ${EMAIL_RECORD_TYPES.join(", ")}.`
            );
        }
    }

    if (input.htmlContent !== undefined && input.htmlContentFilePath !== undefined) {
        throw new Error(
            "Cannot provide both 'htmlContent' and 'htmlContentFilePath' at the same time. Provide one or the other (or omit both to patch the existing template)."
        );
    }

    const hasPatches = Array.isArray(input.patches) && input.patches.length > 0;
    const hasInlineHtmlInput =
        input.htmlContent !== undefined ||
        input.htmlContentFilePath !== undefined ||
        hasPatches;

    if (hasInlineHtmlInput && input.mediaItemPath !== undefined) {
        throw new Error(
            "Cannot provide 'mediaItemPath' (usesmedia=T) together with 'htmlContent', 'htmlContentFilePath', or 'patches' (usesmedia=F). Provide one or the other."
        );
    }

    let fileBasedHtmlContent: string | undefined;
    if (input.htmlContentFilePath !== undefined) {
        fileBasedHtmlContent = await readTemplateContentFromFilePath(
            input.htmlContentFilePath,
            "htmlContentFilePath"
        );
    }

    const explicitBaseHtmlContent =
        input.htmlContent !== undefined ? input.htmlContent : fileBasedHtmlContent;

    if (explicitBaseHtmlContent !== undefined && !hasPatches) {
        assertValidFreemarkerSyntax(explicitBaseHtmlContent, "htmlContent");
    }

    let normalizedMediaItem: { formatted: string; fileCabinetPath: string } | undefined;
    if (input.mediaItemPath !== undefined) {
        normalizedMediaItem = normalizeMediaItemPath(input.mediaItemPath);
    }

    const resolvedConfig = projectConfig ?? (await getProjectConfig(projectRoot));

    return withTempSdfProject(
        {
            projectRoot,
            projectConfig: resolvedConfig,
            tempDirPrefix: "netsuite-mcp-email-upsert-"
        },
        async (tempProject) => {
            const { imported: existing, notFound, cliOutput } =
                await tryImportTemplateWithDetails(
                    tempProject,
                    scriptId,
                    "emailtemplate",
                    2
                );

            let rootObj: Record<string, any>;
            let finalHtmlContent: string | undefined;

            if (existing) {
                const parsedXml = create(existing.xmlContent).toObject() as any;
                rootObj =
                    parsedXml?.emailtemplate && typeof parsedXml.emailtemplate === "object"
                        ? { ...parsedXml.emailtemplate }
                        : { "@scriptid": scriptId };

                if (normalizedMediaItem) {
                    rootObj.usesmedia = "T";
                    rootObj.mediaitem = normalizedMediaItem.formatted;
                    finalHtmlContent = undefined;
                } else if (explicitBaseHtmlContent !== undefined) {
                    rootObj.usesmedia = "F";
                    delete rootObj.mediaitem;
                    finalHtmlContent = hasPatches
                        ? applyTemplatePatches(explicitBaseHtmlContent, input.patches!)
                        : explicitBaseHtmlContent;
                } else if (hasPatches) {
                    const currentUsesMedia = parseSdfBoolean(rootObj.usesmedia, Boolean(rootObj.mediaitem));
                    if (currentUsesMedia) {
                        throw new Error(
                            `Existing Email Template '${scriptId}' uses a File Cabinet media item (${rootObj.mediaitem || "usesmedia=T"}) and has no inline .template.html body to patch. Either edit the File Cabinet file directly or pass 'htmlContent' / 'htmlContentFilePath' to switch to inline HTML mode.`
                        );
                    }
                    const baseHtml = existing.companionContent ?? "";
                    finalHtmlContent = applyTemplatePatches(baseHtml, input.patches!);
                } else {
                    const currentUsesMedia = parseSdfBoolean(rootObj.usesmedia, Boolean(rootObj.mediaitem));
                    if (currentUsesMedia) {
                        finalHtmlContent = undefined;
                    } else {
                        finalHtmlContent = existing.companionContent ?? "";
                    }
                }
            } else {
                // If SDF failed with a non-"not found" error, abort early instead of falling through to create mode
                if (!notFound) {
                    throw new Error(
                        `Failed to import existing Email Template '${scriptId}' via SDF before upserting.${
                            cliOutput ? `\nSuiteCloud CLI output: ${cliOutput}` : ""
                        }`
                    );
                }

                // Create mode: name and either htmlContent/htmlContentFilePath or mediaItemPath are required
                if (input.name === undefined || !input.name.trim()) {
                    throw new Error(
                        `'name' is required when creating a new Email Template ('${scriptId}' does not exist in NetSuite yet).`
                    );
                }
                if (explicitBaseHtmlContent === undefined && !normalizedMediaItem) {
                    throw new Error(
                        `Either 'htmlContent' (or 'htmlContentFilePath') or 'mediaItemPath' is required when creating a new Email Template ('${scriptId}' does not exist in NetSuite yet).`
                    );
                }

                rootObj = {
                    "@scriptid": scriptId,
                    name: input.name.trim(),
                    addcompanyaddress: "T",
                    addunsubscribelink: "T",
                    isprivate: "F",
                    isinactive: "F"
                };

                if (normalizedMediaItem) {
                    rootObj.usesmedia = "T";
                    rootObj.mediaitem = normalizedMediaItem.formatted;
                    finalHtmlContent = undefined;
                } else {
                    rootObj.usesmedia = "F";
                    finalHtmlContent = hasPatches
                        ? applyTemplatePatches(explicitBaseHtmlContent!, input.patches!)
                        : explicitBaseHtmlContent!;
                }
            }

            if (finalHtmlContent !== undefined) {
                assertValidFreemarkerSyntax(finalHtmlContent, "htmlContent");
            }

            // Apply provided properties onto rootObj
            rootObj["@scriptid"] = scriptId;

            if (input.name !== undefined) {
                rootObj.name = input.name.trim();
            }

            if (input.subject !== undefined) {
                rootObj.subject = input.subject;
            }

            if (input.description !== undefined) {
                rootObj.description = input.description;
            }

            if (input.recordtype !== undefined && input.recordtype.trim() !== "") {
                rootObj.recordtype = input.recordtype.trim().toUpperCase();
            }

            if (input.addunsubscribelink !== undefined) {
                rootObj.addunsubscribelink = input.addunsubscribelink ? "T" : "F";
            } else if (rootObj.addunsubscribelink === undefined) {
                rootObj.addunsubscribelink = "T";
            }

            if (input.addcompanyaddress !== undefined) {
                rootObj.addcompanyaddress = input.addcompanyaddress ? "T" : "F";
            } else if (rootObj.addcompanyaddress === undefined) {
                rootObj.addcompanyaddress = "T";
            }

            if (input.isprivate !== undefined) {
                rootObj.isprivate = input.isprivate ? "T" : "F";
            } else if (rootObj.isprivate === undefined) {
                rootObj.isprivate = "F";
            }

            if (input.isinactive !== undefined) {
                rootObj.isinactive = input.isinactive ? "T" : "F";
            } else if (rootObj.isinactive === undefined) {
                rootObj.isinactive = "F";
            }

            // Collect manifest dependencies (CRM feature is required for emailtemplate, plus File Cabinet path if usesmedia=T)
            const usesMediaNow = parseSdfBoolean(rootObj.usesmedia, false);
            const mediaFilePath = usesMediaNow
                ? extractFileCabinetPathFromBracketRef(rootObj.mediaitem)
                : null;
            const manifestDependencies: ManifestDependencies = {
                features: ["CRM"],
                ...(mediaFilePath ? { files: [mediaFilePath] } : {})
            };

            const xmlContent = create(
                { version: "1.0", encoding: "UTF-8" },
                { emailtemplate: rootObj }
            ).end({ prettyPrint: true });

            return deployTemplateFromTempProject({
                tempProject,
                projectRoot,
                scriptId,
                xmlContent,
                companionFileName: usesMediaNow ? undefined : `${scriptId}.template.html`,
                companionContent: usesMediaNow ? undefined : finalHtmlContent ?? "",
                staleCompanionFileNameToDelete: usesMediaNow ? `${scriptId}.template.html` : undefined,
                manifestDependencies,
                options: {
                    saveToProject: input.saveToProject,
                    rootElement: "emailtemplate",
                    projectConfig: resolvedConfig
                }
            });
        }
    );
};

// =========================================================================
// MANAGED TEMPLATE PREVIEW DIRECTORY & AUTO-CLEANUP
// =========================================================================

const PREVIEW_TTL_MS = 15 * 60 * 1000; // 15 minutes
let previewDirPath: string | null = null;
let exitHookRegistered = false;

/**
 * Resolves the managed preview directory (`<os.tmpdir()>/netsuite-mcp-previews`) and registers a
 * process exit cleanup hook so temporary preview files are automatically deleted when the MCP server exits.
 */
export const ensureManagedPreviewDir = async (): Promise<string> => {
    if (!previewDirPath) {
        previewDirPath = path.join(os.tmpdir(), "netsuite-mcp-previews");
    }

    await fs.mkdir(previewDirPath, { recursive: true });

    if (!exitHookRegistered) {
        exitHookRegistered = true;
        const targetDir = previewDirPath;
        process.on("exit", () => {
            try {
                fsSync.rmSync(targetDir, {
                    recursive: true,
                    force: true,
                    maxRetries: 3,
                    retryDelay: 50
                });
            } catch {
                // Ignore cleanup errors on exit
            }
        });
    }

    return previewDirPath;
};

/**
 * Prunes any files inside the managed preview directory older than `PREVIEW_TTL_MS` (15 minutes).
 */
export const pruneExpiredPreviewFiles = async (dirPath: string): Promise<void> => {
    try {
        const entries = await fs.readdir(dirPath, { withFileTypes: true });
        const now = Date.now();
        await Promise.all(
            entries.map(async (entry) => {
                if (!entry.isFile()) return;
                const fullPath = path.join(dirPath, entry.name);
                try {
                    const stat = await fs.stat(fullPath);
                    if (now - stat.mtimeMs > PREVIEW_TTL_MS) {
                        await fs.unlink(fullPath);
                    }
                } catch {
                    // Ignore race conditions
                }
            })
        );
    } catch {
        // Ignore directory read errors
    }
};

/**
 * Writes a rendered template preview file (PDF binary or HTML text) into the managed preview directory,
 * deterministically overwriting by `<baseName>.<ext>` and pruning expired previews (>15 minutes old).
 */
export const writeManagedTemplatePreviewFile = async (
    fileName: string,
    content: Buffer | string
): Promise<string> => {
    const dir = await ensureManagedPreviewDir();
    await pruneExpiredPreviewFiles(dir);

    const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const targetPath = path.join(dir, safeFileName);

    if (typeof content === "string") {
        await fs.writeFile(targetPath, content, "utf-8");
    } else {
        await fs.writeFile(targetPath, content);
    }

    return targetPath;
};

export const DEFAULT_TEMPLATE_MAX_CHARS = 40_000;

export interface PaginatedTemplateContentResult {
    templateFilePath: string;
    previewFilePath: string;
    totalLines: number;
    totalChars: number;
    startLine: number;
    endLine: number;
    truncated: boolean;
    truncationNote?: string;
    content: string;
}

/**
 * Saves a clean copy of the raw template content to the managed preview directory
 * (`/tmp/netsuite-mcp-previews/<fileName>`) and applies optional `startLine`, `endLine`, and `maxChars` pagination
 * so large templates (e.g., 5,000+ lines / 227 KB) never overflow inline JSON responses.
 */
export const formatPaginatedTemplateContent = async (args: {
    fileName: string;
    fullText: string;
    startLine?: number;
    endLine?: number;
    maxChars?: number;
    upsertToolName?: string;
}): Promise<PaginatedTemplateContentResult> => {
    const {
        fileName,
        fullText,
        startLine,
        endLine,
        maxChars,
        upsertToolName = "netsuite_upsert_advanced_pdf_template"
    } = args;

    const templateFilePath = await writeManagedTemplatePreviewFile(fileName, fullText);
    const allLines = fullText.split(/\r?\n/);
    const totalLines = allLines.length;
    const totalChars = fullText.length;

    const hasLineSlice =
        (typeof startLine === "number" && Number.isFinite(startLine)) ||
        (typeof endLine === "number" && Number.isFinite(endLine));

    const effectiveStartLine =
        typeof startLine === "number" && Number.isFinite(startLine)
            ? Math.max(1, Math.floor(startLine))
            : 1;
    const effectiveEndLine =
        typeof endLine === "number" && Number.isFinite(endLine)
            ? Math.min(totalLines, Math.max(effectiveStartLine, Math.floor(endLine)))
            : totalLines;

    const slicedText = hasLineSlice
        ? allLines.slice(effectiveStartLine - 1, effectiveEndLine).join("\n")
        : fullText;

    const effectiveMaxChars =
        typeof maxChars === "number" && Number.isFinite(maxChars) && maxChars > 0
            ? Math.floor(maxChars)
            : DEFAULT_TEMPLATE_MAX_CHARS;

    const isTruncated = slicedText.length > effectiveMaxChars;
    const returnedContent = isTruncated
        ? slicedText.slice(0, effectiveMaxChars)
        : slicedText;

    let returnedEndLine = effectiveEndLine;
    if (isTruncated) {
        const linesInReturnedSlice = returnedContent.split(/\r?\n/).length;
        returnedEndLine = Math.min(
            effectiveEndLine,
            effectiveStartLine + linesInReturnedSlice - 1
        );
    }

    const truncationNote = isTruncated
        ? `Template content was truncated to ${effectiveMaxChars} characters (lines ~${effectiveStartLine}-${returnedEndLine} of ${totalLines} total lines / ${totalChars} total chars). ` +
          `To inspect the rest of the template, either paginate with 'startLine'/'endLine' or read/search '${templateFilePath}' directly on disk. ` +
          `To update or preview changes without hitting output token limits, pass targeted 'patches' ({ oldText, newText }) to '${upsertToolName}' (or edit '${templateFilePath}' on disk and pass it via the '*ContentFilePath' parameter).`
        : undefined;

    return {
        templateFilePath,
        previewFilePath: templateFilePath,
        totalLines,
        totalChars,
        startLine: effectiveStartLine,
        endLine: returnedEndLine,
        truncated: isTruncated,
        ...(truncationNote ? { truncationNote } : {}),
        content: returnedContent
    };
};
