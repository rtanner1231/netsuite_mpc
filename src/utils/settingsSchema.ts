import { ObjectDefaultType } from "../defaults/types.js";
import { projectDefaultsMap } from "../defaults/index.js";

export interface FieldSchema {
    key: string;
    label: string;
    type: "text" | "secret" | "boolean" | "select" | "nullable_text";
    required?: boolean;
    placeholder?: string;
    helpText?: string;
    options?: { value: string; label: string }[];
    defaultValue?: any;
    authTypes?: ("tba" | "oauth2_m2m" | "oauth2_auth_code")[];
}

export interface GlobalSectionSchema {
    id: string;
    title: string;
    description: string;
    configPath: string[]; // path inside config.json, e.g. ["project"] or ["objectDefaults", "RECORD"]
    fields: FieldSchema[];
}

export interface ToolCategorySchema {
    id: string;
    title: string;
    description: string;
}

export interface ProfilePresetSchema {
    id: string;
    title: string;
    description: string;
    disableDestructive: boolean;
    disableSdf: boolean;
    allowDynamicActivation: boolean;
    enabledCategories: string[];
    blockedCategories?: string[];
    enabledTools?: string[];
    disabledTools?: string[];
    blockedTools?: string[];
    allowedTools?: string[];
}

export const DEFAULT_ENABLED_CATEGORIES: string[] = [
    "table_discovery",
    "data_operations"
];

export const DEFAULT_DISABLED_TOOLS: string[] = [
    "netsuite_rebuild_vector_database"
];

export const TOOL_CATEGORIES: ToolCategorySchema[] = [
    {
        id: "table_discovery",
        title: "Table & Schema Discovery",
        description: "Semantic table search, field metadata inspection, table join relationships, and vector database indexing."
    },
    {
        id: "data_operations",
        title: "Data Querying & Record Operations",
        description: "Execute SuiteQL queries, load dynamic record samples, and create or update NetSuite records."
    },
    {
        id: "report_creation",
        title: "Report Creation (Saved Searches & Datasets)",
        description: "Search, view, build, preview, and save or update NetSuite Saved Searches and SuiteAnalytics Datasets."
    },
    {
        id: "script_execution",
        title: "Script Execution & Log Inspection",
        description: "Execute exported SuiteScript functions dynamically and inspect script/RESTlet execution logs."
    },
    {
        id: "sdf_file_deployment",
        title: "File Cabinet & SDF Files",
        description: "View File Cabinet files, upload script files via SDF, and diff local vs. deployed files."
    },
    {
        id: "script_management",
        title: "Script Management",
        description: "Search, inspect, and deploy NetSuite Script records, parameters, and script deployments."
    },
    {
        id: "custom_objects",
        title: "Custom Objects (Records, Fields & Lists)",
        description: "Inspect, list, create, and update NetSuite Custom Record Types, standalone Custom Fields on native records, and Custom Lists via SDF."
    },
    {
        id: "translations",
        title: "Translation Collections",
        description: "Inspect locales and list, view, create, or update NetSuite Translation Collections and XLIFF files."
    },
    {
        id: "templates",
        title: "Templates (Advanced PDF & Email)",
        description: "List, read, upsert, and live-render Advanced PDF/HTML Templates and Email Templates."
    },
    {
        id: "workflows",
        title: "Workflows (SuiteFlow)",
        description: "List, inspect, create, update, and trigger NetSuite SuiteFlow Workflows, states, actions, and transitions."
    }
];

