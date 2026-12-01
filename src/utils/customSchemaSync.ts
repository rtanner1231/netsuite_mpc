import fs from "fs/promises";
import sqlite3 from "sqlite3";
import { open } from "sqlite";
import * as lancedb from "@lancedb/lancedb";
import { callNetsuiteRestlet, callNetsuiteRestletWithCredentials } from "./api.js";
import { getActiveEnvironment } from "./config.js";
import { standardRecordSdfIds } from "./customRecords.js";
import { CustomFieldCategory, UpsertCustomFieldInput, resolveAppliesToTags } from "./customFields.js";
import { ProjectConfig } from "./project.js";
import {
    LANCEDB_TABLE_NAME,
    TableFieldRow,
    TableRow,
    VectorTableRecord,
    buildTableEmbeddingText,
    generateEmbeddingsBatch,
    getLanceDbPath,
    getSqliteDbPath,
    sanitizeText,
    touchLanceDbTimestamp
} from "./vectorDb.js";

/**
 * Combined mapping from negative NetSuite internal record type IDs (e.g. "-2", "-30", "-112")
 * to canonical Records Catalog / SuiteQL table IDs.
 */
export const NATIVE_RECORD_ID_MAP: Record<string, string> = (() => {
    const baseMap: Record<string, string> = {
        "-2": "customer",
        "-3": "vendor",
        "-4": "employee",
        "-5": "partner",
        "-6": "contact",
        "-7": "job",
        "-8": "entitygroup",
        "-9": "entity",
        "-10": "item",
        "-20": "calendarevent",
        "-21": "task",
        "-22": "phonecall",
        "-23": "supportcase",
        "-24": "campaign",
        "-25": "solution",
        "-26": "issue",
        "-27": "projecttask",
        "-28": "resourceallocation",
        "-29": "resourceallocation",
        "-30": "transaction",
        "-31": "opportunity",
        "-33": "note",
        "-34": "topic",
        "-36": "manufacturingoperationtask",
        "-100": "transactiontype",
        "-101": "classification",
        "-102": "department",
        "-103": "location",
        "-104": "entitystatus",
        "-105": "accountingperiod",
        "-106": "itemtype",
        "-108": "competitor",
        "-109": "customercategory",
        "-110": "vendorcategory",
        "-111": "employeetype",
        "-112": "account",
        "-113": "productversion",
        "-114": "productbuild",
        "-115": "product",
        "-116": "module",
        "-117": "subsidiary",
        "-118": "role",
        "-119": "savedsearch",
        "-120": "emailtemplate",
        "-121": "promotioncode",
        "-122": "currency",
        "-124": "customfield",
        "-126": "expensecategory",
        "-127": "expensecategory",
        "-128": "salestaxitem",
        "-131": "payrollitem",
        "-132": "revrecschedule",
        "-135": "taxgroup",
        "-139": "billingclass",
        "-141": "billingschedule",
        "-142": "campaignaudience",
        "-144": "campaigncategory",
        "-145": "campaignchannel",
        "-147": "campaignfamily",
        "-148": "campaignoffer",
        "-150": "campaignsearch",
        "-151": "supportcaseissue",
        "-152": "supportcaseorigin",
        "-153": "supportcasepriority",
        "-155": "costcategory",
        "-157": "contactrole",
        "-158": "contactcategory",
        "-161": "customermessage",
        "-162": "couponcode",
        "-163": "customermessage",
        "-177": "jobtype",
        "-180": "notetype",
        "-181": "othernamecategory",
        "-182": "partnercategory",
        "-183": "paymentmethod",
        "-186": "pricelevel",
        "-187": "pricinggroup",
        "-188": "salesrole",
        "-189": "taxacct",
        "-190": "taxtype",
        "-191": "salesrole",
        "-192": "shipitem",
        "-193": "shippingpackage",
        "-199": "term",
        "-201": "unitstype",
        "-203": "winlossreason",
        "-221": "taxschedule",
        "-223": "taxperiod",
        "-225": "nexus",
        "-242": "bin",
        "-245": "shippingstatus",
        "-246": "itemdemandplan",
        "-247": "itemdemandplan",
        "-248": "itemsupplyplan",
        "-250": "globalaccountmapping",
        "-251": "itemaccountmapping",
        "-253": "globalaccountmapping",
        "-254": "apppackage",
        "-255": "appdefinition",
        "-256": "timebill",
        "-257": "timebill",
        "-260": "inventorydetail",
        "-265": "payrollitem",
        "-266": "inventorynumber",
        "-281": "timesheet",
        "-282": "revrectemplate",
        "-289": "address",
        "-290": "charge",
        "-292": "timesheet",
        "-293": "manufacturingrouting",
        "-294": "manufacturingcosttemplate",
        "-295": "timeentry",
        "-303": "note",
        "-305": "genericresource",
        "-322": "consolidatedexchangerate",
        "-332": "fairvalueprice",
        "-333": "billingaccount",
        "-338": "billingratecard",
        "-362": "usage",
        "-365": "subscription",
        "-366": "subscriptionline",
        "-367": "subscriptionplan",
        "-368": "priceplan",
        "-369": "pricebook",
        "-371": "usage",
        "-383": "subscriptionterm",
        "-396": "budgetcategory",
        "-400": "nexus",
        "-402": "inboundshipment",
        "-405": "merchandisehierarchynode",
        "-420": "budgetimport",
        "-421": "bomrevision",
        "-422": "bom",
        "-423": "bomrevision",
        "-442": "itemcollection",
        "-508": "itemlocationconfiguration",
        "-538": "paymentcard",
        "-539": "paymentcardtoken",
        "-540": "generaltoken"
    };

    for (const [name, numId] of Object.entries(standardRecordSdfIds)) {
        const key = String(numId);
        if (!baseMap[key] && name === name.toLowerCase()) {
            baseMap[key] = name === "class" ? "classification" : name;
        }
    }

    return baseMap;
})();

export interface SchemaFieldJoin {
    id: string;
    label: string;
    joinPairs: Array<{ id: string; label: string }>;
}

export interface SchemaFieldEntry {
    id: string;
    label: string;
    description: string;
    fieldType: string;
    joins: SchemaFieldJoin[] | null;
}

