import http from "http";
import { createReadStream } from "fs";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { exec, execFile } from "child_process";
import { fileURLToPath } from "url";
import sqlite3 from "sqlite3";
import { open } from "sqlite";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { ToolDefinition } from "../types/index.js";
import {
    MCP_DIR,
    APP_CONFIG_PATH,
    CONFIG_PATH,
    DEFAULT_PROFILE_NAME,
    ENV_PATH,
    EnvironmentConfig,
    getActiveStateOrNull,
    getAllEnvironmentsOrEmpty,
    getAppConfigOrEmpty,
    normalizeEnvironmentConfig,
    pruneIneligibleSessionOverrides,
    saveAllEnvironments,
    saveAppConfig,
    setOrClearActiveEnvironment
} from "./config.js";
import {
    DEFAULT_DISABLED_TOOLS,
    DEFAULT_ENABLED_CATEGORIES,
    ENVIRONMENT_CREDENTIAL_FIELDS,
    PROFILE_PRESETS,
    TOOL_CATEGORIES,
    TOOL_CATEGORY_BY_NAME,
    getGlobalSectionsSchema
} from "./settingsSchema.js";
import { renderSettingsHtml } from "./settingsHtml.js";
import { callNetsuiteRestletWithCredentials } from "./api.js";
import { getLanceDbModifiedAt, getLanceDbPath, getSqliteDbPath } from "./vectorDb.js";
import { getRebuildState, renameRebuildState, startBackgroundRebuild } from "../tools/rebuildVectorDatabase.js";
import { syncCustomSchemaInSqlite } from "./customSchemaSync.js";
import {
    OAuth2EnvironmentStatus,
    StoredOAuth2Token,
    createAndSaveM2MKeyPairForEnvironment,
    deleteStoredTokenForEnvironment,
    getManagedCertificatePath,
    getOAuth2EnvironmentStatus,
    handleAuthCodeCallback,
    renameEnvironmentOAuth2Artifacts,
    resolveBrowserClientId,
    saveUploadedM2MPrivateKeyForEnvironment,
    startAuthCodeFlow,
    validateEnvironmentCredentials
} from "./oauth2.js";

interface SettingsServerInstance {
    server: http.Server;
    port: number;
    token: string;
    url: string;
}

interface PersistedSettingsSession {
    port: number;
    token: string;
    updatedAt: number;
}

let activeInstance: SettingsServerInstance | null = null;
const sseClients = new Set<http.ServerResponse>();
const DEFAULT_SETTINGS_PORT = 45821;
const SESSION_FILE_PATH = path.join(MCP_DIR, ".settings-session.json");
const MAX_JSON_BODY_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_SQLITE_BODY_BYTES = 250 * 1024 * 1024; // 250 MB
const PACKAGE_ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const COMPANION_SCRIPTS_DIR = path.join(PACKAGE_ROOT_DIR, "netsuitescripts");
const ALLOWED_COMPANION_FILES: Record<string, { fileName: string; contentType: string }> = {
    "rl_mcp_services.js": {
        fileName: "rl_mcp_services.js",
        contentType: "application/javascript; charset=utf-8"
    },
    "MCPSchemaLoad.html": {
        fileName: "MCPSchemaLoad.html",
        contentType: "text/html; charset=utf-8"
    }
};
const DEFAULT_EXPECTED_RESTLET_VERSION = 1;

export const getExpectedRestletVersion = async (): Promise<number> => {
    try {
        const restletPath = path.join(COMPANION_SCRIPTS_DIR, "rl_mcp_services.js");
        const content = await fs.readFile(restletPath, "utf-8");
        const match = content.match(/\bconst\s+RESTLET_VERSION\s*=\s*(\d+)\s*;/);
        if (match && match[1]) {
            const parsed = parseInt(match[1], 10);
            if (Number.isInteger(parsed) && parsed > 0) {
                return parsed;
            }
        }
    } catch {
        // Fallback to default constant if file cannot be read
    }
    return DEFAULT_EXPECTED_RESTLET_VERSION;
};

export interface RestletVersionCheckResult {
    checked: boolean;
    upToDate: boolean;
    outdated: boolean;
    deployedVersion: number | null;
    expectedVersion: number;
    reason?: "unsupported_action" | "version_mismatch" | "restlet_error" | "connection_error";
    error?: string;
}

const checkDeployedRestletVersion = async (
    envName: string,
    cfg: Record<string, any>
): Promise<RestletVersionCheckResult> => {
    const expectedVersion = await getExpectedRestletVersion();
    try {
        const response = await callNetsuiteRestletWithCredentials(
            cfg,
            { action: "GET_VERSION" },
            envName
        );

        if (response && response.success === true && typeof response.version === "number") {
            const deployedVersion = response.version;
            const matches = deployedVersion === expectedVersion;
            return {
                checked: true,
                upToDate: matches,
                outdated: !matches,
                deployedVersion,
                expectedVersion,
                ...(!matches ? { reason: "version_mismatch" as const } : {})
            };
        }

        const errMsg =
            typeof response?.errorMessage === "string"
                ? response.errorMessage
                : JSON.stringify(response);

        if (/invalid action\s+get_version/i.test(errMsg)) {
            return {
                checked: true,
                upToDate: false,
                outdated: true,
                deployedVersion: null,
                expectedVersion,
                reason: "unsupported_action"
            };
        }

        return {
            checked: false,
            upToDate: false,
            outdated: false,
            deployedVersion: null,
            expectedVersion,
            reason: "restlet_error",
            error: errMsg
        };
    } catch (err: any) {
        return {
            checked: false,
            upToDate: false,
            outdated: false,
            deployedVersion: null,
            expectedVersion,
            reason: "connection_error",
            error: err?.message || String(err)
        };
    }
};

export const computeConfigVersionHash = async (): Promise<string> => {
    const readSafe = async (filePath: string): Promise<string> => {
        try {
            return await fs.readFile(filePath, "utf-8");
        } catch {
            return "";
        }
    };
    const [stateContent, envContent, appConfigContent] = await Promise.all([
        readSafe(CONFIG_PATH),
        readSafe(ENV_PATH),
        readSafe(APP_CONFIG_PATH)
    ]);
    return crypto
        .createHash("sha1")
        .update(`${stateContent}\n---ENV---\n${envContent}\n---CFG---\n${appConfigContent}`)
        .digest("hex");
};

export const notifySettingsClientsOfConfigChange = async (): Promise<void> => {
    if (sseClients.size === 0) return;
    try {
        const [configVersion, activeState] = await Promise.all([
            computeConfigVersionHash(),
            getActiveStateOrNull().catch(() => ({ environment: null, profile: DEFAULT_PROFILE_NAME, lastProfileByEnvironment: {} }))
        ]);
        const payload = JSON.stringify({
            type: "config-changed",
            configVersion,
            activeEnvironment: activeState.environment,
            activeProfile: activeState.profile,
            lastProfileByEnvironment: activeState.lastProfileByEnvironment,
            timestamp: Date.now()
        });
        for (const client of Array.from(sseClients)) {
            try {
                client.write(`data: ${payload}\n\n`);
            } catch {
                sseClients.delete(client);
            }
        }
    } catch {
        // Ignore broadcast errors
    }
};

const readPersistedSession = async (): Promise<PersistedSettingsSession | null> => {
    try {
        const raw = await fs.readFile(SESSION_FILE_PATH, "utf-8");
        const parsed = JSON.parse(raw);
        if (
            parsed &&
            typeof parsed.port === "number" &&
            parsed.port > 0 &&
            parsed.port < 65536 &&
            typeof parsed.token === "string" &&
            parsed.token.length >= 16
        ) {
            return {
                port: parsed.port,
                token: parsed.token,
                updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now()
            };
        }
        return null;
    } catch {
        return null;
    }
};

const writePersistedSession = async (port: number, token: string): Promise<void> => {
    try {
        await fs.mkdir(MCP_DIR, { recursive: true });
        const payload: PersistedSettingsSession = {
            port,
            token,
            updatedAt: Date.now()
        };
        await fs.writeFile(SESSION_FILE_PATH, JSON.stringify(payload, null, 2) + "\n", "utf-8");
    } catch {
        // Non-fatal if config dir cannot be written before first save
    }
};

