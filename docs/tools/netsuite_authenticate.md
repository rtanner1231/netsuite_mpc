# Authenticate Environment (`netsuite_authenticate`)

[← Back to Tools Overview](../tools-overview.md)

## Description & Usage

`netsuite_authenticate` authenticates or verifies the NetSuite connection for the active (or specified) environment.

Because this tool is marked `alwaysAvailable: true`, it is accessible at any time regardless of your active profile's category settings. You can invoke it either by asking the AI assistant to call `netsuite_authenticate` or by running the **`/authenticate`** MCP prompt.

### How It Behaves by Authentication Type (`authType`)

1. **OAuth 2.0 — Browser Sign-In (`"oauth2_auth_code"`):**
   - If a valid refresh token is cached in `tokens.json` and `forceBrowserSignIn` is `false`, it refreshes the access token if needed and verifies connectivity with the MCP Services RESTlet.
   - If the environment has not been authorized yet, if the 7-day refresh token has expired, or if `forceBrowserSignIn: true` is passed, it automatically starts the local callback listener (`http://127.0.0.1:45821/oauth2/callback`), opens the NetSuite OAuth 2.0 login and consent page in your default browser with PKCE (`S256`), waits up to 3 minutes for you to click **Allow**, exchanges the authorization code for an access token and 7-day refresh token, saves them to `~/.config/netsuite_mcp/tokens.json` (`0600`), and verifies the RESTlet connection.
2. **OAuth 2.0 — Machine-to-Machine (`"oauth2_m2m"`):**
   - Loads the environment's private key (`.pem`), signs a fresh JWT Bearer assertion (`RS256` or `ES256`) using `clientId` and `certificateId`, exchanges it at NetSuite's OAuth 2.0 token endpoint for a 1-hour Bearer access token, caches it in `tokens.json`, and verifies the RESTlet connection.
3. **OAuth 1.0a — Token-Based Authentication (`"tba"`):**
   - Validates that `accountId`, `scriptId`, `deploymentId`, `consumerKey`, `consumerSecret`, `token`, and `tokenSecret` are present and performs a live `SELECT 1 AS ping` query against the MCP Services RESTlet.

### When to Use It
- **When an OAuth 2.0 Browser refresh token expires:** NetSuite OAuth 2.0 refresh tokens expire after 7 days. When a tool call detects an expired refresh token, its error message instructs the AI assistant to ask you if you would like to run `netsuite_authenticate` to sign back in via your browser.
- **After configuring an environment:** To verify that your OAuth 2.0 M2M certificate, OAuth 2.0 Browser client, or OAuth 1.0a TBA credentials can communicate with your deployed MCP Services RESTlet.

### Input Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `environment` | `string` | No | Optional NetSuite environment name from `env.json` to authenticate. Defaults to the currently active environment in `state.json`. |
| `forceBrowserSignIn` | `boolean` | No | For OAuth 2.0 Browser (`oauth2_auth_code`) environments, set to `true` to always launch the interactive browser login flow even if an unexpired refresh token is cached. |

---

## Complementary Tools

- **[Open Settings (`netsuite_open_settings`)](./netsuite_open_settings.md):** Open the graphical Settings Web UI to configure `authType`, generate M2M keypairs and `.pem` certificates, or click **Authorize in Browser**.
- **[List Environments (`netsuite_list_environments`)](./netsuite_list_environments.md):** Inspect all configured environments and see which authentication type (`OAuth 1.0a TBA`, `OAuth 2.0 M2M`, or `OAuth 2.0 Browser`) each environment uses.
- **[Switch Environment (`netsuite_switch_environment`)](./netsuite_switch_environment.md):** Switch the active environment or tool profile before or after authenticating.

---

## Tool Metadata

| Property | Value |
| :--- | :--- |
| **Tool ID** | `netsuite_authenticate` |
| **Human-Readable Name** | Authenticate Environment |
| **Category** | Environment, Profile & Toolset Management |
| **Destructive (`isDestructive`)** | `false` |
| **Requires SDF (`requiresSdf`)** | `false` |
| **Always Available (`alwaysAvailable`)** | `true` |
| **MCP Prompt** | `/authenticate` (*"Authenticate NetSuite Environment"*) |

---

## Inner Workings

1. **PKCE Challenge & Callback Listener (`oauth2_auth_code`):**
   - Calls `ensureSettingsServerRunning` so the local loopback HTTP server (`127.0.0.1:45821`) is listening for `/oauth2/callback`.
   - Generates a cryptographic `state` token (24 random bytes, base64url) and a PKCE `code_verifier` (48 random bytes, base64url) with a SHA-256 `code_challenge` (`code_challenge_method=S256`).
   - Launches `https://<accountId>.app.netsuite.com/app/login/oauth2/authorize.nl` in the user's default browser.
   - When NetSuite redirects to `/oauth2/callback?code=...&state=...`, the server validates `state`, exchanges `code` + `code_verifier` via `POST https://<accountId>.suitetalk.api.netsuite.com/services/rest/auth/oauth2/v1/token`, stores the tokens in `tokens.json` with `0600` permissions, and notifies any open Settings UI tabs via Server-Sent Events (SSE).
2. **JWT Bearer Assertion (`oauth2_m2m`):**
   - Reads the environment's private key from `~/.config/netsuite_mcp/keys/<Environment>_m2m_private.pem` (or custom `privateKeyPath`), signs a JWT assertion with `kid: certificateId` and `iss: clientId`, posts `grant_type=client_credentials` with `client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer`, caches the resulting 1-hour Bearer token in `tokens.json`, and tests the RESTlet.