export interface CustomTableEntry {
    id: string;
    label: string;
    description: string;
    is_custom: number;
    include_name: number;
}

export interface CustomSchemaSyncStats {
    total: number;
    added: number;
    updated: number;
    removed: number;
    totalCustomRecordFields: number;
    nativeTablesUpdated: number;
    nativeCustomFieldsSynced: number;
}

export const STANDARD_CUSTOM_RECORD_FIELDS: SchemaFieldEntry[] = [
    {
        id: "id",
        label: "Internal ID",
        description: "Record internal identifier",
        fieldType: "INTEGER",
        joins: null
    },
    {
        id: "name",
        label: "Name",
        description: "Record name or number",
        fieldType: "TEXT",
        joins: null
    },
    {
        id: "isinactive",
        label: "Inactive",
        description: "Is record inactive",
        fieldType: "CHECKBOX",
        joins: null
    },
    {
        id: "created",
        label: "Date Created",
        description: "Timestamp created",
        fieldType: "DATETIME",
        joins: null
    },
    {
        id: "lastmodified",
        label: "Last Modified",
        description: "Timestamp last modified",
        fieldType: "DATETIME",
        joins: null
    },
    {
        id: "owner",
        label: "Owner",
        description: "Record owner",
        fieldType: "SELECT",
        joins: null
    }
];

const SUITEQL_PAGE_SIZE = 4000;

/**
 * Executes a SuiteQL query (with optional explicit credentials) and automatically
 * paginates using ROWNUM / inline subquery if the result count reaches the page size.
 */
export async function executeSuiteQLRows(
    sql: string,
    creds?: Record<string, any>
): Promise<Record<string, any>[]> {
    const runSingle = async (q: string): Promise<Record<string, any>[]> => {
        const payload = { action: "RUN_SUITE_QL", query: q };
        const response = creds
            ? await callNetsuiteRestletWithCredentials(creds, payload)
            : await callNetsuiteRestlet(payload);

        if (!response || response.success === false) {
            throw new Error(response?.errorMessage || "SuiteQL execution failed.");
        }
        return Array.isArray(response.results) ? response.results : [];
    };

    const allRows: Record<string, any>[] = [];
    let offset = 0;

    while (true) {
        const pagedSql = `SELECT * FROM (SELECT ROWNUM AS _rn, q.* FROM (${sql}) q) WHERE _rn > ${offset} AND _rn <= ${offset + SUITEQL_PAGE_SIZE}`;
        let batch: Record<string, any>[];
        try {
            batch = await runSingle(pagedSql);
        } catch {
            // Fallback to unpaged execution if the inner SQL syntax does not wrap cleanly
            if (offset === 0) {
                return await runSingle(sql);
            }
            break;
        }

        for (const row of batch) {
            delete row._rn;
            allRows.push(row);
        }

        if (batch.length < SUITEQL_PAGE_SIZE) {
            break;
        }
        offset += SUITEQL_PAGE_SIZE;
    }

    return allRows;
}

/**
 * Builds the `joins` metadata array for a custom field row when the field is a List/Record or Multiple Select.
 */
export function buildCustomFieldJoinData(
    tableId: string,
    fieldId: string,
    fieldTypeRaw: string,
    targetCustomTableRaw: string | null | undefined,
    targetRecordIdRaw: string | number | null | undefined,
    targetLabelRaw: string | null | undefined
): SchemaFieldJoin[] | null {
    const fType = (fieldTypeRaw || "").trim().toLowerCase();
    const isListRecord = fType === "list/record" || fType === "select";
    const isMultiSelect = fType === "multiple select" || fType === "multiselect";
    const isJoin = isListRecord || isMultiSelect;

    if (!isJoin) {
        return null;
    }

    const targetLabel = (targetLabelRaw || "").trim();
    const targetCustomTable = (targetCustomTableRaw || "").trim().toLowerCase();
    const targetRecordIdStr = targetRecordIdRaw != null ? String(targetRecordIdRaw).trim() : "";

    if (isMultiSelect) {
        const intermediateTable = `map_${tableId}_${fieldId}`;
        return [
            {
                id: intermediateTable,
                label: targetLabel ? `Map (${targetLabel})` : intermediateTable,
                joinPairs: [
                    {
                        id: "mapone",
                        label: "Map One"
                    }
                ]
            }
        ];
    }

    const targetId =
        targetCustomTable ||
        NATIVE_RECORD_ID_MAP[targetRecordIdStr] ||
        (targetLabel ? targetLabel.toLowerCase().replace(/\s+/g, "_") : "");

    if (!targetId) {
        return null;
    }

    return [
        {
            id: targetId,
            label: targetLabel,
            joinPairs: [
                {
                    id: "id",
                    label: "Internal ID"
                }
            ]
        }
    ];
}

const DEFAULT_ENTITY_TABLES = [
    "customer",
    "vendor",
    "employee",
    "contact",
    "partner",
    "job",
    "entitygroup",
    "genericresource",
    "othername",
    "entity"
];

const DEFAULT_CRM_TABLES = [
    "supportcase",
    "task",
    "phonecall",
    "calendarevent",
    "campaign",
    "issue",
    "solution",
    "projecttask"
];

/**
 * Resolves the target native table ID(s) in the Records Catalog SQLite database
 * for a standalone (non-custom-record) custom field.
 */
