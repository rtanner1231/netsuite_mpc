import { ToolDefinition } from "../types/index.js";
import { callNetsuiteRestlet } from "../utils/api.js";

export interface TriggerWorkflowArgs {
    operation?: "initiate" | "trigger";
    recordType: string;
    recordId: string | number;
    workflowId: string | number;
    stateId?: string | number;
    actionId?: string | number;
    defaultValues?: Record<string, any>;
}

export const triggerWorkflowTool: ToolDefinition = {
    name: "netsuite_trigger_workflow",
    description:
        "Initiates a new NetSuite SuiteFlow Workflow instance (`workflow.initiate`) or triggers an existing workflow state/action (`workflow.trigger`) on a target NetSuite record via the `N/workflow` module in the MCP RESTlet.\n\n" +
        "HOW TO USE:\n" +
        "- `operation: 'initiate'` (default when `actionId` and `stateId` are omitted): Starts a new instance of `workflowId` (`customworkflow_*` or numeric internal ID) on the target record (`recordType` + `recordId`), returning the new `workflowInstanceId`.\n" +
        "- `operation: 'trigger'` (default when `actionId` or `stateId` is provided): Triggers a workflow execution (or a specific button/action `actionId` like `'workflowaction_approve'` inside optional `stateId` like `'workflowstate_pending_approval'`) on the target record.",
    meta: {
        isDestructive: true,
        requiresSdf: false,
        category: "workflows"
    },
    inputSchema: {
        type: "object",
        properties: {
            operation: {
                type: "string",
                enum: ["initiate", "trigger"],
                description:
                    "(Optional) Whether to `'initiate'` a new workflow instance (`workflow.initiate`) or `'trigger'` an existing workflow/action (`workflow.trigger`). If omitted, defaults to `'trigger'` when `actionId` or `stateId` is provided, and `'initiate'` otherwise."
            },
            recordType: {
                type: "string",
                description:
                    "Target NetSuite record type (e.g., `'salesorder'`, `'customer'`, `'invoice'`, or `'customrecord_my_rec'`)."
            },
            recordId: {
                oneOf: [{ type: "number" }, { type: "string" }],
                description: "Numeric internal ID of the target record."
            },
            workflowId: {
                oneOf: [{ type: "string" }, { type: "number" }],
                description:
                    "Script ID (`customworkflow_*`; prefix auto-prepended if omitted) or numeric internal ID of the workflow."
            },
            stateId: {
                oneOf: [{ type: "string" }, { type: "number" }],
                description:
                    "(Optional, used with `operation: 'trigger'`) Script ID (`workflowstate_*`) or numeric internal ID of the workflow state containing the action to trigger."
            },
            actionId: {
                oneOf: [{ type: "string" }, { type: "number" }],
                description:
                    "(Optional, used with `operation: 'trigger'`) Script ID (`workflowaction_*`) or numeric internal ID of the workflow action/button to trigger."
            },
            defaultValues: {
                type: "object",
                description:
                    "(Optional, used with `operation: 'initiate'`) Key-value pairs of default parameter values passed to `workflow.initiate`."
            }
        },
        required: ["recordType", "recordId", "workflowId"]
    },
    execute: async (args: TriggerWorkflowArgs) => {
        try {
            const payload: Record<string, any> = {
                action: "TRIGGER_WORKFLOW",
                recordType: args.recordType,
                recordId: args.recordId,
                workflowId: args.workflowId
            };

            if (args.operation !== undefined) {
                payload.operation = args.operation;
            }
            if (args.stateId !== undefined) {
                payload.stateId = args.stateId;
            }
            if (args.actionId !== undefined) {
                payload.actionId = args.actionId;
            }
            if (args.defaultValues !== undefined) {
                payload.defaultValues = args.defaultValues;
            }

            const response = await callNetsuiteRestlet(payload);
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify(response, null, 2)
                    }
                ],
                ...(response && response.success === false ? { isError: true } : {})
            };
        } catch (error: any) {
            return {
                content: [
                    {
                        type: "text",
                        text: `RESTlet Error triggering workflow: ${error.message}`
                    }
                ],
                isError: true
            };
        }
    }
};