export const PROFILE_PRESETS: ProfilePresetSchema[] = [
    {
        id: "core",
        title: "Core (Default)",
        description: "Everyday schema discovery, SuiteQL querying, and record operations.",
        disableDestructive: false,
        disableSdf: false,
        allowDynamicActivation: true,
        enabledCategories: ["table_discovery", "data_operations"],
        disabledTools: [...DEFAULT_DISABLED_TOOLS]
    },
    {
        id: "readonly",
        title: "Read-Only Analyst",
        description: "Safe schema exploration and SuiteQL data querying with all destructive and SDF tools locked.",
        disableDestructive: true,
        disableSdf: true,
        allowDynamicActivation: true,
        enabledCategories: ["table_discovery", "data_operations"],
        disabledTools: [...DEFAULT_DISABLED_TOOLS]
    },
    {
        id: "developer",
        title: "SuiteScript Developer",
        description: "Core data tools plus script execution, logs, File Cabinet operations, and script deployments.",
        disableDestructive: false,
        disableSdf: false,
        allowDynamicActivation: true,
        enabledCategories: [
            "table_discovery",
            "data_operations",
            "script_execution",
            "sdf_file_deployment",
            "script_management"
        ],
        disabledTools: [...DEFAULT_DISABLED_TOOLS]
    },
    {
        id: "admin",
        title: "Admin & Custom Objects",
        description: "Core data tools plus Custom Record Types, Custom Lists, Workflows, and Script Management.",
        disableDestructive: false,
        disableSdf: false,
        allowDynamicActivation: true,
        enabledCategories: [
            "table_discovery",
            "data_operations",
            "custom_objects",
            "script_management",
            "workflows"
        ],
        disabledTools: [...DEFAULT_DISABLED_TOOLS]
    },
    {
        id: "templates_localization",
        title: "Templates & Localization",
        description: "Core query & sample tools plus Advanced PDF/Email Templates and Translation Collections.",
        disableDestructive: false,
        disableSdf: false,
        allowDynamicActivation: true,
        enabledCategories: [
            "table_discovery",
            "data_operations",
            "templates",
            "translations"
        ],
        disabledTools: [
            ...DEFAULT_DISABLED_TOOLS,
            "netsuite_get_related_tables",
            "netsuite_upsert_record"
        ]
    },
    {
        id: "all",
        title: "All Tool Categories",
        description: "Enables all 10 tool categories at once (not recommended for smaller models or crowded agent contexts).",
        disableDestructive: false,
        disableSdf: false,
        allowDynamicActivation: true,
        enabledCategories: TOOL_CATEGORIES.map(c => c.id),
        disabledTools: [...DEFAULT_DISABLED_TOOLS]
    }
];

export const TOOL_CATEGORY_BY_NAME: Record<string, string> = {
    // 1. Table & Schema Discovery
    netsuite_search_tables: "table_discovery",
    netsuite_get_fields: "table_discovery",
    netsuite_get_related_tables: "table_discovery",
    netsuite_rebuild_vector_database: "table_discovery",

    // 2. Data Querying & Record Operations
    netsuite_run_suite_ql: "data_operations",
    netsuite_load_record_sample: "data_operations",
    netsuite_upsert_record: "data_operations",

    // 3. Report Creation (Saved Searches & Datasets)
    netsuite_view_saved_search: "report_creation",
    netsuite_create_saved_search: "report_creation",
    netsuite_view_dataset: "report_creation",
    netsuite_create_dataset: "report_creation",

    // 4. Script Execution & Log Inspection
    netsuite_run_function: "script_execution",
    netsuite_get_script_logs: "script_execution",

    // 4. File Cabinet & SDF Files
    netsuite_view_file: "sdf_file_deployment",
    netsuite_upload_file: "sdf_file_deployment",
    netsuite_compare_files: "sdf_file_deployment",

    // 5. Script Management
    netsuite_deploy_script: "script_management",
    netsuite_get_script: "script_management",
    netsuite_search_scripts: "script_management",

    // 6. Custom Objects (Records, Fields & Lists)
    netsuite_view_custom_object: "custom_objects",
    netsuite_upsert_custom_record_type: "custom_objects",
    netsuite_upsert_custom_field: "custom_objects",
    netsuite_upsert_custom_list: "custom_objects",

    // 7. Translation Collections
    netsuite_list_supported_locales: "translations",
    netsuite_list_translation_collections: "translations",
    netsuite_view_translation_collection: "translations",
    netsuite_create_translation_collection: "translations",
    netsuite_update_translation_collection: "translations",

    // 8. Templates (Advanced PDF & Email)
    netsuite_list_templates: "templates",
    netsuite_read_advanced_pdf_template: "templates",
    netsuite_upsert_advanced_pdf_template: "templates",
    netsuite_render_advanced_pdf_template: "templates",
    netsuite_read_email_template: "templates",
    netsuite_upsert_email_template: "templates",
    netsuite_render_email_template: "templates",

    // 9. Workflows (SuiteFlow)
    netsuite_view_workflow: "workflows",
    netsuite_upsert_workflow: "workflows",
    netsuite_trigger_workflow: "workflows"
};