export function resolveNativeTargetTablesForCustomField(row: {
    id?: string;
    fieldcategory?: string;
    recordtype?: string | number | null;
    recordtypename?: string | null;
}): string[] {
    const fieldId = String(row.id || "").trim().toLowerCase();
    const fieldCategory = String(row.fieldcategory || "").trim().toUpperCase();
    const recordTypeStr = row.recordtype != null ? String(row.recordtype).trim() : "";
    const recordTypeName = String(row.recordtypename || "").trim().toLowerCase();

    // 1. If RecordType is a negative NetSuite record ID (e.g. -112 for account on OTHER custom fields)
    if (recordTypeStr && NATIVE_RECORD_ID_MAP[recordTypeStr]) {
        return [NATIVE_RECORD_ID_MAP[recordTypeStr]];
    }

    if (recordTypeName) {
        const normalizedName = recordTypeName.replace(/[\s_-]+/g, "");
        if (normalizedName === "class" || normalizedName === "classification") {
            return ["classification"];
        }
        const sdfId = standardRecordSdfIds[recordTypeName] ?? standardRecordSdfIds[normalizedName];
        if (sdfId !== undefined && NATIVE_RECORD_ID_MAP[String(sdfId)]) {
            return [NATIVE_RECORD_ID_MAP[String(sdfId)]];
        }
    }

    // 2. Map by FieldType / scriptId prefix
    if (fieldCategory === "BODY" || fieldId.startsWith("custbody_")) {
        return ["transaction"];
    }

    if (
        fieldCategory === "COLUMN" ||
        fieldCategory === "ITEMOPTION" ||
        fieldId.startsWith("custcol_")
    ) {
        return ["transactionline"];
    }

    if (fieldCategory === "ITEM" || fieldId.startsWith("custitem_")) {
        return ["item"];
    }

    if (fieldCategory === "ITEMNUMBER" || fieldId.startsWith("custitemnumber_")) {
        return ["inventorynumber"];
    }

    if (fieldCategory === "ENTITY" || fieldId.startsWith("custentity_")) {
        return DEFAULT_ENTITY_TABLES;
    }

    if (fieldCategory === "EVENT" || fieldCategory === "CRM" || fieldId.startsWith("custevent_")) {
        return DEFAULT_CRM_TABLES;
    }

    return [];
}

/**
 * Resolves the target native table ID(s) from a known `UpsertCustomFieldInput` definition
 * (using explicit `appliesTo` or `recordType` when provided).
 */
export function resolveTargetNativeTablesFromUpsertInput(input: UpsertCustomFieldInput): string[] {
    const category: CustomFieldCategory = input.fieldCategory;

    if (category === "transaction_body") {
        return ["transaction"];
    }
    if (category === "transaction_line" || category === "item_option") {
        return ["transactionline"];
    }
    if (category === "item") {
        return ["item"];
    }
    if (category === "item_number") {
        return ["inventorynumber"];
    }
    if (category === "other_record") {
        if (input.recordType) {
            const raw = input.recordType.trim().toLowerCase();
            if (NATIVE_RECORD_ID_MAP[raw]) {
                return [NATIVE_RECORD_ID_MAP[raw]];
            }
            const clean = raw.replace(/[\s_-]+/g, "");
            if (clean === "class" || clean === "classification") {
                return ["classification"];
            }
            const sdfId = standardRecordSdfIds[raw] ?? standardRecordSdfIds[clean];
            if (sdfId !== undefined && NATIVE_RECORD_ID_MAP[String(sdfId)]) {
                return [NATIVE_RECORD_ID_MAP[String(sdfId)]];
            }
            return [raw];
        }
        return [];
    }
    if (category === "entity") {
        if (input.appliesTo && input.appliesTo.length > 0) {
            const tags = resolveAppliesToTags("entity", input.appliesTo);
            const tables = new Set<string>(["entity"]);
            if (tags.appliestocustomer) tables.add("customer");
            if (tags.appliestovendor) tables.add("vendor");
            if (tags.appliestoemployee) tables.add("employee");
            if (tags.appliestocontact) tables.add("contact");
            if (tags.appliestopartner) tables.add("partner");
            if (tags.appliestoproject) tables.add("job");
            if (tags.appliestogroup) tables.add("entitygroup");
            if (tags.appliestogenericrsrc) tables.add("genericresource");
            if (tags.appliestopricelist) tables.add("othername");
            return Array.from(tables);
        }
        return DEFAULT_ENTITY_TABLES;
    }
    if (category === "crm") {
        if (input.appliesTo && input.appliesTo.length > 0) {
            const tags = resolveAppliesToTags("crm", input.appliesTo);
            const tables = new Set<string>();
            if (tags.appliestocase) tables.add("supportcase");
            if (tags.appliestotask) {
                tables.add("task");
                tables.add("projecttask");
            }
            if (tags.appliestophonecall) tables.add("phonecall");
            if (tags.appliestoevent) tables.add("calendarevent");
            if (tags.appliestocampaign) tables.add("campaign");
            if (tags.appliestoissue) tables.add("issue");
            if (tags.appliestosolution) tables.add("solution");
            if (tables.size > 0) {
                return Array.from(tables);
            }
        }
        return DEFAULT_CRM_TABLES;
    }

    return [];
}

/**
 * Ensures the SQLite database has the latest schema columns and busy timeout configured.
 */
async function ensureSqliteSchemaMigrations(db: any): Promise<void> {
    try {
        await db.exec("PRAGMA busy_timeout = 5000;");
    } catch {}
    try {
        await db.exec("ALTER TABLE tables ADD COLUMN description TEXT;");
    } catch {}
    try {
        await db.exec("ALTER TABLE tables ADD COLUMN is_custom INTEGER DEFAULT 0;");
    } catch {}
    try {
        await db.exec("ALTER TABLE tables ADD COLUMN include_name INTEGER DEFAULT 1;");
    } catch {}
    try {
        await db.exec("ALTER TABLE tablefields ADD COLUMN description TEXT;");
    } catch {}
    try {
        await db.exec("ALTER TABLE tablefields ADD COLUMN fieldtype TEXT;");
    } catch {}
}

/**
 * Extracts all Custom Record Types and all Custom Fields (both custom record fields
 * and standalone custom fields on native tables) via SuiteQL.
 */
