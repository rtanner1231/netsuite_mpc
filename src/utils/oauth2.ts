import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { MCP_DIR } from "./config.js";

export type AuthType = "tba" | "oauth2_m2m" | "oauth2_auth_code";

export const KEYS_DIR = path.join(MCP_DIR, "keys");
export const TOKENS_PATH = path.join(MCP_DIR, "tokens.json");
export const PENDING_OAUTH_PATH = path.join(MCP_DIR, ".oauth2-pending.json");
export const DEFAULT_OAUTH2_CALLBACK_PORT = 45821;
export const DEFAULT_OAUTH2_REDIRECT_URI = `http://127.0.0.1:${DEFAULT_OAUTH2_CALLBACK_PORT}/oauth2/callback`;
export const DEFAULT_OAUTH2_SCOPE = "restlets rest_webservices";

const appendOAuthErrorReminder = (errMsg: string): string => {
    if (/scope_mismatch|invalid_scope/i.test(errMsg)) {
        return `${errMsg} — Check your NetSuite Integration Record (Setup > Integration > Manage Integrations): under Authentication > OAuth 2.0 > Scope, ensure both 'RESTlets' and 'REST Web Services' are checked and click Save.`;
    }
    if (/access_denied/i.test(errMsg)) {
        return `${errMsg} — Note: NetSuite does not allow the built-in 'Administrator' role to authorize OAuth 2.0 Browser (Authorization Code) applications. On the NetSuite consent screen, click 'Choose another role' at the bottom and select a non-Administrator role that has 'Log in using OAuth 2.0' and 'REST Web Services' permissions.`;
    }
    return errMsg;
};

export interface StoredOAuth2Token {
    authType: "oauth2_m2m" | "oauth2_auth_code";
    accessToken: string;
    refreshToken?: string;
    expiresAt: number; // epoch ms
    refreshExpiresAt?: number; // epoch ms (NetSuite refresh tokens last 7 days)
    scope?: string;
    tokenType?: string;
    updatedAt: number;
    lastError?: string;
}

export interface M2MKeyMetadata {
    hasPrivateKey: boolean;
    hasCertificate: boolean;
    isManagedKey: boolean;
    privateKeyPath: string | null;
    certificatePath: string | null;
    algorithm?: string;
    subject?: string;
    validFrom?: string;
    validTo?: string;
    fingerprintSha256?: string;
}

export interface OAuth2TokenStatusSummary {
    authorized: boolean;
    hasAccessToken: boolean;
    hasRefreshToken: boolean;
    accessTokenExpired: boolean;
    refreshTokenExpired: boolean;
    expiresAt: number | null;
    refreshExpiresAt: number | null;
    updatedAt: number | null;
    lastError: string | null;
}

export interface OAuth2EnvironmentStatus {
    authType: AuthType;
    m2mKey?: M2MKeyMetadata;
    tokenStatus: OAuth2TokenStatusSummary;
    authCodeTokenStatus?: OAuth2TokenStatusSummary;
    m2mTokenStatus?: OAuth2TokenStatusSummary;
}

export const resolveM2MClientId = (cfg?: Record<string, any>): string => {
    if (typeof cfg?.m2mClientId === "string" && cfg.m2mClientId.trim() !== "") {
        return cfg.m2mClientId.trim();
    }
    if (typeof cfg?.clientId === "string" && cfg.clientId.trim() !== "") {
        return cfg.clientId.trim();
    }
    return "";
};

export const resolveBrowserClientId = (cfg?: Record<string, any>): string => {
    if (typeof cfg?.browserClientId === "string" && cfg.browserClientId.trim() !== "") {
        return cfg.browserClientId.trim();
    }
    if (typeof cfg?.clientId === "string" && cfg.clientId.trim() !== "") {
        return cfg.clientId.trim();
    }
    return "";
};

interface PendingAuthCodeFlow {
    state: string;
    environment: string;
    accountId: string;
    clientId: string;
    clientSecret?: string;
    redirectUri: string;
    scope: string;
    codeVerifier: string;
    createdAt: number;
    resolve?: (token: StoredOAuth2Token) => void;
    reject?: (err: Error) => void;
}

const pendingAuthFlowsByState = new Map<string, PendingAuthCodeFlow>();
const tokenRefreshLocks = new Map<string, Promise<string>>();

/**
 * Formats a NetSuite Account ID for URL hostnames (lowercased, underscores replaced with hyphens).
 * Example: "1234567_SB1" -> "1234567-sb1"
 */
export const formatAccountIdForUrl = (accountId: string): string => {
    return String(accountId || "")
        .trim()
        .toLowerCase()
        .replace(/_/g, "-");
};

/**
 * Formats a NetSuite Account ID for OAuth 1.0a realm headers (uppercased, hyphens replaced with underscores).
 * Example: "1234567-sb1" -> "1234567_SB1"
 */
export const formatAccountIdForRealm = (accountId: string): string => {
    return String(accountId || "")
        .trim()
        .toUpperCase()
        .replace(/-/g, "_");
};

export const normalizeAuthType = (rawAuthType: unknown): AuthType => {
    if (rawAuthType === "oauth2_m2m" || rawAuthType === "oauth2_auth_code" || rawAuthType === "tba") {
        return rawAuthType;
    }
    return "tba";
};

const sanitizeEnvNameForKeyFile = (envName: string): string => {
    return envName.trim().replace(/[^a-zA-Z0-9._-]/g, "_");
};

export const getManagedPrivateKeyPath = (envName: string): string => {
    return path.join(KEYS_DIR, `${sanitizeEnvNameForKeyFile(envName)}_m2m_private.pem`);
};

export const getManagedCertificatePath = (envName: string): string => {
    return path.join(KEYS_DIR, `${sanitizeEnvNameForKeyFile(envName)}_m2m_cert.pem`);
};