export const ENVIRONMENT_CREDENTIAL_FIELDS: FieldSchema[] = [
    {
        key: "authType",
        label: "Authentication Type",
        type: "select",
        required: true,
        defaultValue: "tba",
        options: [
            { value: "tba", label: "OAuth 1.0a — Token-Based Authentication (TBA)" },
            { value: "oauth2_m2m", label: "OAuth 2.0 — Machine-to-Machine (M2M / Client Credentials)" },
            { value: "oauth2_auth_code", label: "OAuth 2.0 — Browser Sign-In (Authorization Code + PKCE)" }
        ],
        helpText: "Select how this environment authenticates RESTlet and REST Metadata API requests with NetSuite."
    },
    {
        key: "accountId",
        label: "Account ID",
        type: "text",
        required: true,
        placeholder: "e.g., 1234567 or 1234567-sb1",
        helpText: "Your NetSuite Account ID (used for RESTlet URLs, OAuth 2.0 endpoints, and OAuth 1.0a realm)."
    },
    {
        key: "sdfId",
        label: "SDF Auth ID (SuiteCloud CLI)",
        type: "text",
        required: false,
        placeholder: "e.g., MySandboxAuthId",
        helpText: "SuiteCloud CLI authentication ID (authid). If left blank, all SDF tools are automatically disabled for this environment."
    },
    {
        key: "scriptId",
        label: "RESTlet Script ID",
        type: "text",
        required: true,
        placeholder: "e.g., 1234 or customscript_rl_mcp_services",
        helpText: "Numeric internal ID or custom script ID of the deployed MCP Services RESTlet."
    },
    {
        key: "deploymentId",
        label: "RESTlet Deployment ID",
        type: "text",
        required: true,
        placeholder: "e.g., 1 or customdeploy_rl_mcp_services",
        helpText: "Numeric deployment ID or custom deployment ID of the deployed MCP Services RESTlet."
    },
    // OAuth 1.0a (TBA) fields
    {
        key: "consumerKey",
        label: "OAuth 1.0a Consumer Key",
        type: "secret",
        required: true,
        authTypes: ["tba"],
        placeholder: "Integration Record Consumer Key",
        helpText: "Consumer Key from your NetSuite Integration Record."
    },
    {
        key: "consumerSecret",
        label: "OAuth 1.0a Consumer Secret",
        type: "secret",
        required: true,
        authTypes: ["tba"],
        placeholder: "Integration Record Consumer Secret",
        helpText: "Consumer Secret from your NetSuite Integration Record."
    },
    {
        key: "token",
        label: "OAuth 1.0a Token ID",
        type: "secret",
        required: true,
        authTypes: ["tba"],
        placeholder: "Access Token ID",
        helpText: "Token ID from your NetSuite Access Token."
    },
    {
        key: "tokenSecret",
        label: "OAuth 1.0a Token Secret",
        type: "secret",
        required: true,
        authTypes: ["tba"],
        placeholder: "Access Token Secret",
        helpText: "Token Secret from your NetSuite Access Token."
    },
    // OAuth 2.0 Machine-to-Machine (M2M) fields
    {
        key: "m2mClientId",
        label: "OAuth 2.0 M2M Client ID (Consumer Key)",
        type: "secret",
        required: true,
        authTypes: ["oauth2_m2m"],
        placeholder: "M2M Integration Record Client ID / Consumer Key",
        helpText: "Client ID (Consumer Key) from your NetSuite Machine-to-Machine Integration Record."
    },
    {
        key: "certificateId",
        label: "OAuth 2.0 Certificate ID",
        type: "text",
        required: true,
        authTypes: ["oauth2_m2m"],
        placeholder: "e.g., custcertificate_mcp_m2m or value from Certificate ID column",
        helpText: "Certificate ID from NetSuite (Setup > Integration > OAuth 2.0 Client Credentials (M2M) Setup) after uploading the public certificate (.pem)."
    },
    {
        key: "privateKeyPath",
        label: "Private Key File Path (.pem)",
        type: "text",
        required: false,
        authTypes: ["oauth2_m2m"],
        placeholder: "Auto-managed in ~/.config/netsuite_mcp/keys/",
        helpText: "Path to your private key file (.pem). Populated automatically when you click 'Generate Keypair' or 'Upload Private Key' below."
    },
    // OAuth 2.0 Browser (Authorization Code + PKCE) fields
    {
        key: "browserClientId",
        label: "OAuth 2.0 Browser Client ID (Consumer Key)",
        type: "secret",
        required: true,
        authTypes: ["oauth2_auth_code"],
        placeholder: "Browser Auth Integration Record Client ID / Consumer Key",
        helpText: "Client ID (Consumer Key) from your NetSuite Authorization Code Grant Integration Record."
    },
    {
        key: "clientSecret",
        label: "OAuth 2.0 Client Secret (Optional for Public PKCE Clients)",
        type: "secret",
        required: false,
        authTypes: ["oauth2_auth_code"],
        placeholder: "Leave blank if 'Public Client' is checked on the Integration Record",
        helpText: "Only required if your NetSuite Integration Record does not have 'Public Client' checked."
    },
    {
        key: "redirectUri",
        label: "OAuth 2.0 Redirect URI",
        type: "text",
        required: false,
        defaultValue: "http://127.0.0.1:45821/oauth2/callback",
        authTypes: ["oauth2_auth_code"],
        placeholder: "http://127.0.0.1:45821/oauth2/callback",
        helpText: "Must match the Redirect URI configured on your NetSuite Integration Record."
    }
];

