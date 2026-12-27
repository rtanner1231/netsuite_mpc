import fs from "fs/promises";
import path from "path";
import { exec } from "child_process";
import util from "util";
import { create } from "xmlbuilder2"; // Added xmlbuilder2 import
import { getActiveEnvironment, ENV_PATH } from "./config.js";
import { getSdfSrcDir } from "./project.js";

const execAsync = util.promisify(exec);
const EXEC_MAX_BUFFER = 10 * 1024 * 1024; // 10 MB
const MIN_DEPLOY_JSON_CLI_VERSION = "4.1.0";

let suiteCloudCliVersionPromise: Promise<string | null> | null = null;

const parseSemver = (version: string): [number, number, number] | null => {
    const match = version.match(/^(\d+)\.(\d+)\.(\d+)/);
    if (!match) {
        return null;
    }
    return [Number(match[1]), Number(match[2]), Number(match[3])];
};

const isVersionAtLeast = (version: string | null, minVersion: string): boolean => {
    if (!version) {
        return false;
    }
    const current = parseSemver(version);
    const minimum = parseSemver(minVersion);
    if (!current || !minimum) {
        return false;
    }
    for (let i = 0; i < 3; i++) {
        if (current[i] !== minimum[i]) {
            return current[i] > minimum[i];
        }
    }
    return true;
};

const combineCliOutput = (...parts: Array<unknown>): string =>
    parts
        .map((part) => (typeof part === "string" ? part.trim() : ""))
        .filter(Boolean)
        .join("\n");

export const formatCliOutput = (stdout?: string, stderr?: string): string =>
    combineCliOutput(stdout, stderr);

export const formatCliErrorOutput = (execError: any): string =>
    combineCliOutput(execError?.stdout, execError?.stderr) ||
    String(execError?.message || execError || "Unknown SuiteCloud CLI error");

/**
 * Checks and caches the installed SuiteCloud CLI version in memory for the current session
 * so `suitecloud --version` is only executed once.
 */
export const getSuiteCloudCliVersion = async (): Promise<string | null> => {
    if (!suiteCloudCliVersionPromise) {
        suiteCloudCliVersionPromise = (async () => {
            try {
                const { stdout, stderr } = await execAsync("suitecloud --version", {
                    maxBuffer: EXEC_MAX_BUFFER
                });
                const combined = formatCliOutput(stdout, stderr);
                const match = combined.match(/(\d+\.\d+\.\d+)/);
                return match ? match[1] : null;
            } catch {
                return null;
            }
        })();
    }

    return suiteCloudCliVersionPromise;
};

/**
 * Returns `true` if the installed SuiteCloud CLI supports `--json` on `project:deploy` (`>= 4.1.0`).
 */
export const supportsProjectDeployJson = async (): Promise<boolean> => {
    const version = await getSuiteCloudCliVersion();
    return isVersionAtLeast(version, MIN_DEPLOY_JSON_CLI_VERSION);
};

const executeSdfDeploy = async (
    cwd: string
): Promise<{ success: boolean; output: string }> => {
    const useJson = await supportsProjectDeployJson();
    const command = useJson
        ? "suitecloud project:deploy --accountspecificvalues WARNING --json"
        : "suitecloud project:deploy --accountspecificvalues WARNING";

    try {
        const { stdout, stderr } = await execAsync(command, {
            cwd,
            maxBuffer: EXEC_MAX_BUFFER
        });
        const output = formatCliOutput(stdout, stderr);
        return { success: true, output: `Success!\nOutput:\n${output}` };
    } catch (execError: any) {
        const errorOutput = formatCliErrorOutput(execError);
        return { success: false, output: `Deployment Validation/Execution Failed:\n${errorOutput}` };
    }
};

export interface DeployConfig {
    objects?: string[];
    files?: string[];
    translations?: string[];
}

export interface ManifestDependencies {
    objects?: string[];
    features?: string[];
    files?: string[];
}

/**
 * Reads the current deploy.xml and returns its content.
 * This acts as our backup state before running a specific deployment.
 */
export const backupDeployXml = async (projectRoot: string): Promise<string | null> => {
    const deployXmlPath = path.join(projectRoot, "deploy.xml");
    try {
        return await fs.readFile(deployXmlPath, "utf-8");
    } catch (error: any) {
        if (error.code === "ENOENT") {
            return null; // File doesn't exist (unlikely in a valid SDF project, but possible)
        }
        throw new Error(`Failed to read deploy.xml: ${error.message}`);
    }
};