const ensureKeysDir = async (): Promise<void> => {
    await fs.mkdir(KEYS_DIR, { recursive: true, mode: 0o700 });
    if (process.platform !== "win32") {
        try {
            await fs.chmod(KEYS_DIR, 0o700);
        } catch {
            // Ignore chmod errors on non-POSIX filesystems
        }
    }
};

const writeRestrictedFile = async (filePath: string, content: string): Promise<void> => {
    await fs.mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
    await fs.writeFile(filePath, content, { encoding: "utf-8", mode: 0o600 });
    if (process.platform !== "win32") {
        try {
            await fs.chmod(filePath, 0o600);
        } catch {
            // Ignore chmod errors on non-POSIX filesystems
        }
    }
};

// ============================================================================
// Token Store (tokens.json)
// ============================================================================

export const readAllStoredTokens = async (): Promise<Record<string, StoredOAuth2Token>> => {
    try {
        const raw = await fs.readFile(TOKENS_PATH, "utf-8");
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return parsed as Record<string, StoredOAuth2Token>;
        }
        return {};
    } catch (err: any) {
        if (err?.code === "ENOENT") {
            return {};
        }
        return {};
    }
};

export const saveAllStoredTokens = async (tokens: Record<string, StoredOAuth2Token>): Promise<void> => {
    await writeRestrictedFile(TOKENS_PATH, JSON.stringify(tokens, null, 2) + "\n");
};

const getTokenSlotKey = (envName: string, authType: "oauth2_m2m" | "oauth2_auth_code"): string => {
    return `${envName}:${authType}`;
};

export const getStoredTokenForEnvironment = async (
    envName: string,
    authType?: "oauth2_m2m" | "oauth2_auth_code"
): Promise<StoredOAuth2Token | null> => {
    const all = await readAllStoredTokens();
    if (authType) {
        const slotKey = getTokenSlotKey(envName, authType);
        if (all[slotKey]) {
            return all[slotKey];
        }
        // Fallback to legacy un-suffixed key if its authType matches
        if (all[envName] && all[envName].authType === authType) {
            return all[envName];
        }
        return null;
    }
    return (
        all[getTokenSlotKey(envName, "oauth2_auth_code")] ||
        all[getTokenSlotKey(envName, "oauth2_m2m")] ||
        all[envName] ||
        null
    );
};

export const setStoredTokenForEnvironment = async (
    envName: string,
    token: StoredOAuth2Token
): Promise<void> => {
    const all = await readAllStoredTokens();
    const slotKey = getTokenSlotKey(envName, token.authType);
    all[slotKey] = token;
    if (all[envName] && all[envName].authType === token.authType) {
        delete all[envName];
    }
    await saveAllStoredTokens(all);
};

export const deleteStoredTokenForEnvironment = async (
    envName: string,
    authType?: "oauth2_m2m" | "oauth2_auth_code"
): Promise<void> => {
    const all = await readAllStoredTokens();
    let changed = false;

    if (authType) {
        const slotKey = getTokenSlotKey(envName, authType);
        if (all[slotKey]) {
            delete all[slotKey];
            changed = true;
        }
        if (all[envName] && all[envName].authType === authType) {
            delete all[envName];
            changed = true;
        }
    } else {
        for (const k of [
            envName,
            getTokenSlotKey(envName, "oauth2_auth_code"),
            getTokenSlotKey(envName, "oauth2_m2m")
        ]) {
            if (all[k]) {
                delete all[k];
                changed = true;
            }
        }
    }

    if (changed) {
        await saveAllStoredTokens(all);
    }
};

const arePathsEqual = (pathA: string, pathB: string): boolean => {
    const resolvedA = path.resolve(pathA);
    const resolvedB = path.resolve(pathB);
    return process.platform === "win32"
        ? resolvedA.toLowerCase() === resolvedB.toLowerCase()
        : resolvedA === resolvedB;
};

export const renameEnvironmentOAuth2Artifacts = async (
    fromEnv: string,
    toEnv: string,
    envConfig?: Record<string, any>
): Promise<void> => {
    if (!fromEnv || !toEnv || fromEnv === toEnv) return;

    // 1. Move tokens.json entries
    try {
        const tokens = await readAllStoredTokens();
        let changed = false;
        for (const suffix of ["", ":oauth2_auth_code", ":oauth2_m2m"]) {
            const oldKey = `${fromEnv}${suffix}`;
            const newKey = `${toEnv}${suffix}`;
            if (tokens[oldKey] && !tokens[newKey]) {
                tokens[newKey] = tokens[oldKey];
                delete tokens[oldKey];
                changed = true;
            }
        }
        if (changed) {
            await saveAllStoredTokens(tokens);
        }
    } catch {
        // Ignore token rename errors
    }

    // 2. Move managed keypair files if present
    const oldKeyPath = getManagedPrivateKeyPath(fromEnv);
    const newKeyPath = getManagedPrivateKeyPath(toEnv);
    const oldCertPath = getManagedCertificatePath(fromEnv);
    const newCertPath = getManagedCertificatePath(toEnv);

    try {
        await fs.access(oldKeyPath);
        try {
            await fs.access(newKeyPath);
        } catch {
            await fs.rename(oldKeyPath, newKeyPath);
        }
        if (
            envConfig &&
            typeof envConfig.privateKeyPath === "string" &&
            arePathsEqual(envConfig.privateKeyPath, oldKeyPath)
        ) {
            envConfig.privateKeyPath = newKeyPath;
        }
    } catch {
        // oldKeyPath does not exist
    }

    try {
        await fs.access(oldCertPath);
        try {
            await fs.access(newCertPath);
        } catch {
            await fs.rename(oldCertPath, newCertPath);
        }
    } catch {
        // oldCertPath does not exist
    }
};

// ============================================================================
// Pure-Node ASN.1 DER X.509 v3 Self-Signed Certificate Builder
// ============================================================================

