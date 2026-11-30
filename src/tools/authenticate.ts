import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { ToolDefinition } from "../types/index.js";
import { getEnvironmentConfig } from "../utils/config.js";
import { callNetsuiteRestletWithCredentials } from "../utils/api.js";
import {
    acquireAuthCodeAccessToken,
    acquireM2MAccessToken,
    getOAuth2EnvironmentStatus,
    normalizeAuthType,
    validateEnvironmentCredentials
} from "../utils/oauth2.js";
import { runInteractiveBrowserOAuthFlow } from "../utils/settingsServer.js";
import { toolsRegistry } from "./index.js";

export const authenticateTool: ToolDefinition = {
    name: "netsuite_authenticate",
    description:
        "Authenticates or verifies the NetSuite connection for the active (or specified) environment. For OAuth 2.0 Browser ('oauth2_auth_code') environments, refreshes the token or launches the NetSuite OAuth 2.0 sign-in page in the user's browser and waits for authorization. For OAuth 2.0 Machine-to-Machine ('oauth2_m2m') and OAuth 1.0a ('tba') environments, acquires/verifies credentials and tests the MCP Services RESTlet connection.",
    meta: {
        isDestructive: false,
        requiresSdf: false,
        alwaysAvailable: true
    },
    inputSchema: {
        type: "object",
        properties: {
            environment: {
                type: "string",
                description:
                    "Optional NetSuite environment name from env.json to authenticate (defaults to the currently active environment)."
            },
            forceBrowserSignIn: {
                type: "boolean",
                description:
                    "For OAuth 2.0 Browser ('oauth2_auth_code') environments, set to true to always open the browser sign-in flow even if an unexpired refresh token is cached."
            }
        }
    },
    execute: async (args: any, server: Server) => {
        try {
            const requestedEnv =
                typeof args?.environment === "string" && args.environment.trim() !== ""
                    ? args.environment.trim()
                    : undefined;
            const forceBrowserSignIn = Boolean(args?.forceBrowserSignIn);

            const { environment, config } = await getEnvironmentConfig(requestedEnv);
            const authType = normalizeAuthType(config.authType);

            const validation = await validateEnvironmentCredentials(environment, config);
            if (!validation.valid) {
                return {
                    content: [
                        {
                            type: "text",
                            text: `${validation.errorMessage}\n\nRun 'netsuite_open_settings' to configure credentials for '${environment}'.`
                        }
                    ],
                    isError: true
                };
            }

            const lines: string[] = [];

            if (authType === "oauth2_auth_code") {
                let authorizedViaRefresh = false;

                if (!forceBrowserSignIn) {
                    try {
                        await acquireAuthCodeAccessToken(environment, config, false);
                        authorizedViaRefresh = true;
                    } catch {
                        authorizedViaRefresh = false;
                    }
                }

                if (!authorizedViaRefresh) {
                    const flowResult = await runInteractiveBrowserOAuthFlow({
                        mcpServer: server,
                        getToolsRegistry: () => toolsRegistry,
                        environment,
                        config,
                        timeoutMs: 180_000
                    });

                    lines.push(
                        `✓ Completed OAuth 2.0 Browser sign-in for environment '${environment}' (Account: ${config.accountId}).`
                    );
                    if (!flowResult.browserOpened) {
                        lines.push(`Authorization URL used: ${flowResult.authorizeUrl}`);
                    }
                    lines.push(
                        `Access token expires at: ${new Date(flowResult.token.expiresAt).toLocaleString()}`
                    );
                    if (flowResult.token.refreshExpiresAt) {
                        lines.push(
                            `Refresh token valid until: ${new Date(flowResult.token.refreshExpiresAt).toLocaleString()}`
                        );
                    }
                } else {
                    const status = await getOAuth2EnvironmentStatus(environment, config);
                    lines.push(
                        `✓ OAuth 2.0 Browser session for environment '${environment}' (Account: ${config.accountId}) is active.`
                    );
                    if (status.tokenStatus.expiresAt) {
                        lines.push(
                            `Access token expires at: ${new Date(status.tokenStatus.expiresAt).toLocaleString()}`
                        );
                    }
                    if (status.tokenStatus.refreshExpiresAt) {
                        lines.push(
                            `Refresh token valid until: ${new Date(status.tokenStatus.refreshExpiresAt).toLocaleString()}`
                        );
                    }
                }
            } else if (authType === "oauth2_m2m") {
                await acquireM2MAccessToken(environment, config, true);
                const status = await getOAuth2EnvironmentStatus(environment, config);
                lines.push(
                    `✓ Acquired OAuth 2.0 Machine-to-Machine (M2M) access token for environment '${environment}' (Account: ${config.accountId}).`
                );
                if (status.tokenStatus.expiresAt) {
                    lines.push(
                        `Access token expires at: ${new Date(status.tokenStatus.expiresAt).toLocaleString()}`
                    );
                }
            } else {
                lines.push(
                    `✓ Verified OAuth 1.0a (TBA) configuration for environment '${environment}' (Account: ${config.accountId}).`
                );
            }

            // Ping the RESTlet to verify end-to-end connectivity
            const start = Date.now();
            const response = await callNetsuiteRestletWithCredentials(
                config,
                {
                    action: "RUN_SUITE_QL",
                    query: "SELECT 1 AS ping"
                },
                environment
            );
            const elapsed = Date.now() - start;

            if (response && response.success === false) {
                lines.push(
                    `⚠️ Note: Authentication succeeded, but the MCP Services RESTlet returned an error: ${response.errorMessage || JSON.stringify(response)}`
                );
            } else {
                lines.push(`✓ Verified MCP Services RESTlet connectivity (${elapsed}ms).`);
            }

            return {
                content: [
                    {
                        type: "text",
                        text: lines.join("\n")
                    }
                ]
            };
        } catch (error: any) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Authentication failed: ${error?.message || String(error)}`
                    }
                ],
                isError: true
            };
        }
    }
};