/**
 * Overwrites deploy.xml with a temporary, minimal configuration 
 * targeting only the specific objects/files we want to deploy.
 */
export const writeTemporaryDeployXml = async (projectRoot: string, config: DeployConfig): Promise<void> => {
    const deployXmlPath = path.join(projectRoot, "deploy.xml");

    let tempXml = `<deploy>\n`;

    if (config.files && config.files.length > 0) {
        tempXml += `    <files>\n`;
        config.files.forEach(p => {
            tempXml += `        <path>${p}</path>\n`;
        });
        tempXml += `    </files>\n`;
    }

    if (config.objects && config.objects.length > 0) {
        tempXml += `    <objects>\n`;
        config.objects.forEach(p => {
            tempXml += `        <path>${p}</path>\n`;
        });
        tempXml += `    </objects>\n`;
    }

    if (config.translations && config.translations.length > 0) {
        tempXml += `    <translationimports>\n`;
        config.translations.forEach(p => {
            tempXml += `        <path>${p}</path>\n`;
        });
        tempXml += `    </translationimports>\n`;
    }

    tempXml += `</deploy>`;

    await fs.writeFile(deployXmlPath, tempXml, "utf-8");
};

/**
 * Reads, updates, and overwrites manifest.xml to ensure the requested dependency objects, features, and files are present.
 */
export const updateManifestXml = async (projectRoot: string, dependencies: ManifestDependencies): Promise<void> => {
    const hasObjects = Boolean(dependencies.objects && dependencies.objects.length > 0);
    const hasFeatures = Boolean(dependencies.features && dependencies.features.length > 0);
    const hasFiles = Boolean(dependencies.files && dependencies.files.length > 0);
    if (!hasObjects && !hasFeatures && !hasFiles) return;

    const manifestPath = path.join(projectRoot, "manifest.xml");
    let xmlContent = "";

    try {
        xmlContent = await fs.readFile(manifestPath, "utf-8");
    } catch (error: any) {
        if (error.code === "ENOENT") {
            throw new Error(`manifest.xml not found at ${manifestPath}`);
        }
        throw new Error(`Failed to read manifest.xml: ${error.message}`);
    }

    const doc = create(xmlContent);
    const obj = doc.toObject() as any;

    // Ensure the node hierarchy exists
    if (!obj.manifest) {
        obj.manifest = {};
    }
    if (!obj.manifest.dependencies) {
        obj.manifest.dependencies = {};
    }

    let isModified = false;

    if (hasFeatures && dependencies.features) {
        if (!obj.manifest.dependencies.features) {
            obj.manifest.dependencies.features = {};
        }

        let currentFeatures = obj.manifest.dependencies.features.feature;
        if (currentFeatures === undefined) {
            currentFeatures = [];
        } else if (!Array.isArray(currentFeatures)) {
            currentFeatures = [currentFeatures];
        }

        for (const newFeature of dependencies.features) {
            const existingIndex = currentFeatures.findIndex((item: any) => {
                if (typeof item === "string") {
                    return item.toUpperCase() === newFeature.toUpperCase();
                }
                if (item && typeof item === "object" && typeof item["#"] === "string") {
                    return item["#"].toUpperCase() === newFeature.toUpperCase();
                }
                return false;
            });

            if (existingIndex === -1) {
                currentFeatures.push({
                    "@required": "true",
                    "#": newFeature
                });
                isModified = true;
            } else {
                const existingItem = currentFeatures[existingIndex];
                if (typeof existingItem === "string") {
                    currentFeatures[existingIndex] = {
                        "@required": "true",
                        "#": existingItem
                    };
                    isModified = true;
                } else if (
                    existingItem &&
                    typeof existingItem === "object" &&
                    existingItem["@required"] !== "true"
                ) {
                    existingItem["@required"] = "true";
                    isModified = true;
                }
            }
        }

        obj.manifest.dependencies.features.feature = currentFeatures;
    }

    if (hasObjects && dependencies.objects) {
        if (!obj.manifest.dependencies.objects) {
            obj.manifest.dependencies.objects = {};
        }

        let currentObjects = obj.manifest.dependencies.objects.object;

        // Normalize to array since xmlbuilder2 maps a single node to an object and multiple to an array
        if (currentObjects === undefined) {
            currentObjects = [];
        } else if (!Array.isArray(currentObjects)) {
            currentObjects = [currentObjects];
        }

        // Append new objects if they don't already exist
        for (const newObj of dependencies.objects) {
            if (!currentObjects.includes(newObj)) {
                currentObjects.push(newObj);
                isModified = true;
            }
        }

        obj.manifest.dependencies.objects.object = currentObjects;
    }

    if (hasFiles && dependencies.files) {
        if (!obj.manifest.dependencies.files) {
            obj.manifest.dependencies.files = {};
        }

        let currentFiles = obj.manifest.dependencies.files.file;
        if (currentFiles === undefined) {
            currentFiles = [];
        } else if (!Array.isArray(currentFiles)) {
            currentFiles = [currentFiles];
        }

        for (const newFile of dependencies.files) {
            if (!currentFiles.includes(newFile)) {
                currentFiles.push(newFile);
                isModified = true;
            }
        }

        obj.manifest.dependencies.files.file = currentFiles;
    }

    if (isModified) {
        // Convert the updated object back to formatted XML string, preserving the declaration
        const updatedXml = create({ version: "1.0", encoding: "UTF-8" }, obj).end({ prettyPrint: true });
        await fs.writeFile(manifestPath, updatedXml, "utf-8");
    }
};

