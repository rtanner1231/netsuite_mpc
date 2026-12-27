# NetSuite Backend & Schema Setup Guide

To use `@rtanner1231/netsuite-dev-mcp`, your NetSuite environment needs four things:
1. **NetSuite Authentication** — Choose **one** of the three supported authentication methods per environment:
   - **OAuth 2.0 — Browser Sign-In (Authorization Code + PKCE)**
   - **OAuth 2.0 — Machine-to-Machine (M2M / Client Credentials)**
   - **OAuth 1.0a — Token-Based Authentication (TBA)**
2. **The MCP Services RESTlet ([`netsuitescripts/rl_mcp_services.js`](../netsuitescripts/rl_mcp_services.js))** deployed in NetSuite.
3. **SuiteCloud CLI Authentication (`sdfId`)** *(optional — required only for SDF and File Cabinet upload/object deployment tools)*.
4. **A Local SQLite Schema Database (`.db`)** generated using **[`netsuitescripts/MCPSchemaLoad.html`](../netsuitescripts/MCPSchemaLoad.html)**.

---

## Where to Find the Companion NetSuite Files

The two companion files are bundled directly inside the `@rtanner1231/netsuite-dev-mcp` package under the `netsuitescripts/` directory:
- **[`netsuitescripts/rl_mcp_services.js`](../netsuitescripts/rl_mcp_services.js)** — The SuiteScript 2.1 RESTlet backend.
- **[`netsuitescripts/MCPSchemaLoad.html`](../netsuitescripts/MCPSchemaLoad.html)** — The browser-based schema extraction utility.

### How to Download the Files
1. **Directly from the Settings Web UI (`/open-settings` > `Resources` tab) — Recommended:**
   - Once the MCP server is running in your AI client (even via `npx -y @rtanner1231/netsuite-dev-mcp`), invoke the **`/open-settings`** prompt (or [`netsuite_open_settings`](./tools/netsuite_open_settings.md)) to open the local Settings page in your browser.
   - Switch to the **Resources** tab at the top of the page and click **Download `rl_mcp_services.js`** and **Download `MCPSchemaLoad.html`**.
   - Because these files are served directly from your running MCP server package, they are **guaranteed to match the exact version** of `@rtanner1231/netsuite-dev-mcp` you are running.
2. **Relative Repository / Package Links:**
   - If you are viewing these docs inside a tagged GitHub release, a cloned repository, or the NPM package browser, click the relative links above (`../netsuitescripts/rl_mcp_services.js` and `../netsuitescripts/MCPSchemaLoad.html`) to view or save the files for that exact version.

---

## 1. Enable Required Features in NetSuite (One-Time Account Prerequisite)

Before setting up authentication or deploying the RESTlet, a NetSuite Administrator must ensure the required SuiteCloud features are enabled:

1. Log in to NetSuite as an **Administrator**.
2. In the top navigation bar, go to **Setup > Company > Enable Features**.
3. Click the **SuiteCloud** subtab.
4. Under **SuiteScript**:
   - Check **Client SuiteScript** (accept the SuiteCloud Terms of Service if prompted).
   - Check **Server SuiteScript** (accept the SuiteCloud Terms of Service if prompted).
5. Under **SuiteTalk (Web Services)**:
   - Check **REST Web Services** (used for REST Metadata API fallbacks and OAuth 2.0 endpoints).
6. Under **Manage Authentication**:
   - Check **OAuth 2.0** (required for OAuth 2.0 Browser Sign-In and OAuth 2.0 Machine-to-Machine).
   - Check **Token-Based Authentication** (required if using OAuth 1.0a TBA or SuiteCloud CLI TBA tokens).
7. Click **Save** at the top or bottom of the page.

---

## 2. Deploying the MCP Services RESTlet (`rl_mcp_services.js`)

Do this before (or alongside) configuring authentication so you have your **`scriptId`** and **`deploymentId`** ready.

### Step 1: Upload the Script File
1. In NetSuite, navigate to **Documents > Files > SuiteScripts** (or a subfolder of your choice).
2. Click **Add File** and select `rl_mcp_services.js` (downloaded from the Settings UI **Resources** tab).

### Step 2: Create the Script Record
1. Navigate to **Customization > Scripting > Scripts > New**.
2. In the **Script File** dropdown/search, select the `rl_mcp_services.js` file you just uploaded and click **Create Script Record**.
3. NetSuite automatically detects the `@NScriptType Restlet` and `@NApiVersion 2.1` tags and binds the `post` function.
4. Fill in:
   - **Name:** `MCP Services RESTlet`
   - **ID:** `_rl_mcp_services` *(NetSuite will prefix this to become `customscript_rl_mcp_services`)*.
