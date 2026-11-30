import fs from "fs/promises";
import crypto from "crypto";
import OAuth from "oauth-1.0a";
import { getActiveEnvironment, ENV_PATH } from "./config.js";
import {
    acquireAuthCodeAccessToken,
    acquireM2MAccessToken,
    formatAccountIdForRealm,
    formatAccountIdForUrl,
    normalizeAuthType
} from "./oauth2.js";

const buildAuthHeaders = async (
    url: string,
    method: string,
    creds: Record<string, any>,
    envName: string,
    forceRefresh = false
): Promise<Record<string, string>> => {
    const authType = normalizeAuthType(creds.authType);

    if (authType === "oauth2_m2m") {
        const accessToken = await acquireM2MAccessToken(envName, creds, forceRefresh);
        return {
            Authorization: `Bearer ${accessToken}`
        };
    }

    if (authType === "oauth2_auth_code") {
        const accessToken = await acquireAuthCodeAccessToken(envName, creds, forceRefresh);
        return {
            Authorization: `Bearer ${accessToken}`
        };
    }

    return generateOAuth1Headers(url, method, creds);
};

export const callNetsuiteRestletWithCredentials = async (
    creds: Record<string, any>,
    payload: Record<string, any>,
    environmentName?: string
): Promise<any> => {
    const envName =
        environmentName ||
        (typeof creds._envName === "string" && creds._envName.trim() !== ""
            ? creds._envName.trim()
            : await getActiveEnvironment().catch(() => "default"));

    const formattedAccountId = formatAccountIdForUrl(String(creds.accountId || ""));
    const url = `https://${formattedAccountId}.restlets.api.netsuite.com/app/site/hosting/restlet.nl?script=${creds.scriptId}&deploy=${creds.deploymentId}`;
    const authType = normalizeAuthType(creds.authType);

    const executeRequest = async (forceRefresh: boolean) => {
        const headers = await buildAuthHeaders(url, "POST", creds, envName, forceRefresh);
        headers["Content-Type"] = "application/json";

        return await fetch(url, {
            method: "POST",
            headers,
            body: JSON.stringify(payload)
        });
    };

    let response = await executeRequest(false);

    // If an OAuth 2.0 bearer token was revoked early on NetSuite's side, force-refresh once and retry
    if (response.status === 401 && (authType === "oauth2_m2m" || authType === "oauth2_auth_code")) {
        response = await executeRequest(true);
    }

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`NetSuite RESTlet HTTP Error ${response.status}: ${errorText}`);
    }

    return await response.json();
};

export const callNetsuiteRestlet = async (payload: Record<string, any>): Promise<any> => {
    const { environment, creds } = await getCredentialsWithEnvironment();
    return callNetsuiteRestletWithCredentials(creds, payload, environment);
};

async function getCredentialsWithEnvironment(): Promise<{
    environment: string;
    creds: Record<string, any>;
}> {
    const environment = await getActiveEnvironment();

    let envData: Record<string, any>;
    try {
        const envFile = await fs.readFile(ENV_PATH, "utf-8");
        envData = JSON.parse(envFile);
    } catch (error: any) {
        throw new Error(`Failed to read env.json at ${ENV_PATH}: ${error.message}`);
    }

    const creds = envData[environment];
    if (!creds) {
        throw new Error(`Credentials for environment '${environment}' not found in env.json`);
    }

    return { environment, creds };
}

function generateOAuth1Headers(url: string, method: string, creds: Record<string, any>): Record<string, string> {
    const oauth = new OAuth({
        consumer: { key: creds.consumerKey, secret: creds.consumerSecret },
        signature_method: "HMAC-SHA256",
        hash_function(base_string, key) {
            return crypto.createHmac("sha256", key).update(base_string).digest("base64");
        },
        realm: formatAccountIdForRealm(String(creds.accountId || ""))
    });

    const requestData = { url, method };
    const token = { key: creds.token, secret: creds.tokenSecret };

    return oauth.toHeader(oauth.authorize(requestData, token)) as unknown as Record<string, string>;
}

export const fetchNetsuiteMetadata = async (tableid: string): Promise<string> => {
    const { environment, creds } = await getCredentialsWithEnvironment();
    const formattedAccountId = formatAccountIdForUrl(String(creds.accountId || ""));
    const url = `https://${formattedAccountId}.suitetalk.api.netsuite.com/services/rest/record/v1/metadata-catalog?select=${tableid}`;
    const authType = normalizeAuthType(creds.authType);

    const executeRequest = async (forceRefresh: boolean) => {
        const headers = await buildAuthHeaders(url, "GET", creds, environment, forceRefresh);
        headers["Accept"] = "application/swagger+json";

        return await fetch(url, {
            method: "GET",
            headers
        });
    };

    let response = await executeRequest(false);

    if (response.status === 401 && (authType === "oauth2_m2m" || authType === "oauth2_auth_code")) {
        response = await executeRequest(true);
    }

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`NetSuite Metadata HTTP Error ${response.status}: ${errorText}`);
    }

    return await response.text();
};