export const openUrlInBrowser = (url: string): Promise<boolean> => {
    return new Promise((resolve) => {
        if (process.platform === "win32") {
            // Escape cmd.exe meta-characters (&, |, <, >, ^) so query parameters in OAuth URLs are not split by cmd.exe
            const escapedForCmd = url.replace(/[&|<>^]/g, "^$&");
            execFile(
                "cmd.exe",
                ["/c", "start", "", escapedForCmd],
                { windowsHide: true },
                (error) => {
                    if (!error) {
                        resolve(true);
                        return;
                    }
                    // Fallback to rundll32 if cmd /c start fails
                    execFile(
                        "rundll32.exe",
                        ["url.dll,FileProtocolHandler", url],
                        { windowsHide: true },
                        (fallbackErr) => {
                            resolve(!fallbackErr);
                        }
                    );
                }
            );
            return;
        }

        const cmd = process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`;
        exec(cmd, (error) => {
            if (error) {
                resolve(false);
            } else {
                resolve(true);
            }
        });
    });
};

const readRequestBody = (req: http.IncomingMessage): Promise<string> => {
    return new Promise((resolve, reject) => {
        let body = "";
        req.on("data", (chunk) => {
            body += chunk.toString();
            if (body.length > MAX_JSON_BODY_BYTES) {
                reject(new Error("Payload too large"));
            }
        });
        req.on("end", () => resolve(body));
        req.on("error", reject);
    });
};

const readRequestBuffer = (req: http.IncomingMessage, maxBytes = MAX_SQLITE_BODY_BYTES): Promise<Buffer> => {
    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        let total = 0;
        req.on("data", (chunk: Buffer) => {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            total += buf.length;
            if (total > maxBytes) {
                reject(new Error(`File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`));
                return;
            }
            chunks.push(buf);
        });
        req.on("end", () => resolve(Buffer.concat(chunks)));
        req.on("error", reject);
    });
};

const sendJson = (res: http.ServerResponse, statusCode: number, data: any) => {
    res.writeHead(statusCode, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
    });
    res.end(JSON.stringify(data));
};

const escapeHtmlServer = (str: string): string => {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
};

const renderOAuthCallbackHtml = (args: {
    success: boolean;
    environment?: string;
    message: string;
}): string => {
    const badgeColor = args.success ? "#10b981" : "#ef4444";
    const badgeBg = args.success ? "rgba(16, 185, 129, 0.14)" : "rgba(239, 68, 68, 0.14)";
    const title = args.success
        ? "NetSuite OAuth 2.0 Authorization Complete"
        : "NetSuite OAuth 2.0 Authorization Failed";

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtmlServer(title)}</title>
    <style>
        body {
            margin: 0;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            background: #0f172a;
            color: #f8fafc;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
        }
        .card {
            max-width: 520px;
            width: 100%;
            background: #1e293b;
            border: 1px solid #334155;
            border-radius: 12px;
            padding: 32px;
            text-align: center;
            box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.4);
        }
        .status-icon {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 56px;
            height: 56px;
            border-radius: 50%;
            background: ${badgeBg};
            color: ${badgeColor};
            font-size: 28px;
            font-weight: bold;
            margin-bottom: 16px;
            border: 1px solid ${badgeColor};
        }
        h1 {
            margin: 0 0 12px;
            font-size: 1.3rem;
        }
        p {
            margin: 0 0 16px;
            color: #94a3b8;
            font-size: 0.94rem;
            line-height: 1.5;
        }
        code {
            background: #0f172a;
            padding: 2px 6px;
            border-radius: 4px;
            color: #e2e8f0;
        }
        .btn {
            display: inline-block;
            margin-top: 8px;
            padding: 9px 18px;
            border-radius: 6px;
            border: 1px solid #3b82f6;
            background: #3b82f6;
            color: #fff;
            font-size: 0.88rem;
            font-weight: 500;
            cursor: pointer;
            text-decoration: none;
        }
    </style>
</head>
<body>
    <div class="card">
        <div class="status-icon">${args.success ? "✓" : "✕"}</div>
        <h1>${escapeHtmlServer(title)}</h1>
        ${args.environment ? `<p>Environment: <code>${escapeHtmlServer(args.environment)}</code></p>` : ""}
        <p>${escapeHtmlServer(args.message)}</p>
        <p style="font-size:0.82rem; color:#64748b;">You may now close this browser tab and return to your AI assistant or the NetSuite MCP Settings window.</p>
        <button class="btn" onclick="window.close()">Close Window</button>
    </div>
    <script>
        try {
            if (window.opener && !window.opener.closed) {
                window.opener.postMessage({
                    type: "netsuite-mcp-oauth2-complete",
                    success: ${JSON.stringify(args.success)},
                    environment: ${JSON.stringify(args.environment || null)},
                    message: ${JSON.stringify(args.message)}
                }, "*");
            }
        } catch (e) {}
    </script>
</body>
</html>`;
};

const broadcastSseEvent = (payloadObj: Record<string, any>): void => {
    if (sseClients.size === 0) return;
    const data = JSON.stringify(payloadObj);
    for (const client of Array.from(sseClients)) {
        try {
            client.write(`data: ${data}\n\n`);
        } catch {
            sseClients.delete(client);
        }
    }
};

const WINDOWS_RESERVED_DEVICE_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

const validateEnvNameForFilename = (envName: string): string => {
    const trimmed = envName.trim();
    if (!trimmed) {
        throw new Error("Environment name cannot be empty.");
    }
    if (/[\/\\:*?"<>|]/.test(trimmed) || trimmed === "." || trimmed === "..") {
        throw new Error("Environment name cannot contain path separators or illegal filename characters (\\ / : * ? \" < > |).");
    }
    if (trimmed.endsWith(".")) {
        throw new Error("Environment name cannot end with a period.");
    }
    if (WINDOWS_RESERVED_DEVICE_NAMES.test(trimmed)) {
        throw new Error(`Environment name '${trimmed}' is a reserved system device name.`);
    }
    return trimmed;
};

/**
 * Atomically renames a file or directory across platforms, retrying briefly on Windows
 * if a transient file handle lock (EPERM / EBUSY / EACCES) is held, and falling back
 * to copyFile + unlink for regular files when overwrite rename is blocked on Windows.
 */
const renameWithWindowsRetry = async (
    fromPath: string,
    toPath: string,
    allowOverwrite = false
): Promise<void> => {
    const maxAttempts = 5;
    let lastErr: any;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            await fs.rename(fromPath, toPath);
            return;
        } catch (err: any) {
            lastErr = err;
            const code = err?.code;
            const isTransientLock = code === "EPERM" || code === "EBUSY" || code === "EACCES";
            if (!isTransientLock) {
                throw err;
            }

            if (attempt < maxAttempts) {
                await new Promise((r) => setTimeout(r, 80 * attempt));
            }
        }
    }

    if (allowOverwrite) {
        const st = await fs.stat(fromPath);
        if (st.isFile()) {
            await fs.copyFile(fromPath, toPath);
            try {
                await fs.unlink(fromPath);
            } catch {
                // Ignore temp file cleanup failure
            }
            return;
        }
    }

    throw lastErr;
};

const migrateEnvironmentArtifacts = async (
    fromName: string,
    toName: string,
    envConfig?: Record<string, any>
): Promise<void> => {
    if (!fromName || !toName || fromName === toName) return;

    const oldDb = getSqliteDbPath(fromName);
    const newDb = getSqliteDbPath(toName);
    try {
        await fs.access(oldDb);
        try {
            await fs.access(newDb);
            // Do not overwrite if newDb already exists
        } catch {
            await renameWithWindowsRetry(oldDb, newDb, false);
        }
    } catch {
        // oldDb doesn't exist
    }

    const oldLance = getLanceDbPath(fromName);
    const newLance = getLanceDbPath(toName);
    try {
        await fs.access(oldLance);
        try {
            await fs.access(newLance);
        } catch {
            await renameWithWindowsRetry(oldLance, newLance, false);
        }
    } catch {
        // oldLance doesn't exist
    }

    await renameEnvironmentOAuth2Artifacts(fromName, toName, envConfig);
    renameRebuildState(fromName, toName);
};

const inspectSqliteDatabaseCounts = async (
    sqlitePath: string
): Promise<{
    tableCount: number | null;
    nativeTableCount: number | null;
    customTableCount: number | null;
}> => {
    let db;
    try {
        db = await open({
            filename: sqlitePath,
            driver: sqlite3.Database,
            mode: sqlite3.OPEN_READONLY
        });
        await db.exec("PRAGMA busy_timeout = 5000;");
        try {
            const row = await db.get<{ total_cnt: number; custom_cnt: number }>(
                "SELECT COUNT(*) AS total_cnt, SUM(CASE WHEN is_custom = 1 OR LOWER(id) LIKE 'customrecord%' THEN 1 ELSE 0 END) AS custom_cnt FROM tables"
            );
            const total = typeof row?.total_cnt === "number" ? row.total_cnt : null;
            const custom = typeof row?.custom_cnt === "number" ? row.custom_cnt : (total === 0 ? 0 : null);
            const native = total !== null && custom !== null ? Math.max(0, total - custom) : null;
            return {
                tableCount: total,
                nativeTableCount: native,
                customTableCount: custom
            };
        } catch {
            // Fallback if `is_custom` column is missing on an older DB
            const row = await db.get<{ total_cnt: number; custom_cnt: number }>(
                "SELECT COUNT(*) AS total_cnt, SUM(CASE WHEN LOWER(id) LIKE 'customrecord%' THEN 1 ELSE 0 END) AS custom_cnt FROM tables"
            );
            const total = typeof row?.total_cnt === "number" ? row.total_cnt : null;
            const custom = typeof row?.custom_cnt === "number" ? row.custom_cnt : (total === 0 ? 0 : null);
            const native = total !== null && custom !== null ? Math.max(0, total - custom) : null;
            return {
                tableCount: total,
                nativeTableCount: native,
                customTableCount: custom
            };
        }
    } catch {
        return {
            tableCount: null,
            nativeTableCount: null,
            customTableCount: null
        };
    } finally {
        if (db) {
            try {
                await db.close();
            } catch {
                // ignore
            }
        }
    }
};

const validateUploadedSqliteSchema = async (sqlitePath: string): Promise<{ tableCount: number; fieldCount: number }> => {
    let db;
    try {
        db = await open({
            filename: sqlitePath,
            driver: sqlite3.Database,
            mode: sqlite3.OPEN_READONLY
        });
        const tablesRow = await db.get<{ cnt: number }>("SELECT COUNT(*) as cnt FROM tables");
        const fieldsRow = await db.get<{ cnt: number }>("SELECT COUNT(*) as cnt FROM tablefields");
        return {
            tableCount: tablesRow?.cnt ?? 0,
            fieldCount: fieldsRow?.cnt ?? 0
        };
    } catch (err: any) {
        throw new Error(
            `The selected file is not a valid NetSuite MCP schema database (expected 'tables' and 'tablefields' tables): ${err?.message || err}`
        );
    } finally {
        if (db) {
            try {
                await db.close();
            } catch {
                // ignore
            }
        }
    }
};

const getEnvironmentDatabaseStatus = async (envNameRaw: string) => {
    const envName = validateEnvNameForFilename(envNameRaw);
    const sqlitePath = getSqliteDbPath(envName);
    const lancePath = getLanceDbPath(envName);

    let sqliteExists = false;
    let sqliteSize = 0;
    let sqliteModifiedAt: number | null = null;
    let sqliteTableCount: number | null = null;
    let sqliteNativeTableCount: number | null = null;
    let sqliteCustomTableCount: number | null = null;

    try {
        const st = await fs.stat(sqlitePath);
        if (st.isFile()) {
            sqliteExists = true;
            sqliteSize = st.size;
            sqliteModifiedAt = st.mtimeMs;
            const counts = await inspectSqliteDatabaseCounts(sqlitePath);
            sqliteTableCount = counts.tableCount;
            sqliteNativeTableCount = counts.nativeTableCount;
            sqliteCustomTableCount = counts.customTableCount;
        }
    } catch {
        sqliteExists = false;
    }

    const { exists: lanceExists, modifiedAt: lanceModifiedAt } = await getLanceDbModifiedAt(lancePath);

    const rebuildState = getRebuildState(envName) || null;

    return {
        environment: envName,
        sqlitePath,
        lancePath,
        sqliteExists,
        sqliteSize,
        sqliteModifiedAt,
        sqliteTableCount,
        sqliteNativeTableCount,
        sqliteCustomTableCount,
        lanceExists,
        lanceModifiedAt,
        rebuildState
    };
};

const tryListenOnPort = (httpServer: http.Server, port: number): Promise<number> => {
    return new Promise((resolve, reject) => {
        const onError = (err: any) => {
            httpServer.removeListener("listening", onListening);
            reject(err);
        };
        const onListening = () => {
            httpServer.removeListener("error", onError);
            const addr = httpServer.address();
            if (addr && typeof addr === "object") {
                resolve(addr.port);
            } else {
                reject(new Error("Failed to bind local settings server port"));
            }
        };
        httpServer.once("error", onError);
        httpServer.once("listening", onListening);
        httpServer.listen(port, "127.0.0.1");
    });
};

const bindSettingsHttpServer = async (httpServer: http.Server, preferredPort: number): Promise<number> => {
    const candidatePorts = Array.from(new Set([DEFAULT_SETTINGS_PORT, preferredPort, 0]));
    let lastError: any = null;
    for (const candidate of candidatePorts) {
        try {
            return await tryListenOnPort(httpServer, candidate);
        } catch (err: any) {
            lastError = err;
        }
    }
    throw lastError || new Error("Failed to bind local settings server port");
};

const extraCallbackServersByPort = new Map<number, http.Server>();

const stopActiveSettingsServers = async (): Promise<void> => {
    for (const [, srv] of extraCallbackServersByPort.entries()) {
        try {
            srv.close();
        } catch {}
    }
    extraCallbackServersByPort.clear();

    for (const client of Array.from(sseClients)) {
        try {
            client.end();
        } catch {}
    }
    sseClients.clear();

    if (activeInstance) {
        const srv = activeInstance.server;
        activeInstance = null;
        await new Promise<void>((resolve) => {
            try {
                srv.close(() => resolve());
                setTimeout(resolve, 150);
            } catch {
                resolve();
            }
        });
    }
};

const requestOtherInstanceToReleasePort = async (port: number, token: string): Promise<boolean> => {
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 500);
        const res = await fetch(
            `http://127.0.0.1:${port}/api/release-port?token=${encodeURIComponent(token)}`,
            {
                method: "POST",
                signal: controller.signal
            }
        );
        clearTimeout(timeout);
        if (res.ok) {
            await new Promise((r) => setTimeout(r, 120));
            return true;
        }
        return false;
    } catch {
        return false;
    }
};