export const PROJECT_CONFIG_FIELDS: FieldSchema[] = [
    {
        key: "sdfSourceDir",
        label: "SDF Source Directory",
        type: "text",
        placeholder: "Auto-detected (e.g., dist, src, .)",
        helpText: "Folder relative to the project root where manifest.xml and FileCabinet live. Leave empty to auto-detect."
    },
    {
        key: "buildBeforeUpload",
        label: "Build Before Upload",
        type: "select",
        defaultValue: "auto",
        options: [
            { value: "auto", label: "Auto (build when TypeScript & build script exist)" },
            { value: "true", label: "Always" },
            { value: "false", label: "Never" }
        ],
        helpText: "Controls whether the project build command runs prior to uploading files."
    },
    {
        key: "buildCommand",
        label: "Build Command",
        type: "text",
        placeholder: "npm run build",
        defaultValue: "npm run build",
        helpText: "Shell command executed when building the project before file upload."
    },
    {
        key: "tsRootDir",
        label: "TypeScript Root Directory",
        type: "text",
        placeholder: "Auto-detected from tsconfig.json",
        helpText: "Optional explicit TypeScript source folder relative to project root (e.g., TypeScripts)."
    },
    {
        key: "jsOutDir",
        label: "JavaScript Output Directory",
        type: "text",
        placeholder: "Auto-detected from tsconfig.json",
        helpText: "Optional explicit compiled JavaScript folder relative to project root (e.g., dist/FileCabinet/SuiteScripts)."
    },
    {
        key: "tsconfigPath",
        label: "tsconfig.json Path",
        type: "text",
        placeholder: "tsconfig.json",
        defaultValue: "tsconfig.json",
        helpText: "Relative path to tsconfig.json from the project root."
    },
    {
        key: "saveObjectsToProject",
        label: "Save Deployed SDF Objects to Project",
        type: "select",
        defaultValue: "auto",
        options: [
            { value: "auto", label: "Auto (copy if manifest.xml or Objects/ exists in project)" },
            { value: "true", label: "Always" },
            { value: "false", label: "Never — background deploy only" }
        ],
        helpText: "Controls whether SDF object XML files (and manifest.xml dependencies) are copied into the local project after deploying via the temporary SDF project. Can be overridden per tool call via saveToProject."
    },
    {
        key: "objectsFolderStrategy",
        label: "SDF Objects Subfolder Strategy",
        type: "select",
        defaultValue: "branch",
        options: [
            { value: "branch", label: "Git Branch (Objects/<branch>/<scriptId>.xml)" },
            { value: "flat", label: "Flat (Objects/<scriptId>.xml)" },
            { value: "type", label: "Object Type (Objects/<type>/<scriptId>.xml)" }
        ],
        helpText: "Determines where new SDF object XML files are saved under Objects/ when copied to the local project. Existing object files are always updated in-place."
    },
    {
        key: "autoSyncCustomSchemaToSqlite",
        label: "Auto-Sync Custom Schema to SQLite on Upsert",
        type: "select",
        defaultValue: "false",
        options: [
            { value: "false", label: "False (Disabled)" },
            { value: "true", label: "True (Sync Custom Record / Field to SQLite after Upsert)" }
        ],
        helpText: "When enabled, automatically queries NetSuite via SuiteQL and updates the modified custom record type or custom field in the active environment's local SQLite schema database (<environment>.db) whenever netsuite_upsert_custom_record_type or netsuite_upsert_custom_field succeeds."
    },
    {
        key: "autoRebuildVectorDbOnSchemaSync",
        label: "Auto-Update Vector Database After Schema Sync",
        type: "select",
        defaultValue: "false",
        options: [
            { value: "false", label: "False (Disabled)" },
            { value: "true", label: "True (Update Vector Embeddings after SQLite Sync)" }
        ],
        helpText: "When enabled (requires Auto-Sync Custom Schema to SQLite), automatically re-embeds and updates the modified table(s) in the active environment's local LanceDB vector database (<environment>.lance) immediately after the SQLite schema is synced."
    }
];