export async function extractAllCustomSchemaViaSuiteQL(creds?: Record<string, any>): Promise<{
    customTables: CustomTableEntry[];
    customRecordFieldsByTable: Record<string, SchemaFieldEntry[]>;
    nativeCustomFieldsByTable: Record<string, SchemaFieldEntry[]>;
}> {
    // 1. Fetch Custom Record Types
    const tablesSqlWithAi = `
        SELECT
            LOWER(ScriptID) AS id,
            Name AS label,
            NVL(aidescription, Description) AS description,
            IncludeName AS includename
        FROM
            CustomRecordType
        ORDER BY
            ScriptID
    `;
    const tablesSqlFallback = `
        SELECT
            LOWER(ScriptID) AS id,
            Name AS label,
            Description AS description,
            IncludeName AS includename
        FROM
            CustomRecordType
        ORDER BY
            ScriptID
    `;

    let customTablesRaw: Record<string, any>[];
    try {
        customTablesRaw = await executeSuiteQLRows(tablesSqlWithAi, creds);
    } catch {
        customTablesRaw = await executeSuiteQLRows(tablesSqlFallback, creds);
    }

    // 2. Fetch all Custom Fields (LEFT JOIN CustomRecordType so both custom record fields and native fields are returned)
    const fieldsSqlWithAi = `
        SELECT
            LOWER(src.ScriptID) AS tableid,
            LOWER(cf.ScriptID) AS id,
            cf.Name AS label,
            NVL(cf.aidescription, cf.Description) AS description,
            cf.FieldValueType AS fieldtype,
            cf.FieldType AS fieldcategory,
            cf.RecordType AS recordtype,
            BUILTIN.DF(cf.RecordType) AS recordtypename,
            cf.FieldValueTypeRecord AS target_record_id,
            LOWER(NVL(tgt.ScriptID, tgt_list.ScriptID)) AS target_custom_table,
            BUILTIN.DF(cf.FieldValueTypeRecord) AS target_label
        FROM
            CustomField cf
        LEFT JOIN
            CustomRecordType src ON cf.RecordType = src.InternalID
        LEFT JOIN
            CustomRecordType tgt ON tgt.InternalID = cf.FieldValueTypeRecord
        LEFT JOIN
            CustomList tgt_list ON tgt_list.InternalID = cf.FieldValueTypeRecord
        ORDER BY
            cf.ScriptID
    `;
    const fieldsSqlFallback = `
        SELECT
            LOWER(src.ScriptID) AS tableid,
            LOWER(cf.ScriptID) AS id,
            cf.Name AS label,
            cf.Description AS description,
            cf.FieldValueType AS fieldtype,
            cf.FieldType AS fieldcategory,
            cf.RecordType AS recordtype,
            BUILTIN.DF(cf.RecordType) AS recordtypename,
            cf.FieldValueTypeRecord AS target_record_id,
            LOWER(NVL(tgt.ScriptID, tgt_list.ScriptID)) AS target_custom_table,
            BUILTIN.DF(cf.FieldValueTypeRecord) AS target_label
        FROM
            CustomField cf
        LEFT JOIN
            CustomRecordType src ON cf.RecordType = src.InternalID
        LEFT JOIN
            CustomRecordType tgt ON tgt.InternalID = cf.FieldValueTypeRecord
        LEFT JOIN
            CustomList tgt_list ON tgt_list.InternalID = cf.FieldValueTypeRecord
        ORDER BY
            cf.ScriptID
    `;

    let customFieldsRaw: Record<string, any>[];
    try {
        customFieldsRaw = await executeSuiteQLRows(fieldsSqlWithAi, creds);
    } catch {
        customFieldsRaw = await executeSuiteQLRows(fieldsSqlFallback, creds);
    }

    const customTables: CustomTableEntry[] = customTablesRaw
        .filter((r) => r.id)
        .map((r) => ({
            id: String(r.id).trim().toLowerCase(),
            label: r.label ? String(r.label) : String(r.id).trim().toLowerCase(),
            description: r.description ? String(r.description) : "",
            is_custom: 1,
            include_name: r.includename === "T" ? 1 : 0
        }));

    const customRecordFieldsByTable: Record<string, SchemaFieldEntry[]> = {};
    for (const t of customTables) {
        customRecordFieldsByTable[t.id] = STANDARD_CUSTOM_RECORD_FIELDS
            .filter((sf) => sf.id !== "name" || t.include_name === 1)
            .map((sf) => ({ ...sf }));
    }

    const nativeCustomFieldsByTable: Record<string, SchemaFieldEntry[]> = {};
    const seenNativeFieldPerTable = new Set<string>();

    for (const row of customFieldsRaw) {
        const fieldId = String(row.id || "").trim().toLowerCase();
        if (!fieldId) continue;

        const customTableId = row.tableid ? String(row.tableid).trim().toLowerCase() : "";

        if (customTableId) {
            if (!customRecordFieldsByTable[customTableId]) {
                customRecordFieldsByTable[customTableId] = [];
            }
            const joins = buildCustomFieldJoinData(
                customTableId,
                fieldId,
                row.fieldtype,
                row.target_custom_table,
                row.target_record_id,
                row.target_label
            );

            customRecordFieldsByTable[customTableId].push({
                id: fieldId,
                label: row.label ? String(row.label) : "",
                description: row.description ? String(row.description) : "",
                fieldType: row.fieldtype ? String(row.fieldtype) : "",
                joins
            });
        } else {
            const targetNativeTables = resolveNativeTargetTablesForCustomField({
                id: fieldId,
                fieldcategory: row.fieldcategory,
                recordtype: row.recordtype,
                recordtypename: row.recordtypename
            });

            for (const nativeTableId of targetNativeTables) {
                const dedupKey = `${nativeTableId}:${fieldId}`;
                if (seenNativeFieldPerTable.has(dedupKey)) continue;
                seenNativeFieldPerTable.add(dedupKey);

                if (!nativeCustomFieldsByTable[nativeTableId]) {
                    nativeCustomFieldsByTable[nativeTableId] = [];
                }

                const joins = buildCustomFieldJoinData(
                    nativeTableId,
                    fieldId,
                    row.fieldtype,
                    row.target_custom_table,
                    row.target_record_id,
                    row.target_label
                );

                nativeCustomFieldsByTable[nativeTableId].push({
                    id: fieldId,
                    label: row.label ? String(row.label) : "",
                    description: row.description ? String(row.description) : "",
                    fieldType: row.fieldtype ? String(row.fieldtype) : "",
                    joins
                });
            }
        }
    }

    return {
        customTables,
        customRecordFieldsByTable,
        nativeCustomFieldsByTable
    };
}