const encodeDerLength = (len: number): Buffer => {
    if (len < 128) {
        return Buffer.from([len]);
    }
    const bytes: number[] = [];
    let temp = len;
    while (temp > 0) {
        bytes.unshift(temp & 0xff);
        temp >>= 8;
    }
    return Buffer.from([0x80 | bytes.length, ...bytes]);
};

const derNode = (tag: number, content: Buffer): Buffer => {
    return Buffer.concat([Buffer.from([tag]), encodeDerLength(content.length), content]);
};

const derSequence = (items: Buffer[]): Buffer => derNode(0x30, Buffer.concat(items));
const derSet = (items: Buffer[]): Buffer => derNode(0x31, Buffer.concat(items));
const derOctetString = (buf: Buffer): Buffer => derNode(0x04, buf);
const derBitString = (buf: Buffer): Buffer => derNode(0x03, Buffer.concat([Buffer.from([0x00]), buf]));
const derNull = (): Buffer => Buffer.from([0x05, 0x00]);
const derExplicit = (contextTag: number, inner: Buffer): Buffer => derNode(0xa0 | contextTag, inner);
const derUtf8String = (str: string): Buffer => derNode(0x0c, Buffer.from(str, "utf-8"));

const derInteger = (rawBytes: Buffer): Buffer => {
    let start = 0;
    while (start < rawBytes.length - 1 && rawBytes[start] === 0 && (rawBytes[start + 1] & 0x80) === 0) {
        start++;
    }
    let slice = rawBytes.subarray(start);
    if (slice.length === 0) {
        slice = Buffer.from([0]);
    } else if ((slice[0] & 0x80) !== 0) {
        slice = Buffer.concat([Buffer.from([0x00]), slice]);
    }
    return derNode(0x02, slice);
};

const derOid = (oidStr: string): Buffer => {
    const parts = oidStr.split(".").map((n) => parseInt(n, 10));
    const bytes: number[] = [40 * parts[0] + parts[1]];
    for (let i = 2; i < parts.length; i++) {
        let val = parts[i];
        if (val === 0) {
            bytes.push(0);
            continue;
        }
        const sub: number[] = [];
        while (val > 0) {
            sub.unshift(val & 0x7f);
            val = Math.floor(val / 128);
        }
        for (let j = 0; j < sub.length - 1; j++) {
            sub[j] |= 0x80;
        }
        bytes.push(...sub);
    }
    return derNode(0x06, Buffer.from(bytes));
};

const formatUtcTime = (date: Date): Buffer => {
    const yy = String(date.getUTCFullYear() % 100).padStart(2, "0");
    const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(date.getUTCDate()).padStart(2, "0");
    const hh = String(date.getUTCHours()).padStart(2, "0");
    const min = String(date.getUTCMinutes()).padStart(2, "0");
    const ss = String(date.getUTCSeconds()).padStart(2, "0");
    return derNode(0x17, Buffer.from(`${yy}${mm}${dd}${hh}${min}${ss}Z`, "ascii"));
};

const buildDistinguishedName = (commonName: string, orgName = "NetSuite MCP"): Buffer => {
    const cnAttr = derSequence([derOid("2.5.4.3"), derUtf8String(commonName)]);
    const orgAttr = derSequence([derOid("2.5.4.10"), derUtf8String(orgName)]);
    return derSequence([derSet([orgAttr]), derSet([cnAttr])]);
};