const isPortAlreadyServingSettings = async (port: number, token: string): Promise<boolean> => {
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 400);
        const res = await fetch(
            `http://127.0.0.1:${port}/api/ping?token=${encodeURIComponent(token)}`,
            {
                method: "GET",
                signal: controller.signal
            }
        );
        clearTimeout(timeout);
        return res.ok;
    } catch {
        return false;
    }
};

const handleOAuth2CallbackHttp = async (parsedUrl: URL, res: http.ServerResponse): Promise<void> => {
    const code = parsedUrl.searchParams.get("code");
    const state = parsedUrl.searchParams.get("state");
    const error = parsedUrl.searchParams.get("error");
    const errorDescription = parsedUrl.searchParams.get("error_description");

    try {
        const { environment: authedEnv } = await handleAuthCodeCallback({
            code,
            state,
            error,
            errorDescription
        });

        broadcastSseEvent({
            type: "oauth2-updated",
            environment: authedEnv,
            success: true,
            timestamp: Date.now()
        });
        void notifySettingsClientsOfConfigChange();

        const html = renderOAuthCallbackHtml({
            success: true,
            environment: authedEnv,
            message: `Successfully authenticated with NetSuite and saved OAuth 2.0 access and refresh tokens for '${authedEnv}'.`
        });
        res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store"
        });
        res.end(html);
    } catch (cbErr: any) {
        const errMsg = cbErr?.message || "Failed to complete NetSuite OAuth 2.0 authorization.";
        broadcastSseEvent({
            type: "oauth2-updated",
            success: false,
            error: errMsg,
            timestamp: Date.now()
        });
        const html = renderOAuthCallbackHtml({
            success: false,
            message: errMsg
        });
        res.writeHead(400, {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store"
        });
        res.end(html);
    }
};