const NATIVE_CUSTOM_FIELD_WHERE_CLAUSE = `(
    LOWER(id) LIKE 'custbody_%'
    OR LOWER(id) LIKE 'custcol_%'
    OR LOWER(id) LIKE 'custentity_%'
    OR LOWER(id) LIKE 'custitem_%'
    OR LOWER(id) LIKE 'custevent_%'
    OR LOWER(id) LIKE 'custrecord_%'
    OR LOWER(id) LIKE 'custitemnumber_%'
)`;

/**
 * Syncs all Custom Record Types and all Custom Fields (including standalone custom fields on native tables)
 * in-place inside an existing environment SQLite database.
 */
export async function syncCustomSchemaInSqlite(
    sqlitePath: string,
    creds?: Record<string, any>
): Promise<CustomSchemaSyncStats> {
    await fs.access(sqlitePath);

    const { customTables, customRecordFieldsByTable, nativeCustomFieldsByTable } =
        await extractAllCustomSchemaViaSuiteQL(creds);

    const db = await open({
        filename: sqlitePath,
        driver: sqlite3.Database,
        mode: sqlite3.OPEN_READWRITE
    });

    try {
        await ensureSqliteSchemaMigrations(db);

        // Identify existing custom tables and existing native tables
        const existingRows = await db.all<{ id: string; is_custom: number | null }[]>(
            "SELECT LOWER(id) AS id, is_custom FROM tables"
        );

        const existingCustomIds = new Set<string>();
        const existingNativeIds = new Set<string>();

        for (const r of existingRows) {
            if (!r.id) continue;
            const idLower = String(r.id).toLowerCase();
            if (r.is_custom === 1 || idLower.startsWith("customrecord")) {
                existingCustomIds.add(idLower);
            } else {
                existingNativeIds.add(idLower);
            }
        }

        const currentCustomIds = new Set(customTables.map((t) => t.id.toLowerCase()));

        let removedCount = 0;
        for (const id of existingCustomIds) {
            if (!currentCustomIds.has(id)) {
                removedCount++;
            }
        }

        let addedCount = 0;
        for (const id of currentCustomIds) {
            if (!existingCustomIds.has(id)) {
                addedCount++;
            }
        }

        const updatedCount = customTables.length - addedCount;
        let totalCustomRecordFields = 0;
        let nativeTablesUpdated = 0;
        let nativeCustomFieldsSynced = 0;

        await db.exec("BEGIN TRANSACTION;");
        try {
            // 1. Delete existing custom record tables and their fields
            await db.exec(
                "DELETE FROM tablefields WHERE LOWER(tableid) IN (SELECT LOWER(id) FROM tables WHERE is_custom = 1 OR LOWER(id) LIKE 'customrecord%') OR LOWER(tableid) LIKE 'customrecord%';"
            );
            await db.exec(
                "DELETE FROM tables WHERE is_custom = 1 OR LOWER(id) LIKE 'customrecord%';"
            );

            // 2. Insert all current custom record tables
            const stmtTable = await db.prepare(
                "INSERT OR REPLACE INTO tables (id, label, description, is_custom, include_name) VALUES (?, ?, ?, ?, ?)"
            );
            try {
                for (const t of customTables) {
                    await stmtTable.run(
                        t.id,
                        t.label || "",
                        t.description || "",
                        1,
                        t.include_name !== undefined ? t.include_name : 1
                    );
                }
            } finally {
                await stmtTable.finalize();
            }

            // 3. Insert all custom record fields
            const stmtField = await db.prepare(
                "INSERT INTO tablefields (tableid, id, label, description, joins, fieldtype) VALUES (?, ?, ?, ?, ?, ?)"
            );
            try {
                for (const [tableId, fields] of Object.entries(customRecordFieldsByTable)) {
                    for (const f of fields) {
                        const joinsStr =
                            f.joins && f.joins.length > 0 ? JSON.stringify(f.joins) : null;
                        await stmtField.run(
                            tableId,
                            f.id,
                            f.label || "",
                            f.description || "",
                            joinsStr,
                            f.fieldType || ""
                        );
                        totalCustomRecordFields++;
                    }
                }

                // 4. Refresh custom fields on native tables that exist in `tables`
                await db.exec(
                    `DELETE FROM tablefields WHERE NOT (LOWER(tableid) LIKE 'customrecord%') AND ${NATIVE_CUSTOM_FIELD_WHERE_CLAUSE};`
                );

                for (const [nativeTableId, fields] of Object.entries(nativeCustomFieldsByTable)) {
                    if (!existingNativeIds.has(nativeTableId)) {
                        continue;
                    }
                    if (fields.length === 0) continue;
                    nativeTablesUpdated++;
                    for (const f of fields) {
                        const joinsStr =
                            f.joins && f.joins.length > 0 ? JSON.stringify(f.joins) : null;
                        await stmtField.run(
                            nativeTableId,
                            f.id,
                            f.label || "",
                            f.description || "",
                            joinsStr,
                            f.fieldType || ""
                        );
                        nativeCustomFieldsSynced++;
                    }
                }
            } finally {
                await stmtField.finalize();
            }

            await db.exec("COMMIT;");
        } catch (txErr) {
            try {
                await db.exec("ROLLBACK;");
            } catch {}
            throw txErr;
        }

        return {
            total: customTables.length,
            added: addedCount,
            updated: updatedCount,
            removed: removedCount,
            totalCustomRecordFields,
            nativeTablesUpdated,
            nativeCustomFieldsSynced
        };
    } finally {
        await db.close();
    }
}

/**
 * Targeted sync of a single Custom Record Type (`customrecord_*`) into `<environment>.db` via SuiteQL.
 */