const derToPem = (der: Buffer, label: string): string => {
    const b64 = der.toString("base64");
    const lines = b64.match(/.{1,64}/g) || [];
    return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----\n`;
};

/**
 * Generates an RSA-3072 keypair and a self-signed X.509 v3 certificate valid for 725 days
 * (NetSuite M2M allows a maximum certificate validity of 2 years / 730 days).
 */
export const generateSelfSignedM2MKeyPair = (
    envName: string
): { privateKeyPem: string; certificatePem: string } => {
    const { publicKey: spkiDer, privateKey: privateKeyPem } = crypto.generateKeyPairSync("rsa", {
        modulusLength: 3072,
        publicKeyEncoding: { type: "spki", format: "der" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" }
    });

    // sha256WithRSAEncryption (1.2.840.113549.1.1.11)
    const signatureAlgId = derSequence([derOid("1.2.840.113549.1.1.11"), derNull()]);

    const serialBytes = crypto.randomBytes(16);
    serialBytes[0] &= 0x7f; // ensure positive integer
    if (serialBytes[0] === 0) serialBytes[0] = 1;

    // Backdate notBefore by 5 minutes to prevent clock-skew rejection; valid for 725 days (< 2 years max)
    const notBefore = new Date(Date.now() - 5 * 60 * 1000);
    const notAfter = new Date(Date.now() + 725 * 24 * 60 * 60 * 1000);

    const safeCommonName = `NetSuite MCP M2M (${envName})`.slice(0, 64);
    const nameDer = buildDistinguishedName(safeCommonName);

    // X.509 v3 extensions: BasicConstraints (cA=FALSE) & KeyUsage (digitalSignature)
    const basicConstraintsExt = derSequence([
        derOid("2.5.29.19"),
        derOctetString(derSequence([]))
    ]);
    // KeyUsage: digitalSignature (bit 0 -> 7 unused bits, 0x80)
    const keyUsageBitString = derNode(0x03, Buffer.from([0x07, 0x80]));
    const keyUsageExt = derSequence([
        derOid("2.5.29.15"),
        derOctetString(keyUsageBitString)
    ]);
    const extensions = derExplicit(3, derSequence([basicConstraintsExt, keyUsageExt]));

    const tbsCertificate = derSequence([
        derExplicit(0, derInteger(Buffer.from([0x02]))), // Version 3 (2)
        derInteger(serialBytes),
        signatureAlgId,
        nameDer,
        derSequence([formatUtcTime(notBefore), formatUtcTime(notAfter)]),
        nameDer,
        spkiDer,
        extensions
    ]);

    const signature = crypto.sign("sha256", tbsCertificate, privateKeyPem);
    const certDer = derSequence([tbsCertificate, signatureAlgId, derBitString(signature)]);
    const certificatePem = derToPem(certDer, "CERTIFICATE");

    // Sanity check using Node's native X509Certificate parser
    const x509 = new crypto.X509Certificate(certificatePem);
    if (!x509.verify(crypto.createPublicKey(privateKeyPem))) {
        throw new Error("Generated X.509 certificate failed self-signature verification.");
    }

    return { privateKeyPem, certificatePem };
};

/**
 * Generates and persists an M2M keypair + X.509 certificate for an environment
 * in `~/.config/netsuite_mcp/keys/`.
 */
export const createAndSaveM2MKeyPairForEnvironment = async (
    envName: string
): Promise<{
    privateKeyPath: string;
    certificatePath: string;
    certificatePem: string;
    metadata: M2MKeyMetadata;
}> => {
    await ensureKeysDir();
    const { privateKeyPem, certificatePem } = generateSelfSignedM2MKeyPair(envName);
    const privateKeyPath = getManagedPrivateKeyPath(envName);
    const certificatePath = getManagedCertificatePath(envName);

    await writeRestrictedFile(privateKeyPath, privateKeyPem);
    await writeRestrictedFile(certificatePath, certificatePem);

    // Clear any cached M2M token for this environment since the key changed
    await deleteStoredTokenForEnvironment(envName, "oauth2_m2m");

    const metadata = await inspectM2MKeyMetadata(envName, { privateKeyPath });
    return {
        privateKeyPath,
        certificatePath,
        certificatePem,
        metadata
    };
};

/**
 * Validates and saves a user-supplied private key PEM for an environment into the managed `0600` key file.
 */
export const saveUploadedM2MPrivateKeyForEnvironment = async (
    envName: string,
    privateKeyPemRaw: string
): Promise<{
    privateKeyPath: string;
    metadata: M2MKeyMetadata;
}> => {
    const trimmed = privateKeyPemRaw.trim();
    let keyObj: crypto.KeyObject;
    try {
        keyObj = crypto.createPrivateKey(trimmed);
    } catch (err: any) {
        throw new Error(`Invalid PEM private key: ${err?.message || err}`);
    }

    const keyType = keyObj.asymmetricKeyType;
    if (keyType !== "rsa" && keyType !== "rsa-pss" && keyType !== "ec") {
        throw new Error(`Unsupported private key algorithm '${keyType}'. NetSuite M2M requires an RSA or ECDSA private key.`);
    }

    const normalizedPem = keyObj.export({ type: "pkcs8", format: "pem" }).toString();
    await ensureKeysDir();
    const privateKeyPath = getManagedPrivateKeyPath(envName);
    await writeRestrictedFile(privateKeyPath, normalizedPem);

    // Clear any cached M2M token
    await deleteStoredTokenForEnvironment(envName, "oauth2_m2m");

    const metadata = await inspectM2MKeyMetadata(envName, { privateKeyPath });
    return {
        privateKeyPath,
        metadata
    };
};

/**
 * Resolves the effective private key path for an environment (either `cfg.privateKeyPath` or the managed key path).
 */
export const resolveEffectivePrivateKeyPath = (
    envName: string,
    cfg?: Record<string, any>
): string => {
    if (cfg && typeof cfg.privateKeyPath === "string" && cfg.privateKeyPath.trim() !== "") {
        return cfg.privateKeyPath.trim();
    }
    return getManagedPrivateKeyPath(envName);
};

export const inspectM2MKeyMetadata = async (
    envName: string,
    cfg?: Record<string, any>
): Promise<M2MKeyMetadata> => {
    const managedKeyPath = getManagedPrivateKeyPath(envName);
    const managedCertPath = getManagedCertificatePath(envName);
    const effectiveKeyPath = resolveEffectivePrivateKeyPath(envName, cfg);
    const isManagedKey = arePathsEqual(effectiveKeyPath, managedKeyPath);

    let hasPrivateKey = false;
    let algorithm: string | undefined;

    try {
        const keyPem = await fs.readFile(effectiveKeyPath, "utf-8");
        const keyObj = crypto.createPrivateKey(keyPem);
        hasPrivateKey = true;
        const details = keyObj.asymmetricKeyDetails;
        if (keyObj.asymmetricKeyType === "rsa" || keyObj.asymmetricKeyType === "rsa-pss") {
            algorithm = `RSA-${details?.modulusLength || 3072} (PS256)`;
        } else if (keyObj.asymmetricKeyType === "ec") {
            algorithm = `ECDSA ${details?.namedCurve || "P-256"} (ES256)`;
        } else {
            algorithm = keyObj.asymmetricKeyType;
        }
    } catch {
        hasPrivateKey = false;
    }

    let hasCertificate = false;
    let subject: string | undefined;
    let validFrom: string | undefined;
    let validTo: string | undefined;
    let fingerprintSha256: string | undefined;

    try {
        const certPem = await fs.readFile(managedCertPath, "utf-8");
        const x509 = new crypto.X509Certificate(certPem);
        hasCertificate = true;
        subject = x509.subject.replace(/\n/g, ", ");
        validFrom = x509.validFrom;
        validTo = x509.validTo;
        fingerprintSha256 = x509.fingerprint256;
    } catch {
        hasCertificate = false;
    }

    return {
        hasPrivateKey,
        hasCertificate,
        isManagedKey,
        privateKeyPath: hasPrivateKey ? effectiveKeyPath : (cfg?.privateKeyPath || null),
        certificatePath: hasCertificate ? managedCertPath : null,
        algorithm,
        subject,
        validFrom,
        validTo,
        fingerprintSha256
    };
};

const buildTokenStatusSummary = (
    stored: StoredOAuth2Token | null,
    targetType: "oauth2_m2m" | "oauth2_auth_code"
): OAuth2TokenStatusSummary => {
    const now = Date.now();
    const matches = Boolean(stored && stored.authType === targetType);
    const hasAccessToken = matches && Boolean(stored?.accessToken);
    const hasRefreshToken = matches && Boolean(stored?.refreshToken);
    const accessTokenExpired = hasAccessToken ? (stored!.expiresAt <= now + 30_000) : true;
    const refreshTokenExpired = hasRefreshToken && stored?.refreshExpiresAt
        ? (stored.refreshExpiresAt <= now)
        : false;

    const authorized = targetType === "oauth2_auth_code"
        ? (hasAccessToken && !accessTokenExpired) || (hasRefreshToken && !refreshTokenExpired)
        : (hasAccessToken && !accessTokenExpired);

    return {
        authorized,
        hasAccessToken,
        hasRefreshToken,
        accessTokenExpired,
        refreshTokenExpired,
        expiresAt: matches ? (stored?.expiresAt ?? null) : null,
        refreshExpiresAt: matches ? (stored?.refreshExpiresAt ?? null) : null,
        updatedAt: matches ? (stored?.updatedAt ?? null) : null,
        lastError: matches ? (stored?.lastError ?? null) : null
    };
};

export const getOAuth2EnvironmentStatus = async (
    envName: string,
    cfg?: Record<string, any>
): Promise<OAuth2EnvironmentStatus> => {
    const authType = normalizeAuthType(cfg?.authType);
    const [storedAuthCode, storedM2M, m2mKey] = await Promise.all([
        getStoredTokenForEnvironment(envName, "oauth2_auth_code"),
        getStoredTokenForEnvironment(envName, "oauth2_m2m"),
        inspectM2MKeyMetadata(envName, cfg)
    ]);

    const authCodeTokenStatus = buildTokenStatusSummary(storedAuthCode, "oauth2_auth_code");
    const m2mTokenStatus = buildTokenStatusSummary(storedM2M, "oauth2_m2m");
    const tokenStatus = authType === "oauth2_m2m" ? m2mTokenStatus : authCodeTokenStatus;

    return {
        authType,
        m2mKey,
        tokenStatus,
        authCodeTokenStatus,
        m2mTokenStatus
    };
};

// ============================================================================
// OAuth 2.0 Machine-to-Machine (M2M / Client Credentials) Flow
// ============================================================================

const signM2MJwtAssertion = (args: {
    clientId: string;
    certificateId: string;
    tokenEndpointUrl: string;
    privateKeyPem: string;
    scope?: string[];
}): string => {
    const keyObj = crypto.createPrivateKey(args.privateKeyPem);
    const keyType = keyObj.asymmetricKeyType;

    let alg: "PS256" | "ES256";
    if (keyType === "rsa" || keyType === "rsa-pss") {
        alg = "PS256";
    } else if (keyType === "ec") {
        alg = "ES256";
    } else {
        throw new Error(`Unsupported private key type '${keyType}' for NetSuite M2M JWT assertion.`);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const header = {
        alg,
        typ: "JWT",
        kid: args.certificateId.trim()
    };

    const payload = {
        iss: args.clientId.trim(),
        scope: args.scope && args.scope.length > 0 ? args.scope : ["restlets", "rest_webservices"],
        aud: args.tokenEndpointUrl,
        iat: nowSec - 10,
        exp: nowSec + 3300 // 55 minutes (NetSuite max is 60 minutes)
    };

    const encodedHeader = Buffer.from(JSON.stringify(header), "utf-8").toString("base64url");
    const encodedPayload = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
    const signingInput = `${encodedHeader}.${encodedPayload}`;

    let signatureBuf: Buffer;
    if (alg === "ES256") {
        signatureBuf = crypto.sign("sha256", Buffer.from(signingInput, "utf-8"), {
            key: keyObj,
            dsaEncoding: "ieee-p1363"
        });
    } else {
        signatureBuf = crypto.sign("sha256", Buffer.from(signingInput, "utf-8"), {
            key: keyObj,
            padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
            saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST
        });
    }

    return `${signingInput}.${signatureBuf.toString("base64url")}`;
};

export const acquireM2MAccessToken = async (
    envName: string,
    creds: Record<string, any>,
    forceRefresh = false
): Promise<string> => {
    const accountId = String(creds.accountId || "").trim();
    const clientId = resolveM2MClientId(creds);
    const certificateId = String(creds.certificateId || "").trim();

    if (!accountId || !clientId || !certificateId) {
        throw new Error(
            `Environment '${envName}' is configured for OAuth 2.0 M2M but is missing required fields (accountId, m2mClientId, or certificateId).`
        );
    }

    if (!forceRefresh) {
        const stored = await getStoredTokenForEnvironment(envName, "oauth2_m2m");
        if (
            stored &&
            stored.authType === "oauth2_m2m" &&
            stored.accessToken &&
            stored.expiresAt > Date.now() + 60_000
        ) {
            return stored.accessToken;
        }
    }

    const lockKey = `m2m:${envName}:${clientId}:${certificateId}`;
    const existingLock = tokenRefreshLocks.get(lockKey);
    if (existingLock) {
        return existingLock;
    }

    const refreshPromise = (async () => {
        const keyPath = resolveEffectivePrivateKeyPath(envName, creds);
        let privateKeyPem: string;
        try {
            privateKeyPem = await fs.readFile(keyPath, "utf-8");
        } catch {
            throw new Error(
                `M2M private key file not found for environment '${envName}' at '${keyPath}'. Open the NetSuite MCP Settings UI ('netsuite_open_settings') to generate an M2M keypair or upload your private key.`
            );
        }

        const formattedAccount = formatAccountIdForUrl(accountId);
        const tokenEndpoint = `https://${formattedAccount}.suitetalk.api.netsuite.com/services/rest/auth/oauth2/v1/token`;

        const jwtAssertion = signM2MJwtAssertion({
            clientId,
            certificateId,
            tokenEndpointUrl: tokenEndpoint,
            privateKeyPem
        });

        const formBody = new URLSearchParams({
            grant_type: "client_credentials",
            client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
            client_assertion: jwtAssertion
        });

        const response = await fetch(tokenEndpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json"
            },
            body: formBody.toString()
        });

        const rawText = await response.text();
        let data: any;
        try {
            data = JSON.parse(rawText);
        } catch {
            data = { error: rawText };
        }

        if (!response.ok || !data?.access_token) {
            const errDetail = appendOAuthErrorReminder(
                String(data?.error_description || data?.error || rawText || `HTTP ${response.status}`)
            );
            throw new Error(
                `NetSuite OAuth 2.0 M2M token request failed (${response.status}): ${errDetail}`
            );
        }

        const expiresInSec = Number(data.expires_in) || 3600;
        const storedToken: StoredOAuth2Token = {
            authType: "oauth2_m2m",
            accessToken: String(data.access_token),
            expiresAt: Date.now() + expiresInSec * 1000,
            tokenType: data.token_type ? String(data.token_type) : "Bearer",
            scope: data.scope ? String(data.scope) : DEFAULT_OAUTH2_SCOPE,
            updatedAt: Date.now()
        };

        await setStoredTokenForEnvironment(envName, storedToken);
        return storedToken.accessToken;
    })();

    tokenRefreshLocks.set(lockKey, refreshPromise);
    try {
        return await refreshPromise;
    } finally {
        tokenRefreshLocks.delete(lockKey);
    }
};