const ensureOAuthCallbackListenerForRedirectUri = async (redirectUri: string): Promise<void> => {
    try {
        const parsed = new URL(redirectUri);
        if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
            return;
        }
        const targetPort = parsed.port ? parseInt(parsed.port, 10) : 80;
        if (!targetPort || targetPort <= 0 || targetPort >= 65536) {
            return;
        }
        if (activeInstance && activeInstance.port === targetPort) {
            return;
        }
        if (extraCallbackServersByPort.has(targetPort)) {
            return;
        }

        const persisted = await readPersistedSession();
        if (persisted?.token) {
            await requestOtherInstanceToReleasePort(targetPort, persisted.token);
        }

        const cbServer = http.createServer(async (req, res) => {
            try {
                const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
                if (req.method === "GET" && reqUrl.pathname === parsed.pathname) {
                    await handleOAuth2CallbackHttp(reqUrl, res);
                    return;
                }
                sendJson(res, 404, { success: false, error: "Not found" });
            } catch (err: any) {
                sendJson(res, 500, { success: false, error: err?.message || "Internal server error" });
            }
        });

        await tryListenOnPort(cbServer, targetPort);
        cbServer.unref();
        extraCallbackServersByPort.set(targetPort, cbServer);
    } catch {
        // If port is already bound by another MCP instance, that instance will handle /oauth2/callback via .oauth2-pending.json
    }
};