5. Hover over the **Save** button arrow and click **Save and Deploy**.

### Step 3: Configure the Script Deployment
1. On the **Script Deployment** page, fill in:
   - **Title:** `MCP Services RESTlet Deployment`
   - **ID:** `_rl_mcp_services` *(NetSuite will prefix this to become `customdeploy_rl_mcp_services`)*.
   - **Deployed:** Ensure this box is **checked**.
   - **Status:** Change from *Testing* to **Released**.
   - **Log Level:** Set to **Debug** (recommended if you plan to use `netsuite_run_function` and inspect `N/log` output via `netsuite_get_script_logs`).
2. Under the **Audience** subtab:
   - Under **Roles**, check **Select All** (or select the specific roles your users / M2M integration will use).
   - Under **Employees**, check **Select All** (or select the specific employees who will use the MCP server).
3. Click **Save**.

### Step 4: Note Your ` Account ID`, `scriptId`, and `deploymentId`
On the saved **Script Deployment** page, look at the **External URL** field:
```text
https://<accountId>.restlets.api.netsuite.com/app/site/hosting/restlet.nl?script=1234&deploy=1
```
- **Account ID (`accountId`):** The subdomain before `.restlets.api.netsuite.com` (for example, `1234567` for Production or `1234567-sb1` for Sandbox).
- **RESTlet Script ID (`scriptId`):** Either the numeric value after `script=` (e.g., `1234`) or the custom script ID (`customscript_rl_mcp_services`).
- **RESTlet Deployment ID (`deploymentId`):** Either the numeric value after `deploy=` (e.g., `1`) or the custom deployment ID (`customdeploy_rl_mcp_services`).

---

## 3. Configuring NetSuite Authentication (Choose One Option)

Each environment in the MCP Settings UI (`/open-settings`) lets you choose between three authentication methods:

| Method | Best For | How It Works |
| :--- | :--- | :--- |
| **[Option A: OAuth 2.0 — Browser Sign-In (Authorization Code + PKCE)](#option-a-oauth-20--browser-sign-in-authorization-code--pkce)** | Teams where an Admin creates one shared Integration Record and each developer/user signs in with their own NetSuite account in the browser. | User clicks **Authorize in Browser** (or runs `/authenticate`). Access tokens refresh automatically every hour; the user re-authenticates in their browser once every 7 days when NetSuite's refresh token expires. |
| **[Option B: OAuth 2.0 — Machine-to-Machine (M2M / Client Credentials)](#option-b-oauth-20--machine-to-machine-m2m--client-credentials)** | Individual developers, administrators, and unattended workflows wanting modern OAuth 2.0 without periodic browser logins. | Uses an X.509 certificate (`.pem`) generated in one click inside the MCP Settings UI. Certificates last for 2 years and never require interactive browser logins. |
| **[Option C: OAuth 1.0a — Token-Based Authentication (TBA)](#option-c-oauth-10a--token-based-authentication-tba)** | Traditional NetSuite integrations using Consumer Key/Secret + Token ID/Secret. | Signs every request directly with HMAC-SHA256 using static token credentials. |

---

### Option A: OAuth 2.0 — Browser Sign-In (Authorization Code + PKCE)

With the Browser Sign-In flow, a **NetSuite Administrator** performs a one-time setup to create an Integration Record and shares the **Client ID** with users. Each **User** then enters that Client ID in their MCP Settings UI and signs in through their web browser.

#### Part 1: Administrator One-Time Setup in NetSuite

1. **Open the New Integration Page:**
   - Log in to NetSuite as an **Administrator**.
   - Navigate to **Setup > Integration > Manage Integrations > New**.
2. **Fill in Basic Information:**
   - **Name:** Enter a descriptive name (e.g., `NetSuite MCP Browser Auth`).
   - **Description:** *(Optional)* `OAuth 2.0 Authorization Code + PKCE integration for NetSuite MCP Server`.
   - **State:** Ensure it is set to **Enabled**.
3. **Configure the Authentication Subtab:**
   - Scroll down and click the **Authentication** subtab.
   - **Under Token-Based Authentication (TBA):**
     - **Uncheck** `Token-Based Authentication (TBA)`.
     - **Uncheck** `TBA: Authorization Flow`.
   - **Under OAuth 2.0:**
     - **Check** `Authorization Code Grant`.
     - **Check** `Public Client` *(Recommended: Checking **Public Client** uses OAuth 2.0 PKCE so users only need the **Client ID** and you do not have to distribute a shared Client Secret. If your organization's security policy requires a Confidential Client instead, leave `Public Client` unchecked and provide users with both the Client ID and Client Secret).*
     - **Uncheck** `Client Credentials (Machine to Machine) Grant`.
     - **Redirect URI:** Enter the exact local callback URL used by the NetSuite MCP Settings Server:
       ```text
       http://127.0.0.1:45821/oauth2/callback
       ```
     - **Scope:**
       - **Check** `RESTlets`
       - **Check** `REST Web Services`
   - *(Optional)* **OAuth 2.0 Consent Policy:** Set to **Always Ask** or **Ask Once** according to your company preference.
4. **Save and Copy the Client ID:**
   - Click the blue **Save** button.
   - **Important:** Scroll to the bottom of the confirmation page to the green **Client Credentials** box.
   - Copy the **Consumer Key / Client ID** (and **Consumer Secret / Client Secret** if you left *Public Client* unchecked). NetSuite only shows these values once!
5. **Verify Role Permissions for Users:**
   - Ensure the NetSuite role(s) your users will log in with have:
     - **Setup > Log in using OAuth 2.0** (Full)
     - **Setup > REST Web Services** (Full)
     - **Reports > SuiteAnalytics Workbook** (View or Edit) — required to run SuiteQL queries
     - Access to the **MCP Services RESTlet** deployment (**Audience** subtab on the Script Deployment).
   - *(Note: NetSuite's standard **Administrator** role cannot be used with OAuth 2.0 Authorization Code browser redirects due to NetSuite platform restrictions; users must select a developer/custom role when authorizing in the browser. See **[Section 6: NetSuite Role Permissions Reference](#6-netsuite-role-permissions-reference)** for the exact permissions to add based on the tools your users need.)*
6. **Share Details with Users:**
   - Provide your users with:
     - **Account ID** (e.g., `1234567` or `1234567-sb1`)
     - **RESTlet Script ID** (e.g., `customscript_rl_mcp_services`)
     - **RESTlet Deployment ID** (e.g., `customdeploy_rl_mcp_services`)
     - **OAuth 2.0 Client ID** (copied in Step 4)

#### Part 2: User Setup & Browser Sign-In

1. **Open the NetSuite MCP Settings UI:**
   - In your AI client (OpenCode, Claude, Cursor, etc.), run the **`/open-settings`** prompt or ask the assistant: *"Open the NetSuite MCP settings"*.
   - Your browser will open `http://127.0.0.1:45821/?token=...`.
2. **Create or Select Your Environment:**
   - In the left sidebar under **Environments**, click **+ Add** and name it (e.g., `Sandbox` or `Prod`), or select an existing environment and click its **`Connection & Auth`** tab (new or unconfigured environments open this tab automatically).
3. **Select OAuth 2.0 Browser Sign-In:**
   - Set **Authentication Type** to **`OAuth 2.0 — Browser Sign-In (Authorization Code + PKCE)`**.
4. **Fill in the Environment Fields:**
   - **Account ID:** Enter your NetSuite Account ID (e.g., `1234567-sb1`).
   - **SDF Auth ID (SuiteCloud CLI):** *(Optional)* Enter your SuiteCloud CLI `authid` if you use SDF deployment tools, or leave blank.
   - **RESTlet Script ID:** Enter the Script ID provided by your admin (e.g., `customscript_rl_mcp_services`).
   - **RESTlet Deployment ID:** Enter the Deployment ID provided by your admin (e.g., `customdeploy_rl_mcp_services`).
   - **OAuth 2.0 Browser Client ID (Consumer Key):** Paste the Client ID provided by your admin.
   - **OAuth 2.0 Client Secret:** Leave blank if your admin configured a **Public Client** (recommended), or paste the Client Secret if using a Confidential Client.
   - **OAuth 2.0 Redirect URI:** Leave at the default `http://127.0.0.1:45821/oauth2/callback`.
5. **Save and Authorize in Browser:**
   - Click **Save Changes** in the top-right header.
   - Click **Authorize in Browser** (located both in the top-right header of the environment card and inside the **OAuth 2.0 Browser Sign-In Status (PKCE)** box).
   - A new browser tab will open to NetSuite:
     1. Log in with your NetSuite username, password, and 2FA if prompted.
     2. Choose the Role you want the MCP server to use (if prompted).
     3. Click **Allow** on the NetSuite consent screen.
   - NetSuite redirects back to `http://127.0.0.1:45821/oauth2/callback`. You will see a **"NetSuite OAuth 2.0 Authorization Complete"** confirmation page, and the Settings UI will automatically update to **`✓ Authorized`**.
6. **Test Connection:**
   - Back on the Settings UI tab, click **Test Connection** in the top-right header of the environment card to verify that the RESTlet responds.
7. **How Token Refresh & Re-Authorization Work Going Forward:**
   - NetSuite OAuth 2.0 access tokens last **1 hour**, and refresh tokens last **7 days**.
   - The MCP server automatically exchanges the refresh token in the background whenever the 1-hour access token expires—you do not need to do anything.
   - When the 7-day refresh token eventually expires, the AI assistant will notify you and ask if you want it to run the **`netsuite_authenticate`** tool (or **`/authenticate`** prompt), which pops open the NetSuite consent screen in your browser so you can click **Allow** and resume immediately.

---

### Option B: OAuth 2.0 — Machine-to-Machine (M2M / Client Credentials)

Machine-to-Machine (M2M) OAuth 2.0 uses a cryptographic keypair and X.509 certificate instead of interactive browser logins. Once configured, the MCP server automatically signs short-lived JWT assertions in the background to obtain 1-hour access tokens, and your certificate remains valid for **2 years**.

You do **not** need to run `openssl` in a terminal—the MCP Settings UI generates the keypair and downloads the NetSuite-ready `.pem` certificate for you in one click.

#### Step 1: Generate Your Certificate in the MCP Settings App

1. **Open the NetSuite MCP Settings UI:**
   - In your AI assistant, run the **`/open-settings`** prompt (or ask the assistant to call `netsuite_open_settings`).
   - Your browser will open `http://127.0.0.1:45821/?token=...`.
2. **Create or Select Your Environment:**
   - In the left sidebar under **Environments**, click **+ Add** and set the **Environment Name** (for example, `Sandbox` or `Prod`), or click an existing environment and switch to its **`Connection & Auth`** tab.
3. **Select OAuth 2.0 Machine-to-Machine:**
   - In the **Authentication Type** dropdown, select **`OAuth 2.0 — Machine-to-Machine (M2M / Client Credentials)`**.
4. **Generate the Keypair & Download the Certificate:**
   - Scroll down to the **OAuth 2.0 M2M Certificate & Private Key** box at the bottom of the credentials section.
   - Click the **`Generate Keypair & Download Certificate (.pem)`** button.
   - **What happens when you click this button:**
     1. The MCP server generates a 3072-bit RSA keypair and a self-signed X.509 v3 certificate valid for 2 years.
     2. The **private key** is saved directly to `~/.config/netsuite_mcp/keys/<Environment>_m2m_private.pem` with strict `0600` (owner-only) permissions and its path is automatically filled into the **Private Key File Path (.pem)** field.
     3. Your browser automatically downloads the **public certificate** file named **`<Environment>_m2m_cert.pem`** (e.g., `Sandbox_m2m_cert.pem`) to your `Downloads` folder. Keep this file handy for Step 3!

#### Step 2: Create the M2M Integration Record in NetSuite

1. Log in to NetSuite with an **Administrator** role (or a role with the *Integration Application* permission).
2. In the top navigation bar, go to **Setup > Integration > Manage Integrations > New**.
3. Fill in the top fields:
   - **Name:** Enter a clear name, such as `NetSuite MCP M2M`.
   - **Description:** *(Optional)* `OAuth 2.0 Machine-to-Machine integration for NetSuite MCP Server`.
   - **State:** Leave as **Enabled**.
4. Scroll down to the **Authentication** subtab:
   - **Under Token-Based Authentication (TBA):**
     - **Uncheck** `Token-Based Authentication (TBA)`.
     - **Uncheck** `TBA: Authorization Flow`.
     - **Uncheck** `User Credentials` (if shown).
   - **Under OAuth 2.0:**
     - **Uncheck** `Authorization Code Grant`.
     - **Check** `Client Credentials (Machine to Machine) Grant`.
   - **Under Scope (inside the OAuth 2.0 section):**
     - **Check** `RESTlets`.
     - **Check** `REST Web Services`.
5. Click the blue **Save** button.
6. **Copy the Client ID:**
   - After saving, scroll down to the green **Client Credentials** box at the very bottom of the page.
   - Copy the **Consumer Key / Client ID** value.
   - *(Note: You do not need the Consumer Secret / Client Secret for Machine-to-Machine authentication—only the **Client ID** is used.)*
7. Return to your **NetSuite MCP Settings** browser tab and paste that value into the **`OAuth 2.0 M2M Client ID (Consumer Key)`** field.

#### Step 3: Upload the Certificate & Create the M2M Mapping in NetSuite

1. In NetSuite, navigate to **Setup > Integration > OAuth 2.0 Client Credentials (M2M) Setup**.
2. Click the blue **Create New** button at the top-left of the table.
3. A **Create OAuth 2.0 Client Credentials Setup** dialog will appear. Fill out each field:
   - **Entity:** Select the NetSuite Employee/User account that the MCP server should run as (usually your own user account or a dedicated service user).
   - **Role:** Select the Role that the MCP server should run under.
     - *(Tip: The selected role must have permission to call the **MCP Services RESTlet**, run SuiteQL queries, and access **REST Web Services**. In Sandbox, you can select **Administrator** or a developer role).*
   - **Application:** Select the Integration Record you created in Step 2 (e.g., `NetSuite MCP M2M`).
   - **Certificate:** Click **Choose a file** (or **Select File**) and pick the **`<Environment>_m2m_cert.pem`** file that your browser downloaded in Step 1.
4. Click **Save** inside the dialog.
5. **Copy the Certificate ID:**
   - Look at the new row that appears in the **OAuth 2.0 Client Credentials (M2M) Setup** table.
   - Locate the **Certificate ID** column (it looks like a long alphanumeric string or ID).
   - Copy the exact **Certificate ID** string from that column.

#### Step 4: Finish Configuration & Test in the MCP Settings App

1. Return to your **NetSuite MCP Settings** browser tab (`http://127.0.0.1:45821/?token=...`).
2. Verify all fields on your environment card are filled in:
   - **Authentication Type:** `OAuth 2.0 — Machine-to-Machine (M2M / Client Credentials)`
   - **Account ID:** Your NetSuite Account ID (e.g., `1234567` or `1234567-sb1`).
   - **SDF Auth ID (SuiteCloud CLI):** *(Optional)* Your SuiteCloud CLI `authid` if using SDF tools.
   - **RESTlet Script ID:** From your deployed RESTlet (e.g., `customscript_rl_mcp_services` or numeric ID).
   - **RESTlet Deployment ID:** From your deployed RESTlet (e.g., `customdeploy_rl_mcp_services` or numeric ID).
   - **OAuth 2.0 M2M Client ID (Consumer Key):** The Client ID you copied in Step 2.
   - **OAuth 2.0 Certificate ID:** Paste the **Certificate ID** you copied in Step 3.
   - **Private Key File Path (.pem):** Automatically filled with `~/.config/netsuite_mcp/keys/<Environment>_m2m_private.pem` from Step 1.
3. Click **Test Connection** in the top-right header of the environment card.
   - The server will sign a JWT with your private key, exchange it with NetSuite for an OAuth 2.0 Bearer token, and execute a test query against your MCP Services RESTlet.
   - You should see: `✓ Successfully connected to NetSuite account '...' via OAuth 2.0 M2M and verified MCP RESTlet (...)`.
4. Click **Save Changes** in the top-right page header to save your environment configuration.

---

### Option C: OAuth 1.0a — Token-Based Authentication (TBA)

If you prefer traditional NetSuite Token-Based Authentication (`HMAC-SHA256`), follow these steps to create an Integration Record and Access Token.

#### Step A: Create an Integration Record (`consumerKey` & `consumerSecret`)
1. In NetSuite, navigate to **Setup > Integration > Manage Integrations > New**.
2. Enter a **Name** (e.g., `NetSuite MCP TBA`).
3. Ensure **State** is set to **Enabled**.
4. Under the **Authentication** subtab:
   - **Check** `Token-Based Authentication (TBA)`.
   - **Uncheck** `TBA: Authorization Flow`.
   - **Uncheck** `Authorization Code Grant` and `Client Credentials (Machine to Machine) Grant` under OAuth 2.0.
5. Click **Save**.
6. **Copy the `Consumer Key` and `Consumer Secret` immediately** from the bottom confirmation screen—NetSuite only displays them once.

#### Step B: Create an Access Token (`token` & `tokenSecret`)
1. Navigate to **Setup > Users/Roles > Access Tokens > New**.
2. Select:
   - **Application Name:** The Integration Record you created in Step A.
   - **User:** Your NetSuite user account.
   - **Role:** The role the MCP server should execute under (must have permission to call the RESTlet, run SuiteQL queries, and access required records).
3. Click **Save**.
4. **Copy the `Token ID` and `Token Secret` immediately** from the confirmation screen.

#### Step C: Enter Credentials in the MCP Settings App
1. Open the Settings UI (`/open-settings`).
2. Create or select your environment (and switch to the **`Connection & Auth`** tab if not already selected) and set **Authentication Type** to **`OAuth 1.0a — Token-Based Authentication (TBA)`**.
3. Enter your **Account ID**, **RESTlet Script ID**, **RESTlet Deployment ID**, **OAuth 1.0a Consumer Key**, **OAuth 1.0a Consumer Secret**, **OAuth 1.0a Token ID**, and **OAuth 1.0a Token Secret**.
4. Click **Test Connection** in the top-right header of the environment card, then click **Save Changes**.

---

## 4. Setting Up SuiteCloud CLI (`sdfId`)

Tools that upload files, compare local vs. deployed files, or manage SDF XML objects (Scripts, Custom Records, Custom Fields, Custom Lists, Translation Collections, and PDF/Email Templates) execute commands through the **SuiteCloud CLI** inside an isolated temporary SDF project.

1. Ensure **Node.js 24 LTS** (required for SuiteCloud CLI `4.x`; Node.js 20/22 users can pin `@oracle/suitecloud-cli@3`) and **Java JDK 17 or 21** are installed (`node -v` and `java -version`).
2. Install the SuiteCloud CLI globally:
   ```bash
   npm install -g @oracle/suitecloud-cli
   ```
3. Authenticate your NetSuite environment to create an Auth ID (`authid`):
   ```bash
   suitecloud account:setup
   ```
   *(Or use `suitecloud account:setup:ci` / `suitecloud account:savetoken` for non-interactive setup).*
4. Remember the **Auth ID** you chose (e.g., `MySandboxAuthId`). Enter this into the **`SDF Auth ID` (`sdfId`)** field in the MCP Settings UI.
   - *Note: If `sdfId` is left blank on an environment, all SDF-dependent tools are automatically disabled for that environment while RESTlet and schema discovery tools continue working normally.*

---

## 5. Generating the SQLite Schema Database (`MCPSchemaLoad.html`)

Schema discovery tools (`netsuite_search_tables`, `netsuite_get_fields`, `netsuite_get_related_tables`, and `netsuite_rebuild_vector_database`) rely on a local SQLite database (`<Environment>.db`) containing your NetSuite environment's native tables, custom record types, fields, and join relationships.

`netsuitescripts/MCPSchemaLoad.html` is a single-file browser utility that runs inside your authenticated NetSuite session, scrapes the NetSuite Records Catalog (`/app/recordscatalog/rcendpoint.nl`) and SuiteQL metadata tables, and builds the SQLite `.db` file directly in your browser.

### Step 1: Upload and Open `MCPSchemaLoad.html` in NetSuite
1. In NetSuite, navigate to **Documents > Files > File Cabinet** (e.g., inside `SuiteScripts`).
2. Click **Add File** and upload `netsuitescripts/MCPSchemaLoad.html`.
3. Click the uploaded `MCPSchemaLoad.html` file name (or its **Preview** URL) to open the **MCP Schema Data** utility in a new browser tab.

### Step 2: Run an Extraction Mode
`MCPSchemaLoad.html` offers three modes:

1. **Full Schema Export (Initial Setup & NetSuite Version Upgrades):**
   - Extracts all native NetSuite tables and join metadata from the Records Catalog, plus all Custom Record Types (`CustomRecordType`) and all Custom Fields (`CustomField`, including custom fields on native tables) via SuiteQL.
   - Enter your environment name (e.g., `Sandbox` or `Prod`), click **Run Extraction**, wait for `100%`, and click **Download SQLite Database**.
2. **Update All Custom Records & Fields:**
   - Refreshes all custom record types (`customrecord_*`), custom record fields (`custrecord_*`), and standalone custom fields on native tables (`custbody_*`, `custcol_*`, `custentity_*`, `custitem_*`, `custevent_*`, `custrecord_*`, `custitemnumber_*`) in an existing `.db` file via SuiteQL without re-scraping all native tables.
   - *(Tip: Once you have loaded an initial `.db` file in the MCP Settings UI, you no longer need to open `MCPSchemaLoad.html` for custom record or custom field updates—simply click **Sync Custom Schema** directly in the MCP Settings UI (`/open-settings`) to update `<Environment>.db` in-place via your RESTlet!)*
3. **Single Table Update:**
   - Re-fetches and updates a single native table or custom record (e.g., `transaction` or `customrecord_my_record`) inside an existing `.db` file.

### Step 3: Load & Sync the Database in the MCP Settings UI
1. Open the MCP Settings UI via `/open-settings` (`netsuite_open_settings`).
2. Select your environment in the left sidebar and switch to the **`Schema & Vector DB`** tab.
3. Click **Load SQLite Database...** and choose the downloaded `.db` file.
   - The server validates that the file is a valid SQLite 3 database containing the `tables` and `tablefields` tables, places it in your configuration directory, and renames it to `<Environment>.db` automatically (displaying the total, native, and custom table counts).
4. Click **Build / Rebuild Vector Database** to index the schema into embeddings for `netsuite_search_tables`.
5. **Keeping Custom Records & Custom Fields Up to Date:**
   - At any time, click **Sync Custom Schema** in the Settings UI to pull the latest custom record types and custom fields (across both custom and native tables) from NetSuite via SuiteQL and update `<Environment>.db` in place. *(See [Tier 2 in the Role Permissions Reference](#tier-2-sync-custom-schema-permissions-settings-ui-sqlite-update) for the permissions required to run this sync on a non-Administrator role).*
   - You can also enable **Auto-Sync Custom Schema to SQLite on Upsert** (`autoSyncCustomSchemaToSqlite`) and **Auto-Update Vector Database After Schema Sync** (`autoRebuildVectorDbOnSchemaSync`) under **Global & SDF Defaults > Project & Build Defaults** so that [`netsuite_upsert_custom_record_type`](./tools/netsuite_upsert_custom_record_type.md) and [`netsuite_upsert_custom_field`](./tools/netsuite_upsert_custom_field.md) automatically update `<Environment>.db` and `<Environment>.lance` whenever the AI creates or modifies custom records or fields.

---

## 6. NetSuite Role Permissions Reference

NetSuite RESTlets always execute under the **authenticated caller's role** (and SuiteCloud CLI SDF commands execute under the role used to authenticate `sdfId`). If a user attempts to query a table or perform an action that their NetSuite role does not have permission for, NetSuite will reject the request with a permission error.

Because NetSuite does not allow the standard **Administrator** role to be used with the interactive **OAuth 2.0 Browser Sign-In** flow (and because organizations often prefer least-privilege custom roles for M2M and TBA as well), use the tables below to configure custom roles in NetSuite (**Setup > Users/Roles > Manage Roles**).

> **Don't forget the RESTlet Deployment Audience:** In addition to role permissions, ensure the custom role is selected on the **Audience** subtab (**Roles** list) of your **MCP Services RESTlet** Script Deployment (`customdeploy_rl_mcp_services`).

### Tier 1: Minimum Base Permissions (Required for All Roles)

Every role used with the MCP server needs these base permissions to authenticate, pass **Test Connection**, execute SuiteQL (`netsuite_run_suite_ql`), load/upsert allowed records (`netsuite_load_record_sample`, `netsuite_upsert_record`), and use the REST Metadata API fallback (`netsuite_get_fields`):

| Permission Subtab | Permission Name | Minimum Level | Purpose |
| :--- | :--- | :---: | :--- |
| **Setup** | **Log in using OAuth 2.0** | **Full** | Required for **OAuth 2.0 Browser Sign-In** and **OAuth 2.0 Machine-to-Machine (M2M)**. |
| **Setup** | **Log in using Access Tokens** | **Full** | Required only if using **OAuth 1.0a Token-Based Authentication (TBA)**. |
| **Setup** | **REST Web Services** | **Full** | Required for OAuth 2.0 token endpoints and the REST Metadata API fallback in `netsuite_get_fields`. |
| **Reports** | **SuiteAnalytics Workbook** | **View** *(or **Edit**)* | Required by NetSuite to execute SuiteQL queries (`N/query.runSuiteQL`) via the RESTlet. |
| **Transactions / Lists / Setup / Custom Record** | *(Target Record Permissions)* | **View** *(or **Create / Edit**)* | Add **View** permission for any standard or custom records the user should be able to query in SuiteQL or inspect via `netsuite_load_record_sample`, and **Create / Edit** for records they should be able to modify via `netsuite_upsert_record`. |

---

### Tier 2: "Sync Custom Schema" Permissions (Settings UI SQLite Update)

When you click **Sync Custom Schema** in the Settings UI (`/open-settings`) or enable **Auto-Sync Custom Schema to SQLite on Upsert**, the server queries the `CustomRecordType`, `CustomField`, and `CustomList` metadata tables via SuiteQL.

To run **Sync Custom Schema** under a non-Administrator role, add **View** access to:

| Permission Subtab | Permission Name | Minimum Level | Purpose |
| :--- | :--- | :---: | :--- |
| **Setup** | **Custom Record Types** | **View** | Queries the `CustomRecordType` table in SuiteQL. |
| **Setup** | **Custom Lists** | **View** | Queries `CustomList` to resolve list/record join targets on custom fields. |
| **Setup** | **Custom Body Fields**<br>**Custom Column Fields**<br>**Custom Entity Fields**<br>**Custom Item Fields**<br>**Custom Event Fields**<br>**Custom Record Fields**<br>**Other Custom Fields**<br>**Custom Item Number Fields** | **View** | Queries the `CustomField` metadata table across all custom field categories. |

> **Tip for Read-Only Analyst Roles:** Once `<Environment>.db` and `<Environment>.lance` are loaded on a user's machine, the schema discovery tools (`netsuite_search_tables`, `netsuite_get_fields`, `netsuite_get_related_tables`) read directly from the local SQLite and LanceDB files. If you don't want to grant `Setup > Custom ...` permissions to an analyst role, an administrator or developer can export or sync the `.db` file once and share it with the analyst.

---

### Tier 3: Feature-Specific RESTlet Tool Permissions (Optional by Tool Category)

Add these permissions to the user's role depending on which MCP tool categories they use:

| Tool Category | Permission Subtab | Permission Name | Minimum Level | Tools Covered |
| :--- | :--- | :--- | :---: | :--- |
| **Report Creation (`report_creation`)** | **Lists**<br>**Lists**<br>**Reports** | **Perform Search**<br>**Publish Search** *(optional)*<br>**SuiteAnalytics Workbook** | **View** *(to preview/view)* / **Create or Full** *(to save searches)*<br>**Full** *(if saving public searches)*<br>**Edit or Full** *(to save datasets)* | `netsuite_view_saved_search`<br>`netsuite_create_saved_search`<br>`netsuite_view_dataset`<br>`netsuite_create_dataset` |
| **Script Execution & Logs (`script_execution`)** | **Setup** | **SuiteScript** | **View** *(to read execution logs)* / **Full** | `netsuite_get_script_logs`<br>`netsuite_run_function` *(also requires permissions for whatever records the target function accesses)* |
| **File Cabinet Viewing (`sdf_file_deployment`)** | **Documents and Files** | **Documents and Files** | **View** | `netsuite_view_file` |
| **Script Discovery (`script_management`)** | **Setup** | **SuiteScript** | **View** | `netsuite_get_script`<br>`netsuite_search_scripts` |
| **Translations (`translations`)** | **Setup** | **Manage Translations** | **View** | `netsuite_list_supported_locales`<br>`netsuite_view_translation_collection` |
| **Templates (`templates`)** | **Setup**<br>**Documents and Files** | **Advanced PDF/HTML Templates**<br>**Email Templates** | **View**<br>**View** | `netsuite_render_advanced_pdf_template`<br>`netsuite_render_email_template` |
| **Workflows (`workflows`)** | **Setup** | **Workflow** | **View** *(to query metadata)* / **Full** *(to initiate or trigger)* | `netsuite_view_workflow` *(SuiteQL enrichment)*<br>`netsuite_trigger_workflow` *(also requires permission on the target record)* |

---

### Tier 4: SDF & SuiteCloud CLI (`sdfId`) Permissions (For Developers)

Tools with `requiresSdf: true` (`netsuite_upload_file`, `netsuite_compare_files`, `netsuite_deploy_script`, `netsuite_view_custom_object`, `netsuite_upsert_custom_record_type`, `netsuite_upsert_custom_field`, `netsuite_upsert_custom_list`, `netsuite_view_workflow`, `netsuite_upsert_workflow`, translation collection creation/updates, and PDF/Email template reads/upserts) execute through the **SuiteCloud CLI** using the environment's **`sdfId`**.

If the `sdfId` (`suitecloud account:setup`) is authenticated with a **non-Administrator** developer role, that role requires:

| Permission Subtab | Permission Name | Minimum Level | Purpose |
| :--- | :--- | :---: | :--- |
| **Setup** | **SuiteCloud Development Framework** | **Full** | Mandatory for all SuiteCloud CLI commands (`file:upload`, `file:import`, `object:import`, `object:list`, `project:deploy`). |
| **Documents and Files** | **Documents and Files** | **Full** | Uploading and importing File Cabinet files (`netsuite_upload_file`, `netsuite_compare_files`, `netsuite_deploy_script`). |
| **Setup** | **SuiteScript** | **Full** | Deploying Script records and Script Deployments (`netsuite_deploy_script`, `netsuite_get_script`). |
| **Setup** | **Custom Record Types**<br>**Custom Lists**<br>**Custom Body / Column / Entity / Item / Event / Record / Other / Item Number Fields** | **Full** | Importing and deploying Custom Record Types, Custom Lists, and standalone Custom Fields via SDF. |
| **Setup** | **Workflow** | **Full** | Listing, importing, creating, and updating SuiteFlow Workflows (`customworkflow_*`) via SDF (`netsuite_view_workflow`, `netsuite_upsert_workflow`). |
| **Setup** | **Manage Translations** | **Full** | Listing, importing, creating, and updating Translation Collections (`custcollection_*`). |
| **Setup**<br>**Documents and Files** | **Advanced PDF/HTML Templates**<br>**Email Templates** | **Full**<br>**Full** | Listing, reading, and deploying Advanced PDF (`custtmpl_*`) and Email (`custemailtmpl_*`) templates via SDF. |

---

## Next Steps

Proceed to the **[Settings & Configuration Guide](./settings.md)** to learn how to configure environments, tool profiles, destructive/SDF guardrails, and project defaults.