// ============================================================================
// OAuth 2.0 Browser (Authorization Code + PKCE) Flow
// ============================================================================

type PersistedPendingFlowData = Omit<PendingAuthCodeFlow, "resolve" | "reject">;

const readPersistedPendingFlows = async (): Promise<Record<string, PersistedPendingFlowData>> => {
    try {
        const raw = await fs.readFile(PENDING_OAUTH_PATH, "utf-8");
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return parsed as Record<string, PersistedPendingFlowData>;
        }
        return {};
    } catch {
        return {};
    }
};

const savePersistedPendingFlows = async (flows: Record<string, PersistedPendingFlowData>): Promise<void> => {
    try {
        await writeRestrictedFile(PENDING_OAUTH_PATH, JSON.stringify(flows, null, 2) + "\n");
    } catch {
        // Ignore non-fatal persistence errors
    }
};

const persistPendingFlow = async (flow: PendingAuthCodeFlow): Promise<void> => {
    const all = await readPersistedPendingFlows();
    const now = Date.now();
    for (const [k, v] of Object.entries(all)) {
        if (!v || now - (v.createdAt || 0) > 15 * 60 * 1000) {
            delete all[k];
        }
    }
    const { resolve: _res, reject: _rej, ...serializable } = flow;
    all[flow.state] = serializable;
    await savePersistedPendingFlows(all);
};