const ensureSettingsServerRunning = async (
    mcpServer: Server,
    getToolsRegistry: () => ToolDefinition[],
    reclaimDefaultPort = false
): Promise<SettingsServerInstance> => {
    const persisted = await readPersistedSession();
    const token = persisted?.token || crypto.randomBytes(24).toString("hex");
    const preferredPort = DEFAULT_SETTINGS_PORT;

    if (activeInstance) {
        if (!reclaimDefaultPort || activeInstance.port === DEFAULT_SETTINGS_PORT) {
            return activeInstance;
        }
        // Try to move this active instance from an ephemeral port onto DEFAULT_SETTINGS_PORT
        const released = await requestOtherInstanceToReleasePort(DEFAULT_SETTINGS_PORT, token);
        if (released) {
            await stopActiveSettingsServers();
        } else {
            return activeInstance;
        }
    } else if (reclaimDefaultPort) {
        await requestOtherInstanceToReleasePort(DEFAULT_SETTINGS_PORT, token);
    }

    const httpServer = http.createServer(async (req, res) => {
        try {
            const parsedUrl = new URL(req.url || "/", "http://127.0.0.1");

            // Handle OAuth 2.0 Authorization Code Redirect Callback (authenticated via OAuth `state` parameter)
            if (req.method === "GET" && parsedUrl.pathname === "/oauth2/callback") {
                await handleOAuth2CallbackHttp(parsedUrl, res);
                return;
            }

            const reqToken = parsedUrl.searchParams.get("token");

            if (reqToken !== token) {
                sendJson(res, 403, { success: false, error: "Forbidden: Invalid or missing session token." });
                return;
            }

            if (req.method === "GET" && parsedUrl.pathname === "/") {
                const html = renderSettingsHtml(token);
                res.writeHead(200, {
                    "Content-Type": "text/html; charset=utf-8",
                    "Cache-Control": "no-store"
                });
                res.end(html);
                return;
            }

            if (req.method === "GET" && parsedUrl.pathname === "/api/ping") {
                const [configVersion, activeState] = await Promise.all([
                    computeConfigVersionHash(),
                    getActiveStateOrNull().catch(() => ({ environment: null, profile: DEFAULT_PROFILE_NAME, lastProfileByEnvironment: {} }))
                ]);
                sendJson(res, 200, {
                    success: true,
                    pid: process.pid,
                    configVersion,
                    activeEnvironment: activeState.environment,
                    activeProfile: activeState.profile,
                    lastProfileByEnvironment: activeState.lastProfileByEnvironment,
                    timestamp: Date.now()
                });
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/release-port") {
                sendJson(res, 200, { success: true, releasedPid: process.pid });
                setTimeout(() => {
                    void stopActiveSettingsServers();
                }, 20);
                return;
            }

            if (req.method === "GET" && parsedUrl.pathname === "/api/events") {
                res.writeHead(200, {
                    "Content-Type": "text/event-stream; charset=utf-8",
                    "Cache-Control": "no-cache, no-transform",
                    "Connection": "keep-alive"
                });
                const [configVersion, activeState] = await Promise.all([
                    computeConfigVersionHash(),
                    getActiveStateOrNull().catch(() => ({ environment: null, profile: DEFAULT_PROFILE_NAME, lastProfileByEnvironment: {} }))
                ]);
                res.write(
                    `data: ${JSON.stringify({
                        type: "connected",
                        pid: process.pid,
                        configVersion,
                        activeEnvironment: activeState.environment,
                        activeProfile: activeState.profile,
                        lastProfileByEnvironment: activeState.lastProfileByEnvironment,
                        timestamp: Date.now()
                    })}\n\n`
                );
                sseClients.add(res);
                req.on("close", () => {
                    sseClients.delete(res);
                });
                return;
            }

            if (req.method === "GET" && parsedUrl.pathname === "/api/settings") {
                const [activeState, environments, appConfig, configVersion, expectedRestletVersion] = await Promise.all([
                    getActiveStateOrNull().catch(() => ({ environment: null, profile: DEFAULT_PROFILE_NAME, lastProfileByEnvironment: {} })),
                    getAllEnvironmentsOrEmpty().catch(() => ({})),
                    getAppConfigOrEmpty().catch(() => ({})),
                    computeConfigVersionHash(),
                    getExpectedRestletVersion()
                ]);

                const oauth2StatusByEnv: Record<string, OAuth2EnvironmentStatus> = {};
                await Promise.all(
                    Object.entries(environments).map(async ([envName, envCfg]) => {
                        oauth2StatusByEnv[envName] = await getOAuth2EnvironmentStatus(envName, envCfg);
                    })
                );

                const tools = getToolsRegistry()
                    .filter(t => !t.meta.alwaysAvailable && t.name !== "netsuite_manage_toolsets")
                    .map(t => ({
                        name: t.name,
                        description: t.description,
                        isDestructive: Boolean(t.meta.isDestructive),
                        requiresSdf: Boolean(t.meta.requiresSdf),
                        category: t.meta.category || TOOL_CATEGORY_BY_NAME[t.name] || "other"
                    }));

                sendJson(res, 200, {
                    configDir: MCP_DIR,
                    configVersion,
                    expectedRestletVersion,
                    activeEnvironment: activeState.environment,
                    activeProfile: activeState.profile,
                    lastProfileByEnvironment: activeState.lastProfileByEnvironment,
                    environments,
                    oauth2StatusByEnv,
                    defaultOAuth2RedirectUri: `http://127.0.0.1:${DEFAULT_SETTINGS_PORT}/oauth2/callback`,
                    appConfig,
                    schema: {
                        environmentCredentialFields: ENVIRONMENT_CREDENTIAL_FIELDS,
                        globalSections: getGlobalSectionsSchema(),
                        toolCategories: TOOL_CATEGORIES,
                        profilePresets: PROFILE_PRESETS,
                        defaultEnabledCategories: DEFAULT_ENABLED_CATEGORIES,
                        defaultDisabledTools: DEFAULT_DISABLED_TOOLS,
                        tools
                    }
                });
                return;
            }

            if (req.method === "GET" && parsedUrl.pathname === "/api/oauth2/status") {
                const envParam = parsedUrl.searchParams.get("env") || "";
                let envName: string;
                try {
                    envName = validateEnvNameForFilename(envParam);
                } catch (err: any) {
                    sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name" });
                    return;
                }
                const allEnvs = await getAllEnvironmentsOrEmpty();
                const status = await getOAuth2EnvironmentStatus(envName, allEnvs[envName]);
                sendJson(res, 200, {
                    success: true,
                    environment: envName,
                    status
                });
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/oauth2/generate-m2m-cert") {
                const envParam = parsedUrl.searchParams.get("env") || "";
                let envName: string;
                try {
                    envName = validateEnvNameForFilename(envParam);
                } catch (err: any) {
                    sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name" });
                    return;
                }

                try {
                    const { privateKeyPath, certificatePath, metadata } =
                        await createAndSaveM2MKeyPairForEnvironment(envName);

                    // If environment is already saved in env.json, persist privateKeyPath automatically
                    const allEnvs = await getAllEnvironmentsOrEmpty();
                    if (allEnvs[envName]) {
                        allEnvs[envName].privateKeyPath = privateKeyPath;
                        await saveAllEnvironments(allEnvs);
                    }

                    const status = await getOAuth2EnvironmentStatus(
                        envName,
                        allEnvs[envName] || { authType: "oauth2_m2m", privateKeyPath }
                    );

                    sendJson(res, 200, {
                        success: true,
                        environment: envName,
                        privateKeyPath,
                        certificatePath,
                        metadata,
                        status,
                        message: `Generated RSA-3072 keypair and X.509 certificate for '${envName}'. Private key saved with restricted (0600) permissions.`
                    });
                } catch (err: any) {
                    sendJson(res, 400, {
                        success: false,
                        error: err?.message || "Failed to generate M2M keypair and certificate."
                    });
                }
                return;
            }

            if (req.method === "GET" && parsedUrl.pathname === "/api/oauth2/download-m2m-cert") {
                const envParam = parsedUrl.searchParams.get("env") || "";
                let envName: string;
                try {
                    envName = validateEnvNameForFilename(envParam);
                } catch (err: any) {
                    sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name" });
                    return;
                }

                const certPath = getManagedCertificatePath(envName);
                try {
                    const certContent = await fs.readFile(certPath, "utf-8");
                    const safeFileName = `${envName.replace(/[^a-zA-Z0-9._-]/g, "_")}_m2m_cert.pem`;
                    res.writeHead(200, {
                        "Content-Type": "application/x-pem-file; charset=utf-8",
                        "Content-Disposition": `attachment; filename="${safeFileName}"`,
                        "Cache-Control": "no-store"
                    });
                    res.end(certContent);
                } catch {
                    sendJson(res, 404, {
                        success: false,
                        error: `Public certificate file not found for '${envName}'. Click 'Generate Keypair & Download Certificate' first.`
                    });
                }
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/oauth2/upload-m2m-key") {
                const envParam = parsedUrl.searchParams.get("env") || "";
                let envName: string;
                try {
                    envName = validateEnvNameForFilename(envParam);
                } catch (err: any) {
                    sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name" });
                    return;
                }

                try {
                    const rawBody = await readRequestBody(req);
                    const parsed = JSON.parse(rawBody);
                    const pemContent = typeof parsed?.privateKeyPem === "string" ? parsed.privateKeyPem : "";
                    if (!pemContent.trim()) {
                        sendJson(res, 400, { success: false, error: "Private key PEM content cannot be empty." });
                        return;
                    }

                    const { privateKeyPath, metadata } = await saveUploadedM2MPrivateKeyForEnvironment(
                        envName,
                        pemContent
                    );

                    const allEnvs = await getAllEnvironmentsOrEmpty();
                    if (allEnvs[envName]) {
                        allEnvs[envName].privateKeyPath = privateKeyPath;
                        await saveAllEnvironments(allEnvs);
                    }

                    const status = await getOAuth2EnvironmentStatus(
                        envName,
                        allEnvs[envName] || { authType: "oauth2_m2m", privateKeyPath }
                    );

                    sendJson(res, 200, {
                        success: true,
                        environment: envName,
                        privateKeyPath,
                        metadata,
                        status,
                        message: `Validated and saved private key for '${envName}' to ${privateKeyPath} (0600 permissions).`
                    });
                } catch (err: any) {
                    sendJson(res, 400, {
                        success: false,
                        error: err?.message || "Failed to validate or save private key."
                    });
                }
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/oauth2/start-browser-auth") {
                try {
                    const rawBody = await readRequestBody(req);
                    const parsed = JSON.parse(rawBody);
                    const envName = validateEnvNameForFilename(String(parsed?.environment || ""));
                    const cfg = parsed?.config || {};

                    const accountId = String(cfg.accountId || "").trim();
                    const clientId = resolveBrowserClientId(cfg);
                    const clientSecret = typeof cfg.clientSecret === "string" ? cfg.clientSecret.trim() : undefined;
                    const defaultRedirect = `http://127.0.0.1:${DEFAULT_SETTINGS_PORT}/oauth2/callback`;
                    const redirectUri = typeof cfg.redirectUri === "string" && cfg.redirectUri.trim() !== ""
                        ? cfg.redirectUri.trim()
                        : defaultRedirect;

                    if (!accountId || !clientId) {
                        sendJson(res, 400, {
                            success: false,
                            error: "Please enter both 'Account ID' and 'OAuth 2.0 Browser Client ID' before starting browser authorization."
                        });
                        return;
                    }

                    await ensureOAuthCallbackListenerForRedirectUri(redirectUri);

                    const { authorizeUrl, state } = startAuthCodeFlow({
                        environment: envName,
                        accountId,
                        clientId,
                        clientSecret,
                        redirectUri
                    });

                    sendJson(res, 200, {
                        success: true,
                        environment: envName,
                        authorizeUrl,
                        redirectUri,
                        state
                    });
                } catch (err: any) {
                    sendJson(res, 400, {
                        success: false,
                        error: err?.message || "Failed to start OAuth 2.0 browser flow."
                    });
                }
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/oauth2/revoke") {
                const envParam = parsedUrl.searchParams.get("env") || "";
                const authTypeParam = parsedUrl.searchParams.get("authType");
                let envName: string;
                try {
                    envName = validateEnvNameForFilename(envParam);
                } catch (err: any) {
                    sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name" });
                    return;
                }

                const targetSlot =
                    authTypeParam === "oauth2_m2m" || authTypeParam === "oauth2_auth_code"
                        ? authTypeParam
                        : "oauth2_auth_code";
                await deleteStoredTokenForEnvironment(envName, targetSlot);
                const allEnvs = await getAllEnvironmentsOrEmpty();
                const status = await getOAuth2EnvironmentStatus(envName, allEnvs[envName]);
                sendJson(res, 200, {
                    success: true,
                    environment: envName,
                    status,
                    message: `Cleared cached OAuth 2.0 tokens for '${envName}'.`
                });
                return;
            }

            if (req.method === "GET" && parsedUrl.pathname === "/api/db-status") {
                const envParam = parsedUrl.searchParams.get("env") || "";
                try {
                    const status = await getEnvironmentDatabaseStatus(envParam);
                    sendJson(res, 200, { success: true, ...status });
                } catch (err: any) {
                    sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name" });
                }
                return;
            }

            if (req.method === "GET" && parsedUrl.pathname === "/api/download-companion-file") {
                const fileParam = (parsedUrl.searchParams.get("file") || "").trim();
                const companionSpec = ALLOWED_COMPANION_FILES[fileParam];
                if (!companionSpec) {
                    sendJson(res, 400, {
                        success: false,
                        error: `Invalid companion file '${fileParam}'. Allowed files: ${Object.keys(ALLOWED_COMPANION_FILES).join(", ")}`
                    });
                    return;
                }

                const companionPath = path.join(COMPANION_SCRIPTS_DIR, companionSpec.fileName);
                try {
                    const st = await fs.stat(companionPath);
                    if (!st.isFile()) {
                        sendJson(res, 404, {
                            success: false,
                            error: `Companion file '${companionSpec.fileName}' not found.`
                        });
                        return;
                    }

                    res.writeHead(200, {
                        "Content-Type": companionSpec.contentType,
                        "Content-Disposition": `attachment; filename="${companionSpec.fileName}"`,
                        "Content-Length": String(st.size),
                        "Cache-Control": "no-store"
                    });

                    const stream = createReadStream(companionPath);
                    stream.on("error", () => {
                        if (!res.headersSent) {
                            sendJson(res, 500, {
                                success: false,
                                error: `Failed to read companion file '${companionSpec.fileName}'.`
                            });
                        } else {
                            res.destroy();
                        }
                    });
                    stream.pipe(res);
                } catch {
                    sendJson(res, 404, {
                        success: false,
                        error: `Companion file '${companionSpec.fileName}' not found at ${companionPath}.`
                    });
                }
                return;
            }

            if (req.method === "GET" && parsedUrl.pathname === "/api/download-sqlite") {
                const envParam = parsedUrl.searchParams.get("env") || "";
                let envName: string;
                try {
                    envName = validateEnvNameForFilename(envParam);
                } catch (err: any) {
                    sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name" });
                    return;
                }

                const sqlitePath = getSqliteDbPath(envName);
                try {
                    const st = await fs.stat(sqlitePath);
                    if (!st.isFile()) {
                        sendJson(res, 404, { success: false, error: `Schema database '${envName}.db' not found.` });
                        return;
                    }

                    const safeFilename = `${envName}.db`.replace(/"/g, "_");
                    res.writeHead(200, {
                        "Content-Type": "application/x-sqlite3",
                        "Content-Disposition": `attachment; filename="${safeFilename}"`,
                        "Content-Length": String(st.size),
                        "Cache-Control": "no-store"
                    });

                    const stream = createReadStream(sqlitePath);
                    stream.on("error", () => {
                        if (!res.headersSent) {
                            sendJson(res, 500, { success: false, error: "Failed to read SQLite database file." });
                        } else {
                            res.destroy();
                        }
                    });
                    stream.pipe(res);
                } catch {
                    sendJson(res, 404, { success: false, error: `Schema database '${envName}.db' not found.` });
                }
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/upload-sqlite") {
                const envParam = parsedUrl.searchParams.get("env") || "";
                let envName: string;
                try {
                    envName = validateEnvNameForFilename(envParam);
                } catch (err: any) {
                    sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name" });
                    return;
                }

                const existingJob = getRebuildState(envName);
                if (existingJob && existingJob.status === "in_progress") {
                    sendJson(res, 409, {
                        success: false,
                        error: `Cannot replace '${envName}.db' while a vector database rebuild is in progress.`
                    });
                    return;
                }

                const buffer = await readRequestBuffer(req);
                if (buffer.length < 100) {
                    sendJson(res, 400, { success: false, error: "Uploaded file is empty or too small to be a SQLite database." });
                    return;
                }

                const headerStr = buffer.subarray(0, 16).toString("utf-8");
                if (!headerStr.startsWith("SQLite format 3")) {
                    sendJson(res, 400, {
                        success: false,
                        error: "The selected file does not appear to be a valid SQLite 3 database."
                    });
                    return;
                }

                await fs.mkdir(MCP_DIR, { recursive: true });
                const tempPath = path.join(MCP_DIR, `.upload_${envName}_${Date.now()}.db.tmp`);
                const targetPath = getSqliteDbPath(envName);

                try {
                    await fs.writeFile(tempPath, buffer);
                    const { tableCount, fieldCount } = await validateUploadedSqliteSchema(tempPath);
                    await renameWithWindowsRetry(tempPath, targetPath, true);

                    const status = await getEnvironmentDatabaseStatus(envName);
                    sendJson(res, 200, {
                        success: true,
                        message: `Saved schema database to ${targetPath} (${tableCount} tables, ${fieldCount} fields).`,
                        tableCount,
                        fieldCount,
                        ...status
                    });
                } catch (err: any) {
                    try {
                        await fs.unlink(tempPath);
                    } catch {
                        // ignore
                    }
                    sendJson(res, 400, {
                        success: false,
                        error: err?.message || "Failed to validate or save SQLite database."
                    });
                }
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/rebuild-vector-db") {
                const envParam = parsedUrl.searchParams.get("env") || "";
                let envName: string;
                try {
                    envName = validateEnvNameForFilename(envParam);
                } catch (err: any) {
                    sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name" });
                    return;
                }

                const existingJob = getRebuildState(envName);
                if (existingJob && existingJob.status === "in_progress") {
                    sendJson(res, 200, {
                        success: true,
                        alreadyRunning: true,
                        rebuildState: existingJob
                    });
                    return;
                }

                const sqlitePath = getSqliteDbPath(envName);
                const lancePath = getLanceDbPath(envName);

                try {
                    await fs.access(sqlitePath);
                } catch {
                    sendJson(res, 400, {
                        success: false,
                        error: `Schema database '${envName}.db' not found. Please upload the SQLite database first.`
                    });
                    return;
                }

                const jobState = startBackgroundRebuild(envName, sqlitePath, lancePath);
                sendJson(res, 200, {
                    success: true,
                    rebuildState: jobState
                });
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/update-custom-records") {
                const envParam = parsedUrl.searchParams.get("env") || "";
                let envName: string;
                try {
                    envName = validateEnvNameForFilename(envParam);
                } catch (err: any) {
                    sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name" });
                    return;
                }

                const existingJob = getRebuildState(envName);
                if (existingJob && existingJob.status === "in_progress") {
                    sendJson(res, 409, {
                        success: false,
                        error: `Cannot update custom records in '${envName}.db' while a vector database rebuild is in progress.`
                    });
                    return;
                }

                const sqlitePath = getSqliteDbPath(envName);
                try {
                    await fs.access(sqlitePath);
                } catch {
                    sendJson(res, 400, {
                        success: false,
                        error: `Schema database '${envName}.db' not found. Please load the base SQLite database first.`
                    });
                    return;
                }

                let cfg: Record<string, any> | undefined;
                try {
                    const rawBody = await readRequestBody(req);
                    if (rawBody && rawBody.trim() !== "") {
                        const parsed = JSON.parse(rawBody);
                        if (parsed?.config && typeof parsed.config === "object") {
                            cfg = parsed.config;
                        }
                    }
                } catch {
                    // Fall back to saved credentials in env.json
                }

                if (!cfg) {
                    const allEnvs = await getAllEnvironmentsOrEmpty();
                    cfg = allEnvs[envName];
                }

                if (!cfg || typeof cfg !== "object") {
                    sendJson(res, 400, {
                        success: false,
                        error: `Missing NetSuite credentials for environment '${envName}'.`
                    });
                    return;
                }

                const validation = await validateEnvironmentCredentials(envName, cfg);
                if (!validation.valid) {
                    sendJson(res, 400, {
                        success: false,
                        error: validation.errorMessage || `Missing required credential fields for '${envName}'.`
                    });
                    return;
                }

                try {
                    const stats = await syncCustomSchemaInSqlite(sqlitePath, { ...cfg, _envName: envName });
                    const status = await getEnvironmentDatabaseStatus(envName);
                    sendJson(res, 200, {
                        success: true,
                        stats,
                        message: `Synced ${stats.total} custom record(s) (${stats.updated} updated, ${stats.added} added, ${stats.removed} removed) and ${stats.nativeCustomFieldsSynced} custom field(s) across ${stats.nativeTablesUpdated} native table(s) in '${envName}.db'.`,
                        ...status
                    });
                } catch (err: any) {
                    sendJson(res, 400, {
                        success: false,
                        error: err?.message || "Failed to update custom records and fields in SQLite database."
                    });
                }
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/active-environment") {
                const rawBody = await readRequestBody(req);
                const payload = JSON.parse(rawBody);
                const targetActive =
                    typeof payload?.activeEnvironment === "string" && payload.activeEnvironment.trim() !== ""
                        ? payload.activeEnvironment.trim()
                        : null;
                const targetProfile =
                    typeof payload?.activeProfile === "string" && payload.activeProfile.trim() !== ""
                        ? payload.activeProfile.trim()
                        : null;

                await setOrClearActiveEnvironment(targetActive, targetProfile);
                const [configVersion, updatedState] = await Promise.all([
                    computeConfigVersionHash(),
                    getActiveStateOrNull().catch(() => ({
                        environment: targetActive,
                        profile: targetProfile || DEFAULT_PROFILE_NAME,
                        lastProfileByEnvironment: {}
                    }))
                ]);

                try {
                    await mcpServer.sendToolListChanged();
                } catch (notifyErr: any) {
                    console.error(`Warning: Failed to send tool list changed notification: ${notifyErr?.message || notifyErr}`);
                }
                void notifySettingsClientsOfConfigChange();

                sendJson(res, 200, {
                    success: true,
                    activeEnvironment: updatedState.environment,
                    activeProfile: updatedState.profile,
                    lastProfileByEnvironment: updatedState.lastProfileByEnvironment,
                    configVersion
                });
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/rename-environment") {
                const rawBody = await readRequestBody(req);
                const payload = JSON.parse(rawBody);
                const rawFrom = typeof payload?.from === "string" ? payload.from : "";
                const rawTo = typeof payload?.to === "string" ? payload.to : "";

                let fromName: string;
                let toName: string;
                try {
                    fromName = validateEnvNameForFilename(rawFrom);
                    toName = validateEnvNameForFilename(rawTo);
                } catch (err: any) {
                    sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name." });
                    return;
                }

                if (fromName === toName) {
                    sendJson(res, 400, { success: false, error: "New environment name is identical to the current name." });
                    return;
                }

                const existingJob = getRebuildState(fromName);
                if (existingJob && existingJob.status === "in_progress") {
                    sendJson(res, 409, {
                        success: false,
                        error: `Cannot rename '${fromName}' while a vector database rebuild is in progress.`
                    });
                    return;
                }

                const allEnvs = await getAllEnvironmentsOrEmpty();
                if (allEnvs[toName]) {
                    sendJson(res, 409, {
                        success: false,
                        error: `An environment named '${toName}' already exists.`
                    });
                    return;
                }

                let targetConfig: EnvironmentConfig | undefined = allEnvs[fromName];
                const reorderedEnvs: Record<string, EnvironmentConfig> = {};
                let wasPersistedInEnvJson = false;

                for (const [k, v] of Object.entries(allEnvs)) {
                    if (k === fromName) {
                        wasPersistedInEnvJson = true;
                        reorderedEnvs[toName] = v;
                        targetConfig = v;
                    } else {
                        reorderedEnvs[k] = v;
                    }
                }

                await migrateEnvironmentArtifacts(fromName, toName, targetConfig);

                if (wasPersistedInEnvJson) {
                    await saveAllEnvironments(reorderedEnvs);
                }

                const activeState = await getActiveStateOrNull();
                let activeEnv = activeState.environment;
                if (activeEnv === fromName) {
                    activeEnv = toName;
                }
                await setOrClearActiveEnvironment(activeEnv, activeState.profile, {
                    renamedEnvironments: [{ from: fromName, to: toName }]
                });
                const updatedActiveState = await getActiveStateOrNull();

                const [configVersion, oauth2Status, dbStatus] = await Promise.all([
                    computeConfigVersionHash(),
                    getOAuth2EnvironmentStatus(toName, targetConfig),
                    getEnvironmentDatabaseStatus(toName)
                ]);

                void notifySettingsClientsOfConfigChange();

                sendJson(res, 200, {
                    success: true,
                    from: fromName,
                    to: toName,
                    wasPersistedInEnvJson,
                    privateKeyPath: targetConfig?.privateKeyPath,
                    activeEnvironment: updatedActiveState.environment,
                    activeProfile: updatedActiveState.profile,
                    lastProfileByEnvironment: updatedActiveState.lastProfileByEnvironment,
                    configVersion,
                    oauth2Status,
                    dbStatus,
                    message: `Renamed environment '${fromName}' to '${toName}' and migrated linked schema databases, OAuth 2.0 tokens, and key files.`
                });
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/settings") {
                const rawBody = await readRequestBody(req);
                const payload = JSON.parse(rawBody);

                if (!payload || typeof payload !== "object") {
                    sendJson(res, 400, { success: false, error: "Invalid JSON payload." });
                    return;
                }

                const rawEnvs = payload.environments;
                if (!rawEnvs || typeof rawEnvs !== "object" || Array.isArray(rawEnvs)) {
                    sendJson(res, 400, { success: false, error: "'environments' must be a JSON object." });
                    return;
                }

                const cleanedEnvironments: Record<string, EnvironmentConfig> = {};
                for (const [envNameRaw, envVal] of Object.entries(rawEnvs)) {
                    let envName: string;
                    try {
                        envName = validateEnvNameForFilename(envNameRaw);
                    } catch (err: any) {
                        sendJson(res, 400, { success: false, error: err?.message || "Invalid environment name." });
                        return;
                    }

                    if (!envVal || typeof envVal !== "object" || Array.isArray(envVal)) {
                        sendJson(res, 400, { success: false, error: `Invalid configuration for environment '${envName}'.` });
                        return;
                    }
                    const cfg = { ...(envVal as Record<string, any>) };

                    // Trim string credential fields
                    for (const field of ENVIRONMENT_CREDENTIAL_FIELDS) {
                        if (typeof cfg[field.key] === "string") {
                            cfg[field.key] = cfg[field.key].trim();
                        }
                    }

                    cleanedEnvironments[envName] = normalizeEnvironmentConfig(cfg);
                }

                // Handle environment renames for existing .db and .lance files if provided
                if (Array.isArray(payload.renamedEnvironments)) {
                    for (const renameEntry of payload.renamedEnvironments) {
                        const fromName = typeof renameEntry?.from === "string" ? renameEntry.from.trim() : "";
                        const toName = typeof renameEntry?.to === "string" ? renameEntry.to.trim() : "";
                        if (!fromName || !toName || fromName === toName) continue;
                        try {
                            validateEnvNameForFilename(fromName);
                            validateEnvNameForFilename(toName);
                            await migrateEnvironmentArtifacts(fromName, toName, cleanedEnvironments[toName]);
                        } catch {
                            // Ignore rename errors for invalid names
                        }
                    }
                }

                let targetActive: string | null =
                    typeof payload.activeEnvironment === "string" && payload.activeEnvironment.trim() !== ""
                        ? payload.activeEnvironment.trim()
                        : null;

                if (targetActive && !cleanedEnvironments[targetActive]) {
                    targetActive = null;
                }

                let targetProfile: string =
                    typeof payload.activeProfile === "string" && payload.activeProfile.trim() !== ""
                        ? payload.activeProfile.trim()
                        : DEFAULT_PROFILE_NAME;

                if (targetActive && cleanedEnvironments[targetActive]?.profiles && !cleanedEnvironments[targetActive].profiles![targetProfile]) {
                    targetProfile = DEFAULT_PROFILE_NAME;
                }

                const appConfig =
                    payload.appConfig && typeof payload.appConfig === "object" && !Array.isArray(payload.appConfig)
                        ? payload.appConfig
                        : {};

                const lastProfileOverrides =
                    payload.lastProfileByEnvironment &&
                    typeof payload.lastProfileByEnvironment === "object" &&
                    !Array.isArray(payload.lastProfileByEnvironment)
                        ? (payload.lastProfileByEnvironment as Record<string, string>)
                        : undefined;
                const renamedEnvironments = Array.isArray(payload.renamedEnvironments)
                    ? payload.renamedEnvironments
                    : undefined;

                await saveAllEnvironments(cleanedEnvironments);
                await setOrClearActiveEnvironment(targetActive, targetProfile, {
                    lastProfileOverrides,
                    renamedEnvironments,
                    validEnvironments: cleanedEnvironments
                });
                await saveAppConfig(appConfig);
                if (targetActive && cleanedEnvironments[targetActive]) {
                    pruneIneligibleSessionOverrides(
                        getToolsRegistry(),
                        cleanedEnvironments[targetActive],
                        targetProfile
                    );
                }
                if (activeInstance) {
                    await writePersistedSession(activeInstance.port, activeInstance.token);
                }
                const [configVersion, updatedState] = await Promise.all([
                    computeConfigVersionHash(),
                    getActiveStateOrNull().catch(() => ({
                        environment: targetActive,
                        profile: targetProfile,
                        lastProfileByEnvironment: {}
                    }))
                ]);

                try {
                    await mcpServer.sendToolListChanged();
                } catch (notifyErr: any) {
                    console.error(`Warning: Failed to send tool list changed notification: ${notifyErr?.message || notifyErr}`);
                }
                void notifySettingsClientsOfConfigChange();

                sendJson(res, 200, {
                    success: true,
                    activeEnvironment: updatedState.environment,
                    activeProfile: updatedState.profile,
                    lastProfileByEnvironment: updatedState.lastProfileByEnvironment,
                    configVersion
                });
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/check-restlet-version") {
                const rawBody = await readRequestBody(req);
                const payload = rawBody && rawBody.trim() !== "" ? JSON.parse(rawBody) : {};
                const envName =
                    typeof payload?.environment === "string" && payload.environment.trim() !== ""
                        ? payload.environment.trim()
                        : parsedUrl.searchParams.get("env") || "default";

                let cfg = payload?.config;
                if (!cfg || typeof cfg !== "object") {
                    const allEnvs = await getAllEnvironmentsOrEmpty();
                    cfg = allEnvs[envName];
                }

                const expectedVersion = await getExpectedRestletVersion();
                if (!cfg || typeof cfg !== "object") {
                    sendJson(res, 200, {
                        success: false,
                        checked: false,
                        upToDate: false,
                        outdated: false,
                        deployedVersion: null,
                        expectedVersion,
                        error: "Missing environment configuration."
                    });
                    return;
                }

                const validation = await validateEnvironmentCredentials(envName, cfg);
                if (!validation.valid) {
                    sendJson(res, 200, {
                        success: false,
                        checked: false,
                        upToDate: false,
                        outdated: false,
                        deployedVersion: null,
                        expectedVersion,
                        error: validation.errorMessage || "Missing required credentials."
                    });
                    return;
                }

                const versionResult = await checkDeployedRestletVersion(envName, cfg);
                sendJson(res, 200, {
                    success: true,
                    environment: envName,
                    ...versionResult
                });
                return;
            }

            if (req.method === "POST" && parsedUrl.pathname === "/api/test-connection") {
                const rawBody = await readRequestBody(req);
                const payload = JSON.parse(rawBody);
                const cfg = payload?.config;
                const envName = typeof payload?.environment === "string" && payload.environment.trim() !== ""
                    ? payload.environment.trim()
                    : "test";

                if (!cfg || typeof cfg !== "object") {
                    sendJson(res, 400, { success: false, error: "Missing environment configuration object." });
                    return;
                }

                const validation = await validateEnvironmentCredentials(envName, cfg);
                if (!validation.valid) {
                    sendJson(res, 400, {
                        success: false,
                        error: validation.errorMessage || `Missing required credential fields: ${validation.missingFields.join(", ")}`
                    });
                    return;
                }

                try {
                    const start = Date.now();
                    const [response, restletVersion] = await Promise.all([
                        callNetsuiteRestletWithCredentials(
                            cfg,
                            {
                                action: "RUN_SUITE_QL",
                                query: "SELECT 1 AS ping"
                            },
                            envName
                        ),
                        checkDeployedRestletVersion(envName, cfg)
                    ]);
                    const elapsed = Date.now() - start;

                    if (response && response.success === false) {
                        sendJson(res, 200, {
                            success: false,
                            restletVersion,
                            error: `RESTlet responded with an error: ${response.errorMessage || JSON.stringify(response)}`
                        });
                        return;
                    }

                    const status = await getOAuth2EnvironmentStatus(envName, cfg);
                    const authTypeLabel =
                        validation.authType === "oauth2_m2m"
                            ? "OAuth 2.0 M2M"
                            : validation.authType === "oauth2_auth_code"
                                ? "OAuth 2.0 Browser"
                                : "OAuth 1.0a TBA";

                    sendJson(res, 200, {
                        success: true,
                        status,
                        restletVersion,
                        message: `Successfully connected to NetSuite account '${cfg.accountId}' via ${authTypeLabel} and verified MCP RESTlet (${elapsed}ms).`
                    });
                } catch (connErr: any) {
                    const status = await getOAuth2EnvironmentStatus(envName, cfg).catch(() => undefined);
                    sendJson(res, 200, {
                        success: false,
                        status,
                        error: connErr?.message || String(connErr)
                    });
                }
                return;
            }

            sendJson(res, 404, { success: false, error: "Not found" });
        } catch (err: any) {
            sendJson(res, 500, { success: false, error: err?.message || "Internal server error" });
        }
    });

    const port = await bindSettingsHttpServer(httpServer, preferredPort);
    // Unref so the HTTP server never prevents the MCP process from exiting cleanly when stdio closes
    httpServer.unref();

    const url = `http://127.0.0.1:${port}/?token=${token}`;
    const instance: SettingsServerInstance = {
        server: httpServer,
        port,
        token,
        url
    };
    activeInstance = instance;
    await writePersistedSession(port, token);

    return instance;
};

/**
 * Automatically resumes the settings HTTP server on MCP startup if a previous settings session file exists.
 * This ensures that an already-open browser tab continues working seamlessly across MCP restarts.
 */
export const resumeSettingsServerIfPersisted = async (
    mcpServer: Server,
    getToolsRegistry: () => ToolDefinition[]
): Promise<void> => {
    const persisted = await readPersistedSession();
    if (!persisted) {
        return;
    }
    try {
        // If another MCP process is already serving the Settings UI on DEFAULT_SETTINGS_PORT,
        // do not spin up a duplicate server on an ephemeral port.
        if (await isPortAlreadyServingSettings(DEFAULT_SETTINGS_PORT, persisted.token)) {
            return;
        }
        await ensureSettingsServerRunning(mcpServer, getToolsRegistry, false);
    } catch (err: any) {
        console.error(`Warning: Could not auto-resume settings server: ${err?.message || err}`);
    }
};

export const startOrGetSettingsServer = async (
    mcpServer: Server,
    getToolsRegistry: () => ToolDefinition[]
): Promise<{ url: string; browserOpened: boolean }> => {
    const instance = await ensureSettingsServerRunning(mcpServer, getToolsRegistry, true);
    const browserOpened = await openUrlInBrowser(instance.url);
    return { url: instance.url, browserOpened };
};

export const runInteractiveBrowserOAuthFlow = async (args: {
    mcpServer: Server;
    getToolsRegistry: () => ToolDefinition[];
    environment: string;
    config: EnvironmentConfig;
    timeoutMs?: number;
}): Promise<{
    authorizeUrl: string;
    redirectUri: string;
    browserOpened: boolean;
    token: StoredOAuth2Token;
}> => {
    await ensureSettingsServerRunning(args.mcpServer, args.getToolsRegistry, true);
    const defaultRedirect = `http://127.0.0.1:${DEFAULT_SETTINGS_PORT}/oauth2/callback`;
    const redirectUri =
        typeof args.config.redirectUri === "string" && args.config.redirectUri.trim() !== ""
            ? args.config.redirectUri.trim()
            : defaultRedirect;

    await ensureOAuthCallbackListenerForRedirectUri(redirectUri);

    const { authorizeUrl, completionPromise } = startAuthCodeFlow({
        environment: args.environment,
        accountId: String(args.config.accountId || ""),
        clientId: resolveBrowserClientId(args.config),
        clientSecret: args.config.clientSecret,
        redirectUri,
        scope: args.config.scope,
        waitForCompletionMs: args.timeoutMs ?? 180_000
    });

    const browserOpened = await openUrlInBrowser(authorizeUrl);
    const token = await completionPromise!;

    return {
        authorizeUrl,
        redirectUri,
        browserOpened,
        token
    };
};
