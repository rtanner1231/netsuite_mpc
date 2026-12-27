import fs from "fs/promises";
import path from "path";
import os from "os";
import { getEnvironmentConfig } from "./config.js";
import { getSdfSrcDir, ProjectConfig } from "./project.js";
import {
    DeployConfig,
    ManifestDependencies,
    writeTemporaryDeployXml,
    updateManifestXml
} from "./deploy.js";

export interface TempSdfProjectOptions {
    /**
     * Optional workspace project root. If provided, `manifest.xml` will be copied
     * from the workspace's SDF source directory when available.
     */
    projectRoot?: string;
    /**
     * Optional pre-loaded project configuration.
     */
    projectConfig?: ProjectConfig;
    /**
     * Optional target environment name (defaults to the active environment).
     */
    environment?: string;
    /**
     * Explicit SDF auth ID override. If omitted, resolved from the environment's `sdfId`.
     */
    sdfId?: string;
    /**
     * Optional project name used when generating a fallback `manifest.xml`.
     */
    projectName?: string;
    /**
     * Optional deploy.xml configuration (supports both `files` and `objects`).
     * Defaults to `{ files: ["~/FileCabinet/*"], objects: ["~/Objects/*"] }`.
     */
    deployConfig?: DeployConfig;
    /**
     * Optional manifest dependencies (e.g., `{ objects: [...] }`) to inject into `manifest.xml`.
     */
    manifestDependencies?: ManifestDependencies;
    /**
     * Prefix for the temporary directory in `os.tmpdir()`.
     */
    tempDirPrefix?: string;
}

export interface TempSdfProject {
    /** Root path of the temporary SDF project (contains `project.json` and `suitecloud.config.js`). */
    tempDir: string;
    /** Path to `<tempDir>/src` (the `defaultProjectFolder` referenced in `suitecloud.config.js`). */
    srcDir: string;
    /** Path to `<tempDir>/src/FileCabinet`. */
    fileCabinetDir: string;
    /** Path to `<tempDir>/src/FileCabinet/SuiteScripts`. */
    suiteScriptsDir: string;
    /** Path to `<tempDir>/src/Objects`. */
    objectsDir: string;
    /** Path to `<tempDir>/src/Translations`. */
    translationsDir: string;
    /** Path to `<tempDir>/src/manifest.xml`. */
    manifestXmlPath: string;
    /** Path to `<tempDir>/src/deploy.xml`. */
    deployXmlPath: string;
    /** Path to `<tempDir>/project.json`. */
    projectJsonPath: string;
    /** Path to `<tempDir>/suitecloud.config.js`. */
    suitecloudConfigPath: string;
    /** The active environment name used for this project. */
    environment: string;
    /** The SDF Auth ID configured in `<tempDir>/project.json`. */
    sdfId: string;
    /** Updates `<tempDir>/deploy.xml` with specific files, objects, and/or translations. */
    setDeployConfig: (config: DeployConfig) => Promise<void>;
    /** Adds object dependencies to `<tempDir>/manifest.xml`. */
    addManifestDependencies: (dependencies: ManifestDependencies) => Promise<void>;
    /** Resolves a NetSuite File Cabinet path (e.g., `/SuiteScripts/foo.js`) to its local path inside the temp project. */
    getLocalFileCabinetPath: (fileCabinetPath: string) => string;
    /** Resolves an object scriptId (and optional subfolder) to its local XML path inside `<tempDir>/Objects`. */
    getLocalObjectPath: (scriptId: string, subFolder?: string) => string;
    /** Resolves a translation collection scriptId and locale (e.g., `es-ES`) to its local XLF path inside `<tempDir>/Translations`. */
    getLocalTranslationPath: (scriptId: string, locale: string) => string;
    /** Removes the temporary directory and all its contents. */
    cleanup: () => Promise<void>;
}

const DEFAULT_MANIFEST_XML = (projectName = "TempSdfProject"): string =>
    `<manifest projecttype="ACCOUNTCUSTOMIZATION">
  <projectname>${projectName}</projectname>
  <frameworkversion>1.0</frameworkversion>
  <dependencies>
    <features>
      <feature required="false">SERVERSIDESCRIPTING</feature>
      <feature required="false">CUSTOMRECORDS</feature>
    </features>
  </dependencies>
</manifest>
`;

const fileExists = async (targetPath: string): Promise<boolean> => {
    try {
        await fs.access(targetPath);
        return true;
    } catch {
        return false;
    }
};

/**
 * Resolves the SDF Auth ID (`sdfId`) for the target or active environment.
 */
const resolveSdfAuthInfo = async (
    options?: TempSdfProjectOptions
): Promise<{ environment: string; sdfId: string }> => {
    if (options?.sdfId && options.sdfId.trim() !== "") {
        return {
            environment: options.environment ?? "custom",
            sdfId: options.sdfId.trim()
        };
    }

    const { environment, config } = await getEnvironmentConfig(options?.environment);
    if (!config.sdfId || typeof config.sdfId !== "string" || config.sdfId.trim() === "") {
        throw new Error(`'sdfId' is missing for environment '${environment}' in env.json.`);
    }

    return {
        environment,
        sdfId: config.sdfId.trim()
    };
};

/**
 * Scaffolds a minimal, isolated SDF project in a temporary directory that supports
 * both File Cabinet operations (`FileCabinet`) and Custom Objects (`Objects`).
 */