const consumePersistedPendingFlow = async (state: string): Promise<PersistedPendingFlowData | null> => {
    const all = await readPersistedPendingFlows();
    const found = all[state] || null;
    if (found) {
        delete all[state];
        await savePersistedPendingFlows(all);
    }
    return found;
};

export const buildAuthCodeExpiredMessage = (envName: string, reason?: string): string => {
    const prefix = reason
        ? `OAuth 2.0 authentication for environment '${envName}' failed (${reason}).`
        : `OAuth 2.0 authentication for environment '${envName}' has expired or has not been authorized yet.`;
    return `${prefix} Please ask the user if they would like you to run the 'netsuite_authenticate' tool now to sign in via their browser, or they can re-authorize from the Settings UI via 'netsuite_open_settings'.`;
};

export const startAuthCodeFlow = (args: {
    environment: string;
    accountId: string;
    clientId: string;
    clientSecret?: string;
    redirectUri?: string;
    scope?: string;
    waitForCompletionMs?: number;
}): {
    authorizeUrl: string;
    state: string;
    redirectUri: string;
    completionPromise?: Promise<StoredOAuth2Token>;
} => {
    const environment = args.environment.trim();
    const accountId = args.accountId.trim();
    const clientId = args.clientId.trim();
    const clientSecret = typeof args.clientSecret === "string" && args.clientSecret.trim() !== ""
        ? args.clientSecret.trim()
        : undefined;
    const redirectUri = (args.redirectUri && args.redirectUri.trim() !== "")
        ? args.redirectUri.trim()
        : DEFAULT_OAUTH2_REDIRECT_URI;
    const scope = (args.scope && args.scope.trim() !== "")
        ? args.scope.trim()
        : DEFAULT_OAUTH2_SCOPE;

    if (!accountId || !clientId) {
        throw new Error(`Missing required OAuth 2.0 fields (accountId, clientId) for environment '${environment}'.`);
    }

    // Prune stale pending flows older than 15 minutes
    const now = Date.now();
    for (const [st, flow] of pendingAuthFlowsByState.entries()) {
        if (now - flow.createdAt > 15 * 60 * 1000) {
            pendingAuthFlowsByState.delete(st);
        }
    }

    const state = crypto.randomBytes(24).toString("base64url");
    const codeVerifier = crypto.randomBytes(48).toString("base64url");
    const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");

    const formattedAccount = formatAccountIdForUrl(accountId);
    const authorizeEndpoint = `https://${formattedAccount}.app.netsuite.com/app/login/oauth2/authorize.nl`;

    const params = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: redirectUri,
        scope,
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256"
    });

    const authorizeUrl = `${authorizeEndpoint}?${params.toString()}`;

    const pendingFlow: PendingAuthCodeFlow = {
        state,
        environment,
        accountId,
        clientId,
        clientSecret,
        redirectUri,
        scope,
        codeVerifier,
        createdAt: now
    };

    let completionPromise: Promise<StoredOAuth2Token> | undefined;
    if (args.waitForCompletionMs && args.waitForCompletionMs > 0) {
        completionPromise = new Promise<StoredOAuth2Token>((resolve, reject) => {
            let settled = false;
            const pollTimer = setInterval(async () => {
                if (settled) return;
                try {
                    const stored = await getStoredTokenForEnvironment(environment, "oauth2_auth_code");
                    if (
                        stored &&
                        stored.authType === "oauth2_auth_code" &&
                        stored.accessToken &&
                        stored.updatedAt >= now
                    ) {
                        settled = true;
                        clearInterval(pollTimer);
                        clearTimeout(timer);
                        pendingAuthFlowsByState.delete(state);
                        resolve(stored);
                    }
                } catch {
                    // ignore poll errors
                }
            }, 1500);
            pollTimer.unref?.();

            const timer = setTimeout(() => {
                if (settled) return;
                settled = true;
                clearInterval(pollTimer);
                pendingAuthFlowsByState.delete(state);
                reject(
                    new Error(
                        `Timed out waiting for browser authorization for environment '${environment}'. You can complete the sign-in in your browser or re-run 'netsuite_authenticate'.`
                    )
                );
            }, args.waitForCompletionMs);

            pendingFlow.resolve = (tok) => {
                if (settled) return;
                settled = true;
                clearInterval(pollTimer);
                clearTimeout(timer);
                resolve(tok);
            };
            pendingFlow.reject = (err) => {
                if (settled) return;
                settled = true;
                clearInterval(pollTimer);
                clearTimeout(timer);
                reject(err);
            };
        });
    }

    pendingAuthFlowsByState.set(state, pendingFlow);
    void persistPendingFlow(pendingFlow);

    return {
        authorizeUrl,
        state,
        redirectUri,
        completionPromise
    };
};