export async function syncSingleCustomRecordInSqlite(
    sqlitePath: string,
    scriptIdRaw: string,
    creds?: Record<string, any>
): Promise<{ tableId: string; fieldCount: number }> {
    await fs.access(sqlitePath);
    const tableId = scriptIdRaw.trim().toLowerCase();
    const escapedId = tableId.replace(/'/g, "''");

    const tSqlWithAi = `
        SELECT ScriptID AS id, Name AS label, NVL(aidescription, Description) AS description, IncludeName AS includename
        FROM CustomRecordType
        WHERE LOWER(ScriptID) = '${escapedId}'
    `;
    const tSqlFallback = `
        SELECT ScriptID AS id, Name AS label, Description AS description, IncludeName AS includename
        FROM CustomRecordType
        WHERE LOWER(ScriptID) = '${escapedId}'
    `;

    let tRows: Record<string, any>[];
    try {
        tRows = await executeSuiteQLRows(tSqlWithAi, creds);
    } catch {
        tRows = await executeSuiteQLRows(tSqlFallback, creds);
    }

    let tableLabel = tableId;
    let tableDescription = "";
    let includeName = 1;

    if (tRows.length > 0) {
        tableLabel = tRows[0].label ? String(tRows[0].label) : tableId;
        tableDescription = tRows[0].description ? String(tRows[0].description) : "";
        includeName = tRows[0].includename === "T" ? 1 : 0;
    }

    const fSqlWithAi = `
        SELECT
            LOWER(cf.ScriptID) AS id,
            cf.Name AS label,
            NVL(cf.aidescription, cf.Description) AS description,
            cf.FieldValueType AS fieldtype,
            cf.FieldValueTypeRecord AS target_record_id,
            LOWER(NVL(tgt.ScriptID, tgt_list.ScriptID)) AS target_custom_table,
            BUILTIN.DF(cf.FieldValueTypeRecord) AS target_label
        FROM CustomField cf
        INNER JOIN CustomRecordType src ON cf.RecordType = src.InternalID
        LEFT JOIN CustomRecordType tgt ON tgt.InternalID = cf.FieldValueTypeRecord
        LEFT JOIN CustomList tgt_list ON tgt_list.InternalID = cf.FieldValueTypeRecord
        WHERE LOWER(src.ScriptID) = '${escapedId}'
        ORDER BY cf.ScriptID
    `;
    const fSqlFallback = `
        SELECT
            LOWER(cf.ScriptID) AS id,
            cf.Name AS label,
            cf.Description AS description,
            cf.FieldValueType AS fieldtype,
            cf.FieldValueTypeRecord AS target_record_id,
            LOWER(NVL(tgt.ScriptID, tgt_list.ScriptID)) AS target_custom_table,
            BUILTIN.DF(cf.FieldValueTypeRecord) AS target_label
        FROM CustomField cf
        INNER JOIN CustomRecordType src ON cf.RecordType = src.InternalID
        LEFT JOIN CustomRecordType tgt ON tgt.InternalID = cf.FieldValueTypeRecord
        LEFT JOIN CustomList tgt_list ON tgt_list.InternalID = cf.FieldValueTypeRecord
        WHERE LOWER(src.ScriptID) = '${escapedId}'
        ORDER BY cf.ScriptID
    `;

    let fRows: Record<string, any>[];
    try {
        fRows = await executeSuiteQLRows(fSqlWithAi, creds);
    } catch {
        fRows = await executeSuiteQLRows(fSqlFallback, creds);
    }

    const baseFields: SchemaFieldEntry[] = STANDARD_CUSTOM_RECORD_FIELDS
        .filter((sf) => sf.id !== "name" || includeName === 1)
        .map((sf) => ({ ...sf }));

    const customFieldsFetched: SchemaFieldEntry[] = fRows
        .filter((cf) => cf.id)
        .map((cf) => {
            const fieldId = String(cf.id).trim().toLowerCase();
            const joins = buildCustomFieldJoinData(
                tableId,
                fieldId,
                cf.fieldtype,
                cf.target_custom_table,
                cf.target_record_id,
                cf.target_label
            );
            return {
                id: fieldId,
                label: cf.label ? String(cf.label) : "",
                description: cf.description ? String(cf.description) : "",
                fieldType: cf.fieldtype ? String(cf.fieldtype) : "",
                joins
            };
        });

    const allFields = [...baseFields, ...customFieldsFetched];

    const db = await open({
        filename: sqlitePath,
        driver: sqlite3.Database,
        mode: sqlite3.OPEN_READWRITE
    });

    try {
        await ensureSqliteSchemaMigrations(db);
        await db.exec("BEGIN TRANSACTION;");
        try {
            await db.run(
                "INSERT OR REPLACE INTO tables (id, label, description, is_custom, include_name) VALUES (?, ?, ?, ?, ?)",
                [tableId, tableLabel, tableDescription, 1, includeName]
            );
            await db.run("DELETE FROM tablefields WHERE LOWER(tableid) = ?", [tableId]);

            const stmtField = await db.prepare(
                "INSERT INTO tablefields (tableid, id, label, description, joins, fieldtype) VALUES (?, ?, ?, ?, ?, ?)"
            );
            try {
                for (const f of allFields) {
                    const joinsStr = f.joins && f.joins.length > 0 ? JSON.stringify(f.joins) : null;
                    await stmtField.run(
                        tableId,
                        f.id,
                        f.label || "",
                        f.description || "",
                        joinsStr,
                        f.fieldType || ""
                    );
                }
            } finally {
                await stmtField.finalize();
            }

            await db.exec("COMMIT;");
        } catch (txErr) {
            try {
                await db.exec("ROLLBACK;");
            } catch {}
            throw txErr;
        }
    } finally {
        await db.close();
    }

    return { tableId, fieldCount: allFields.length };
}

/**
 * Targeted sync of specific standalone Custom Fields (`custbody_*`, `custcol_*`, `custentity_*`, etc.)
 * into their target native tables inside `<environment>.db`.
 */
export async function syncSpecificNativeCustomFieldsInSqlite(
    sqlitePath: string,
    fieldInputs: UpsertCustomFieldInput[],
    creds?: Record<string, any>
): Promise<{ updatedTables: string[]; syncedFieldsCount: number }> {
    await fs.access(sqlitePath);

    const scriptIds = Array.from(
        new Set(fieldInputs.map((f) => f.scriptId.trim().toLowerCase()).filter(Boolean))
    );
    if (scriptIds.length === 0) {
        return { updatedTables: [], syncedFieldsCount: 0 };
    }

    const sqlInList = scriptIds.map((id) => `'${id.replace(/'/g, "''")}'`).join(", ");
    const fSqlWithAi = `
        SELECT
            LOWER(cf.ScriptID) AS id,
            cf.Name AS label,
            NVL(cf.aidescription, cf.Description) AS description,
            cf.FieldValueType AS fieldtype,
            cf.FieldType AS fieldcategory,
            cf.RecordType AS recordtype,
            BUILTIN.DF(cf.RecordType) AS recordtypename,
            cf.FieldValueTypeRecord AS target_record_id,
            LOWER(NVL(tgt.ScriptID, tgt_list.ScriptID)) AS target_custom_table,
            BUILTIN.DF(cf.FieldValueTypeRecord) AS target_label
        FROM CustomField cf
        LEFT JOIN CustomRecordType tgt ON tgt.InternalID = cf.FieldValueTypeRecord
        LEFT JOIN CustomList tgt_list ON tgt_list.InternalID = cf.FieldValueTypeRecord
        WHERE LOWER(cf.ScriptID) IN (${sqlInList})
    `;
    const fSqlFallback = `
        SELECT
            LOWER(cf.ScriptID) AS id,
            cf.Name AS label,
            cf.Description AS description,
            cf.FieldValueType AS fieldtype,
            cf.FieldType AS fieldcategory,
            cf.RecordType AS recordtype,
            BUILTIN.DF(cf.RecordType) AS recordtypename,
            cf.FieldValueTypeRecord AS target_record_id,
            LOWER(NVL(tgt.ScriptID, tgt_list.ScriptID)) AS target_custom_table,
            BUILTIN.DF(cf.FieldValueTypeRecord) AS target_label
        FROM CustomField cf
        LEFT JOIN CustomRecordType tgt ON tgt.InternalID = cf.FieldValueTypeRecord
        LEFT JOIN CustomList tgt_list ON tgt_list.InternalID = cf.FieldValueTypeRecord
        WHERE LOWER(cf.ScriptID) IN (${sqlInList})
    `;

    let fRows: Record<string, any>[];
    try {
        fRows = await executeSuiteQLRows(fSqlWithAi, creds);
    } catch {
        fRows = await executeSuiteQLRows(fSqlFallback, creds);
    }

    const rowByScriptId = new Map<string, Record<string, any>>();
    for (const r of fRows) {
        if (r.id) {
            rowByScriptId.set(String(r.id).trim().toLowerCase(), r);
        }
    }

    const db = await open({
        filename: sqlitePath,
        driver: sqlite3.Database,
        mode: sqlite3.OPEN_READWRITE
    });

    try {
        await ensureSqliteSchemaMigrations(db);

        const existingNativeRows = await db.all<{ id: string }[]>(
            "SELECT LOWER(id) AS id FROM tables WHERE (is_custom = 0 OR is_custom IS NULL) AND NOT (LOWER(id) LIKE 'customrecord%')"
        );
        const existingNativeSet = new Set(existingNativeRows.map((r) => String(r.id).toLowerCase()));

        const touchedTables = new Set<string>();
        let syncedFieldsCount = 0;

        await db.exec("BEGIN TRANSACTION;");
        try {
            const stmtField = await db.prepare(
                "INSERT INTO tablefields (tableid, id, label, description, joins, fieldtype) VALUES (?, ?, ?, ?, ?, ?)"
            );
            try {
                for (const input of fieldInputs) {
                    const fieldId = input.scriptId.trim().toLowerCase();
                    const suiteQlRow = rowByScriptId.get(fieldId);

                    let candidateTables = resolveTargetNativeTablesFromUpsertInput(input);
                    if (candidateTables.length === 0 && suiteQlRow) {
                        candidateTables = resolveNativeTargetTablesForCustomField({
                            id: fieldId,
                            fieldcategory: suiteQlRow.fieldcategory,
                            recordtype: suiteQlRow.recordtype,
                            recordtypename: suiteQlRow.recordtypename
                        });
                    }

                    const targetTables = candidateTables.filter((t) => existingNativeSet.has(t));
                    if (targetTables.length === 0) continue;

                    const label =
                        (suiteQlRow?.label ? String(suiteQlRow.label) : input.label) || fieldId;
                    const description =
                        (suiteQlRow?.description
                            ? String(suiteQlRow.description)
                            : input.description || input.helpText) || "";
                    const fieldType =
                        (suiteQlRow?.fieldtype ? String(suiteQlRow.fieldtype) : input.type) || "";

                    for (const tableId of targetTables) {
                        await db.run(
                            "DELETE FROM tablefields WHERE LOWER(tableid) = ? AND LOWER(id) = ?",
                            [tableId, fieldId]
                        );

                        const joins = suiteQlRow
                            ? buildCustomFieldJoinData(
                                  tableId,
                                  fieldId,
                                  suiteQlRow.fieldtype,
                                  suiteQlRow.target_custom_table,
                                  suiteQlRow.target_record_id,
                                  suiteQlRow.target_label
                              )
                            : null;
                        const joinsStr = joins && joins.length > 0 ? JSON.stringify(joins) : null;

                        await stmtField.run(tableId, fieldId, label, description, joinsStr, fieldType);
                        touchedTables.add(tableId);
                    }
                    syncedFieldsCount++;
                }
            } finally {
                await stmtField.finalize();
            }

            await db.exec("COMMIT;");
        } catch (txErr) {
            try {
                await db.exec("ROLLBACK;");
            } catch {}
            throw txErr;
        }

        return {
            updatedTables: Array.from(touchedTables),
            syncedFieldsCount
        };
    } finally {
        await db.close();
    }
}

/**
 * Incrementally updates (re-embeds and upserts) specific table IDs inside an existing LanceDB
 * vector database (`<environment>.lance`) without rebuilding the entire database.
 */
export async function updateTablesInLanceDb(
    sqlitePath: string,
    lancePath: string,
    tableIds: string[]
): Promise<{ updatedCount: number }> {
    const uniqueTableIds = Array.from(
        new Set(tableIds.map((id) => id.trim().toLowerCase()).filter(Boolean))
    );
    if (uniqueTableIds.length === 0) {
        return { updatedCount: 0 };
    }

    await fs.access(sqlitePath);
    await fs.access(lancePath);

    const db = await open({
        filename: sqlitePath,
        driver: sqlite3.Database,
        mode: sqlite3.OPEN_READONLY
    });

    const prepared: Array<{ table: TableRow; text: string; columnsSummary: string }> = [];

    try {
        await db.exec("PRAGMA busy_timeout = 5000;");
        const placeholders = uniqueTableIds.map(() => "?").join(", ");
        const tableRows = await db.all<TableRow[]>(
            `SELECT id, label, description, is_custom, include_name FROM tables WHERE LOWER(id) IN (${placeholders})`,
            uniqueTableIds
        );
        const fieldRows = await db.all<TableFieldRow[]>(
            `SELECT tableid, id, label, description, fieldtype FROM tablefields WHERE LOWER(tableid) IN (${placeholders})`,
            uniqueTableIds
        );

        const fieldsByTable = new Map<string, TableFieldRow[]>();
        for (const f of fieldRows) {
            if (!f.tableid) continue;
            const key = f.tableid.toLowerCase();
            let list = fieldsByTable.get(key);
            if (!list) {
                list = [];
                fieldsByTable.set(key, list);
            }
            list.push(f);
        }

        for (const table of tableRows) {
            const fields = fieldsByTable.get(table.id.toLowerCase());
            if (!fields || fields.length === 0) continue;
            const { text, columnsSummary } = buildTableEmbeddingText(table, fields);
            prepared.push({ table, text, columnsSummary });
        }
    } finally {
        await db.close();
    }

    if (prepared.length === 0) {
        return { updatedCount: 0 };
    }

    const vectors = await generateEmbeddingsBatch(
        prepared.map((item) => item.text),
        32
    );

    const records: VectorTableRecord[] = prepared.map((item, idx) => ({
        id: sanitizeText(item.table.id),
        label: sanitizeText(item.table.label) || sanitizeText(item.table.id),
        description: sanitizeText(item.table.description),
        is_custom: Boolean(item.table.is_custom),
        include_name:
            item.table.include_name === undefined || item.table.include_name === null
                ? true
                : Boolean(item.table.include_name),
        columns_summary: item.columnsSummary,
        text: item.text,
        vector: vectors[idx]
    }));

    const vectordb = await lancedb.connect(lancePath);
    try {
        const table = await vectordb.openTable(LANCEDB_TABLE_NAME);

        for (const rec of records) {
            const safeId = rec.id.replace(/'/g, "''");
            await table.delete(`id = '${safeId}'`);
        }
        await table.add(records);

        try {
            await table.optimize({ cleanupOlderThan: new Date() });
        } catch {
            // Ignore optimization errors
        }
    } finally {
        try {
            vectordb.close();
        } catch {
            // Ignore close errors
        }
    }

    await touchLanceDbTimestamp(lancePath);

    return { updatedCount: records.length };
}

/**
 * Runs post-upsert schema and vector database synchronization when enabled in `ProjectConfig`
 * (`autoSyncCustomSchemaToSqlite` and `autoRebuildVectorDbOnSchemaSync`).
 */
export async function runPostUpsertSchemaSyncIfEnabled(args: {
    projectConfig: ProjectConfig;
    customRecordScriptId?: string;
    customFieldInputs?: UpsertCustomFieldInput[];
}): Promise<string> {
    const { projectConfig, customRecordScriptId, customFieldInputs } = args;
    if (projectConfig.autoSyncCustomSchemaToSqlite !== true) {
        return "";
    }

    let environment: string;
    try {
        environment = await getActiveEnvironment();
    } catch {
        return "";
    }

    const sqlitePath = getSqliteDbPath(environment);
    try {
        await fs.access(sqlitePath);
    } catch {
        return `\n[Schema Sync: Skipped automatic SQLite sync because '${environment}.db' does not exist yet.]`;
    }

    const notes: string[] = [];
    let modifiedTableIds: string[] = [];

    try {
        if (customRecordScriptId) {
            const { tableId, fieldCount } = await syncSingleCustomRecordInSqlite(
                sqlitePath,
                customRecordScriptId
            );
            modifiedTableIds = [tableId];
            notes.push(
                `[Schema Sync: Synced '${tableId}' (${fieldCount} fields) in '${environment}.db']`
            );
        } else if (customFieldInputs && customFieldInputs.length > 0) {
            const { updatedTables, syncedFieldsCount } =
                await syncSpecificNativeCustomFieldsInSqlite(sqlitePath, customFieldInputs);
            modifiedTableIds = updatedTables;
            if (updatedTables.length > 0) {
                notes.push(
                    `[Schema Sync: Synced ${syncedFieldsCount} custom field(s) across native table(s) [${updatedTables.join(", ")}] in '${environment}.db']`
                );
            } else {
                notes.push(
                    `[Schema Sync: Checked '${environment}.db' for ${syncedFieldsCount} custom field(s) (no matching native tables found in local DB)]`
                );
            }
        }
    } catch (err: any) {
        notes.push(
            `[Schema Sync Warning: Failed to update '${environment}.db': ${err?.message || err}]`
        );
        return "\n" + notes.join("\n");
    }

    if (
        projectConfig.autoRebuildVectorDbOnSchemaSync === true &&
        modifiedTableIds.length > 0
    ) {
        const lancePath = getLanceDbPath(environment);
        let lanceExists = false;
        try {
            await fs.access(lancePath);
            lanceExists = true;
        } catch {
            lanceExists = false;
        }

        if (lanceExists) {
            try {
                const { updatedCount } = await updateTablesInLanceDb(
                    sqlitePath,
                    lancePath,
                    modifiedTableIds
                );
                notes.push(
                    `[Vector DB Sync: Incrementally updated ${updatedCount} table embedding(s) [${modifiedTableIds.join(", ")}] in '${environment}.lance']`
                );
            } catch (vecErr: any) {
                notes.push(
                    `[Vector DB Sync Warning: Failed to incrementally update '${environment}.lance': ${vecErr?.message || vecErr}]`
                );
            }
        } else {
            notes.push(
                `[Vector DB Sync: Skipped incremental vector update because '${environment}.lance' has not been built yet.]`
            );
        }
    }

    return notes.length > 0 ? "\n" + notes.join("\n") : "";
}