const KNOWN_SDF_OPTIONS: Record<string, { value: string; label: string }[]> = {
    accesstype: [
        { value: "CUSTRECORDENTRYPERM", label: "CUSTRECORDENTRYPERM (Use Permission List)" },
        { value: "NONENEEDED", label: "NONENEEDED (No Permission Required)" },
        { value: "USEPERMISSIONLIST", label: "USEPERMISSIONLIST" }
    ],
    externalrolepermissionlevel: [
        { value: "NONE", label: "NONE" },
        { value: "VIEW", label: "VIEW" },
        { value: "CREATE", label: "CREATE" },
        { value: "EDIT", label: "EDIT" },
        { value: "FULL", label: "FULL" }
    ],
    publicpermissionlevel: [
        { value: "NONE", label: "NONE" },
        { value: "VIEW", label: "VIEW" },
        { value: "CREATE", label: "CREATE" },
        { value: "EDIT", label: "EDIT" },
        { value: "FULL", label: "FULL" }
    ],
    accesslevel: [
        { value: "0", label: "0 (None)" },
        { value: "1", label: "1 (View)" },
        { value: "2", label: "2 (Edit)" }
    ],
    searchlevel: [
        { value: "0", label: "0 (None)" },
        { value: "1", label: "1 (View)" },
        { value: "2", label: "2 (Edit)" }
    ],
    displaytype: [
        { value: "NORMAL", label: "NORMAL" },
        { value: "LOCKED", label: "LOCKED (Disabled)" },
        { value: "STATICTEXT", label: "STATICTEXT (Inline Text)" },
        { value: "HIDDEN", label: "HIDDEN" }
    ],
    onparentdelete: [
        { value: "SET_NULL", label: "SET_NULL" },
        { value: "STOP_DELETE", label: "STOP_DELETE" },
        { value: "DELETE_THIS_CHILD", label: "DELETE_THIS_CHILD" }
    ],
    fieldtype: [
        { value: "TEXT", label: "TEXT" },
        { value: "INTEGER", label: "INTEGER" },
        { value: "FLOAT", label: "FLOAT" },
        { value: "CURRENCY", label: "CURRENCY" },
        { value: "PERCENT", label: "PERCENT" },
        { value: "DATE", label: "DATE" },
        { value: "DATETIMETZ", label: "DATETIMETZ" },
        { value: "CHECKBOX", label: "CHECKBOX" },
        { value: "SELECT", label: "SELECT" },
        { value: "MULTISELECT", label: "MULTISELECT" },
        { value: "TEXTAREA", label: "TEXTAREA" },
        { value: "CLOBTEXT", label: "CLOBTEXT" },
        { value: "RICHTEXT", label: "RICHTEXT" },
        { value: "EMAIL", label: "EMAIL" },
        { value: "PHONE", label: "PHONE" },
        { value: "URL", label: "URL" },
        { value: "DOCUMENT", label: "DOCUMENT" },
        { value: "IMAGE", label: "IMAGE" },
        { value: "INLINEHTML", label: "INLINEHTML" },
        { value: "PASSWORD", label: "PASSWORD" },
        { value: "HELP", label: "HELP" },
        { value: "TIMEOFDAY", label: "TIMEOFDAY" }
    ]
};