export const handleAuthCodeCallback = async (params: {
    code?: string | null;
    state?: string | null;
    error?: string | null;
    errorDescription?: string | null;
}): Promise<{
    environment: string;
    token: StoredOAuth2Token;
}> => {
    const state = (params.state || "").trim();
    let flow: PendingAuthCodeFlow | undefined = state ? pendingAuthFlowsByState.get(state) : undefined;
    if (state) {
        pendingAuthFlowsByState.delete(state);
        const persisted = await consumePersistedPendingFlow(state);
        if (!flow && persisted) {
            flow = persisted;
        }
    }

    if (params.error) {
        const rawErrMsg = params.errorDescription
            ? `${params.error}: ${params.errorDescription}`
            : params.error;
        const errMsg = appendOAuthErrorReminder(rawErrMsg);
        const err = new Error(`NetSuite authorization was denied or failed: ${errMsg}`);
        if (flow?.reject) flow.reject(err);
        throw err;
    }

    if (!state || !flow) {
        throw new Error("Invalid or expired OAuth 2.0 state parameter. Please start the authorization flow again.");
    }

    const code = (params.code || "").trim();
    if (!code) {
        const err = new Error("Missing authorization code in NetSuite OAuth 2.0 callback.");
        if (flow.reject) flow.reject(err);
        throw err;
    }

    try {
        const formattedAccount = formatAccountIdForUrl(flow.accountId);
        const tokenEndpoint = `https://${formattedAccount}.suitetalk.api.netsuite.com/services/rest/auth/oauth2/v1/token`;

        const headers: Record<string, string> = {
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json"
        };

        const bodyParams: Record<string, string> = {
            grant_type: "authorization_code",
            code,
            redirect_uri: flow.redirectUri,
            code_verifier: flow.codeVerifier
        };

        if (flow.clientSecret) {
            const basic = Buffer.from(`${flow.clientId}:${flow.clientSecret}`, "utf-8").toString("base64");
            headers["Authorization"] = `Basic ${basic}`;
        } else {
            bodyParams["client_id"] = flow.clientId;
        }

        const response = await fetch(tokenEndpoint, {
            method: "POST",
            headers,
            body: new URLSearchParams(bodyParams).toString()
        });

        const rawText = await response.text();
        let data: any;
        try {
            data = JSON.parse(rawText);
        } catch {
            data = { error: rawText };
        }

        if (!response.ok || !data?.access_token) {
            const detail = appendOAuthErrorReminder(
                String(data?.error_description || data?.error || rawText || `HTTP ${response.status}`)
            );
            throw new Error(`Failed to exchange authorization code for tokens (${response.status}): ${detail}`);
        }

        const now = Date.now();
        const expiresInSec = Number(data.expires_in) || 3600;
        // NetSuite OAuth 2.0 refresh tokens are valid for 7 days (604,800 seconds)
        const refreshExpiresAt = data.refresh_token ? now + 7 * 24 * 60 * 60 * 1000 : undefined;

        const storedToken: StoredOAuth2Token = {
            authType: "oauth2_auth_code",
            accessToken: String(data.access_token),
            refreshToken: data.refresh_token ? String(data.refresh_token) : undefined,
            expiresAt: now + expiresInSec * 1000,
            refreshExpiresAt,
            scope: data.scope ? String(data.scope) : flow.scope,
            tokenType: data.token_type ? String(data.token_type) : "Bearer",
            updatedAt: now
        };

        await setStoredTokenForEnvironment(flow.environment, storedToken);

        if (flow.resolve) {
            flow.resolve(storedToken);
        }

        return {
            environment: flow.environment,
            token: storedToken
        };
    } catch (err: any) {
        if (flow.reject) {
            flow.reject(err instanceof Error ? err : new Error(String(err)));
        }
        throw err;
    }
};