/**
 * Restores the deploy.xml to its original state using the backup string.
 */
export const restoreDeployXml = async (srcPath: string, originalContent: string | null): Promise<void> => {
    const deployXmlPath = path.join(srcPath, "deploy.xml");

    if (originalContent === null) {
        // If it didn't exist originally, delete the temporary one
        try {
            await fs.unlink(deployXmlPath);
        } catch (e) {
            // Ignore if it's already gone
        }
    } else {
        await fs.writeFile(deployXmlPath, originalContent, "utf-8");
    }
};

/**
 * Executes `suitecloud project:deploy` inside the specified SDF project directory.
 * Uses `--json` automatically when SuiteCloud CLI `>= 4.1.0` is detected.
 */
export const runSdfDeployInDir = async (
    projectDir: string
): Promise<{ success: boolean; output: string }> => {
    return executeSdfDeploy(projectDir);
};

export const runDeploymentPipeline = async (
    projectRoot: string,
    deployConfig: DeployConfig,
    manifestDependencies?: ManifestDependencies // New optional parameter
): Promise<{ success: boolean; output: string }> => {
    let originalAuthId: string | null = null;
    let projectJson: any = null;
    let originalDeployXml: string | null = null;

    const projectJsonPath = path.join(projectRoot, "project.json");
    const srcPath = await getSdfSrcDir(projectRoot);

    try {
        const environment = await getActiveEnvironment();
        const envFile = await fs.readFile(ENV_PATH, "utf-8");
        const envData = JSON.parse(envFile);

        if (!envData[environment]?.sdfId) {
            return { success: false, output: `Failure: 'sdfId' missing for environment '${environment}' in env.json.` };
        }
        const targetSdfId = envData[environment].sdfId;

        try {
            const projectJsonStr = await fs.readFile(projectJsonPath, "utf-8");
            projectJson = JSON.parse(projectJsonStr);
        } catch (e) {
            return { success: false, output: `Failure: Could not read project.json at ${projectJsonPath}.` };
        }

        if (projectJson.defaultAuthId !== targetSdfId) {
            originalAuthId = projectJson.defaultAuthId;
            projectJson.defaultAuthId = targetSdfId;
            await fs.writeFile(projectJsonPath, JSON.stringify(projectJson, null, 2));
        }

        originalDeployXml = await backupDeployXml(srcPath);
        await writeTemporaryDeployXml(srcPath, deployConfig);

        if (manifestDependencies) {
            await updateManifestXml(srcPath, manifestDependencies);
        }

        return await executeSdfDeploy(projectRoot);

    } catch (error: any) {
        return { success: false, output: `Pipeline setup error: ${error.message}` };
    } finally {
        //restore the deploy.xml and the sdf auth id if it was changes

        await restoreDeployXml(srcPath, originalDeployXml);

        if (originalAuthId !== null && projectJson !== null) {
            try {
                projectJson.defaultAuthId = originalAuthId;
                await fs.writeFile(projectJsonPath, JSON.stringify(projectJson, null, 2));
            } catch (e) {
                console.error("Warning: Failed to restore defaultAuthId in project.json");
            }
        }
    }
};