const buildObjectDefaultsFields = (defaultsObj: Record<string, string | null>): FieldSchema[] => {
    return Object.entries(defaultsObj).map(([key, defVal]) => {
        if (defVal === "T" || defVal === "F") {
            return {
                key,
                label: key,
                type: "select",
                defaultValue: defVal,
                options: [
                    { value: "T", label: "T (True)" },
                    { value: "F", label: "F (False)" }
                ]
            };
        }
        if (KNOWN_SDF_OPTIONS[key]) {
            return {
                key,
                label: key,
                type: "select",
                defaultValue: defVal,
                options: KNOWN_SDF_OPTIONS[key]
            };
        }
        return {
            key,
            label: key,
            type: defVal === null ? "nullable_text" : "text",
            defaultValue: defVal,
            placeholder: defVal === null ? "null (empty)" : String(defVal)
        };
    });
};

export const getGlobalSectionsSchema = (): GlobalSectionSchema[] => {
    return [
        {
            id: "project",
            title: "Project & Build Defaults",
            description: "Global defaults for SDF directory resolution, TypeScript path mapping, and pre-upload build behavior.",
            configPath: ["project"],
            fields: PROJECT_CONFIG_FIELDS
        },
        {
            id: "objectDefaults_RECORD",
            title: "Custom Record SDF Defaults",
            description: "Default SDF XML attributes applied when creating custom record types via netsuite_upsert_custom_record_type.",
            configPath: ["objectDefaults", ObjectDefaultType.RECORD],
            fields: buildObjectDefaultsFields(projectDefaultsMap[ObjectDefaultType.RECORD])
        },
        {
            id: "objectDefaults_FIELD",
            title: "Custom Field SDF Defaults",
            description: "Default SDF XML attributes applied to custom fields when creating or updating standalone custom fields (netsuite_upsert_custom_field) or custom record fields.",
            configPath: ["objectDefaults", ObjectDefaultType.FIELD],
            fields: buildObjectDefaultsFields(projectDefaultsMap[ObjectDefaultType.FIELD])
        },
        {
            id: "objectDefaults_LIST",
            title: "Custom List SDF Defaults",
            description: "Default SDF XML attributes applied when creating custom lists via netsuite_upsert_custom_list.",
            configPath: ["objectDefaults", ObjectDefaultType.LIST],
            fields: buildObjectDefaultsFields(projectDefaultsMap[ObjectDefaultType.LIST])
        }
    ];
};