export const acquireAuthCodeAccessToken = async (
    envName: string,
    creds: Record<string, any>,
    forceRefresh = false
): Promise<string> => {
    const accountId = String(creds.accountId || "").trim();
    const clientId = resolveBrowserClientId(creds);
    const clientSecret = typeof creds.clientSecret === "string" && creds.clientSecret.trim() !== ""
        ? creds.clientSecret.trim()
        : undefined;

    if (!accountId || !clientId) {
        throw new Error(
            `Environment '${envName}' is configured for OAuth 2.0 Browser Authentication but is missing accountId or browserClientId.`
        );
    }

    const stored = await getStoredTokenForEnvironment(envName, "oauth2_auth_code");
    if (!stored || stored.authType !== "oauth2_auth_code") {
        throw new Error(buildAuthCodeExpiredMessage(envName, "not yet authorized"));
    }

    if (!forceRefresh && stored.accessToken && stored.expiresAt > Date.now() + 60_000) {
        return stored.accessToken;
    }

    if (!stored.refreshToken) {
        throw new Error(buildAuthCodeExpiredMessage(envName, "access token expired and no refresh token is available"));
    }

    const lockKey = `auth_code:${envName}:${clientId}`;
    const existingLock = tokenRefreshLocks.get(lockKey);
    if (existingLock) {
        return existingLock;
    }

    const refreshPromise = (async () => {
        const formattedAccount = formatAccountIdForUrl(accountId);
        const tokenEndpoint = `https://${formattedAccount}.suitetalk.api.netsuite.com/services/rest/auth/oauth2/v1/token`;

        const headers: Record<string, string> = {
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json"
        };

        const bodyParams: Record<string, string> = {
            grant_type: "refresh_token",
            refresh_token: stored.refreshToken!
        };

        if (clientSecret) {
            const basic = Buffer.from(`${clientId}:${clientSecret}`, "utf-8").toString("base64");
            headers["Authorization"] = `Basic ${basic}`;
        } else {
            bodyParams["client_id"] = clientId;
        }

        const response = await fetch(tokenEndpoint, {
            method: "POST",
            headers,
            body: new URLSearchParams(bodyParams).toString()
        });

        const rawText = await response.text();
        let data: any;
        try {
            data = JSON.parse(rawText);
        } catch {
            data = { error: rawText };
        }

        if (!response.ok || !data?.access_token) {
            const detail = data?.error_description || data?.error || rawText || `HTTP ${response.status}`;
            // Mark token as expired in storage so UI reflects status accurately
            await setStoredTokenForEnvironment(envName, {
                ...stored,
                accessToken: "",
                expiresAt: 0,
                lastError: `Refresh token expired or rejected (${detail})`,
                updatedAt: Date.now()
            });
            throw new Error(buildAuthCodeExpiredMessage(envName, `refresh token expired or rejected: ${detail}`));
        }

        const now = Date.now();
        const expiresInSec = Number(data.expires_in) || 3600;
        const updatedToken: StoredOAuth2Token = {
            authType: "oauth2_auth_code",
            accessToken: String(data.access_token),
            refreshToken: data.refresh_token ? String(data.refresh_token) : stored.refreshToken,
            expiresAt: now + expiresInSec * 1000,
            refreshExpiresAt: data.refresh_token
                ? now + 7 * 24 * 60 * 60 * 1000
                : stored.refreshExpiresAt,
            scope: data.scope ? String(data.scope) : stored.scope,
            tokenType: data.token_type ? String(data.token_type) : "Bearer",
            updatedAt: now
        };

        await setStoredTokenForEnvironment(envName, updatedToken);
        return updatedToken.accessToken;
    })();

    tokenRefreshLocks.set(lockKey, refreshPromise);
    try {
        return await refreshPromise;
    } finally {
        tokenRefreshLocks.delete(lockKey);
    }
};

/**
 * Validates that an environment configuration object has all required fields for its `authType`.
 */
export const validateEnvironmentCredentials = async (
    envName: string,
    cfg: Record<string, any>
): Promise<{ valid: boolean; authType: AuthType; missingFields: string[]; errorMessage?: string }> => {
    const authType = normalizeAuthType(cfg?.authType);
    const baseRequired = ["accountId", "scriptId", "deploymentId"];
    const missing: string[] = [];

    for (const k of baseRequired) {
        if (typeof cfg?.[k] !== "string" || cfg[k].trim() === "") {
            missing.push(k);
        }
    }

    if (authType === "tba") {
        for (const k of ["consumerKey", "consumerSecret", "token", "tokenSecret"]) {
            if (typeof cfg?.[k] !== "string" || cfg[k].trim() === "") {
                missing.push(k);
            }
        }
        if (missing.length > 0) {
            return {
                valid: false,
                authType,
                missingFields: missing,
                errorMessage: `Missing required OAuth 1.0a (TBA) credential fields for '${envName}': ${missing.join(", ")}`
            };
        }
        return { valid: true, authType, missingFields: [] };
    }

    if (authType === "oauth2_m2m") {
        if (!resolveM2MClientId(cfg)) {
            missing.push("m2mClientId");
        }
        if (typeof cfg?.certificateId !== "string" || cfg.certificateId.trim() === "") {
            missing.push("certificateId");
        }
        if (missing.length > 0) {
            return {
                valid: false,
                authType,
                missingFields: missing,
                errorMessage: `Missing required OAuth 2.0 M2M credential fields for '${envName}': ${missing.join(", ")}`
            };
        }
        const keyMeta = await inspectM2MKeyMetadata(envName, cfg);
        if (!keyMeta.hasPrivateKey) {
            return {
                valid: false,
                authType,
                missingFields: ["privateKeyPath"],
                errorMessage: `No M2M private key found for environment '${envName}'. Generate a keypair or upload a private key (.pem) in the Settings UI.`
            };
        }
        return { valid: true, authType, missingFields: [] };
    }

    // oauth2_auth_code
    if (!resolveBrowserClientId(cfg)) {
        missing.push("browserClientId");
    }
    if (missing.length > 0) {
        return {
            valid: false,
            authType,
            missingFields: missing,
            errorMessage: `Missing required OAuth 2.0 Browser credential fields for '${envName}': ${missing.join(", ")}`
        };
    }

    return { valid: true, authType, missingFields: [] };
};