export const createTempSdfProject = async (
    options?: TempSdfProjectOptions
): Promise<TempSdfProject> => {
    const { environment, sdfId } = await resolveSdfAuthInfo(options);
    const prefix = options?.tempDirPrefix || "netsuite-mcp-sdf-";
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));

    try {
        const srcDir = path.join(tempDir, "src");
        const fileCabinetDir = path.join(srcDir, "FileCabinet");
        const suiteScriptsDir = path.join(fileCabinetDir, "SuiteScripts");
        const objectsDir = path.join(srcDir, "Objects");
        const translationsDir = path.join(srcDir, "Translations");
        const manifestXmlPath = path.join(srcDir, "manifest.xml");
        const deployXmlPath = path.join(srcDir, "deploy.xml");
        const projectJsonPath = path.join(tempDir, "project.json");
        const suitecloudConfigPath = path.join(tempDir, "suitecloud.config.js");

        await Promise.all([
            fs.mkdir(suiteScriptsDir, { recursive: true }),
            fs.mkdir(objectsDir, { recursive: true }),
            fs.mkdir(translationsDir, { recursive: true })
        ]);

        // 1. Write project.json and suitecloud.config.js at the temp project root
        await Promise.all([
            fs.writeFile(
                projectJsonPath,
                JSON.stringify({ defaultAuthId: sdfId }, null, 2) + "\n",
                "utf-8"
            ),
            fs.writeFile(
                suitecloudConfigPath,
                `module.exports = {\n\tdefaultProjectFolder: "src",\n\tcommands: {},\n};\n`,
                "utf-8"
            )
        ]);

        // 2. Copy manifest.xml from workspace SDF source dir if available, otherwise write minimal manifest.xml
        let manifestWritten = false;
        if (options?.projectRoot) {
            try {
                const sdfSrcDir = await getSdfSrcDir(options.projectRoot, options.projectConfig);
                const sourceManifest = path.join(sdfSrcDir, "manifest.xml");
                if (await fileExists(sourceManifest)) {
                    await fs.copyFile(sourceManifest, manifestXmlPath);
                    manifestWritten = true;
                }
            } catch {
                // Fallback to default manifest
            }
        }

        if (!manifestWritten) {
            await fs.writeFile(
                manifestXmlPath,
                DEFAULT_MANIFEST_XML(options?.projectName),
                "utf-8"
            );
        }

        // 3. Apply any additional manifest dependencies
        if (options?.manifestDependencies) {
            await updateManifestXml(srcDir, options.manifestDependencies);
        }

        // 4. Write deploy.xml supporting both files and objects
        const initialDeployConfig: DeployConfig = options?.deployConfig ?? {
            files: ["~/FileCabinet/*"],
            objects: ["~/Objects/*"]
        };
        await writeTemporaryDeployXml(srcDir, initialDeployConfig);

        const setDeployConfig = async (config: DeployConfig): Promise<void> => {
            await writeTemporaryDeployXml(srcDir, config);
        };

        const addManifestDependencies = async (dependencies: ManifestDependencies): Promise<void> => {
            await updateManifestXml(srcDir, dependencies);
        };

        const getLocalFileCabinetPath = (fileCabinetPath: string): string => {
            const normalized = fileCabinetPath.replace(/^[/\\]+/, "");
            return path.join(fileCabinetDir, normalized);
        };

        const getLocalObjectPath = (scriptId: string, subFolder?: string): string => {
            const fileName = scriptId.toLowerCase().endsWith(".xml") ? scriptId : `${scriptId}.xml`;
            return subFolder
                ? path.join(objectsDir, subFolder, fileName)
                : path.join(objectsDir, fileName);
        };

        const getLocalTranslationPath = (scriptId: string, locale: string): string => {
            const baseId = scriptId.toLowerCase().endsWith(".xml") ? scriptId.slice(0, -4) : scriptId;
            const normalizedLocale = locale.trim().replace(/_/g, "-");
            const fileName = `${baseId}.${normalizedLocale}.xlf`;
            return path.join(translationsDir, fileName);
        };

        const cleanup = async (): Promise<void> => {
            try {
                await fs.rm(tempDir, {
                    recursive: true,
                    force: true,
                    maxRetries: 3,
                    retryDelay: 100
                });
            } catch {
                // Ignore cleanup errors
            }
        };

        return {
            tempDir,
            srcDir,
            fileCabinetDir,
            suiteScriptsDir,
            objectsDir,
            translationsDir,
            manifestXmlPath,
            deployXmlPath,
            projectJsonPath,
            suitecloudConfigPath,
            environment,
            sdfId,
            setDeployConfig,
            addManifestDependencies,
            getLocalFileCabinetPath,
            getLocalObjectPath,
            getLocalTranslationPath,
            cleanup
        };
    } catch (error) {
        try {
            await fs.rm(tempDir, {
                recursive: true,
                force: true,
                maxRetries: 3,
                retryDelay: 100
            });
        } catch {
            // Ignore cleanup errors on failed init
        }
        throw error;
    }
};

/**
 * Convenience wrapper that scaffolds a temporary SDF project, executes a callback
 * with the project handle, and guarantees cleanup when finished.
 */
export const withTempSdfProject = async <T>(
    options: TempSdfProjectOptions,
    fn: (project: TempSdfProject) => Promise<T>
): Promise<T> => {
    const project = await createTempSdfProject(options);
    try {
        return await fn(project);
    } finally {
        await project.cleanup();
    }
};
