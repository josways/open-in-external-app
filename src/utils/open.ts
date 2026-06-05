import type { ExecOptions } from 'node:child_process';
import { exec as _exec, execFile as _execFile } from 'node:child_process';
import { promisify } from 'node:util';

import type { Options as OpenOptions } from 'open';
import _open from 'open';
import vscode, { Uri } from 'vscode';
import { wslToWindows } from 'wsl-path';

import { logger } from './logger';
import { getShellEnv, mergeEnvironments, isWindows, isMacintosh, isLinux } from './platform';
import { parseVariables, type ParseVariablesOptions } from './variable';

export function isObject(value: any) {
    return value !== null && typeof value === 'object';
}

export const exec = promisify(_exec);
export const execFile = promisify(_execFile);

async function openByPkg(filePath: string, options?: OpenOptions) {
    logger.info(`open file by open pkg, filePath: "${filePath}"`);
    logger.info(`open file by open pkg, options:\n${JSON.stringify(options, undefined, 4)}`);
    logger.info(
        `open file by open pkg, filePath charCodes: ${[...filePath].map((c) => c.codePointAt(0))}`,
    );
    try {
        const result = await _open(filePath, options);
        logger.info(`open pkg returned successfully, result type: ${typeof result}`);
        return result;
    } catch (error) {
        logger.error(`open pkg threw error: ${error}`);
        throw error;
    }
}

async function openByBuiltinApi(filePath: string) {
    const hasNonAscii = /[\u0080-\uFFFF]/.test(filePath);
    logger.info(
        `openByBuiltinApi: filePath="${filePath}", isWindows=${isWindows}, hasNonAscii=${hasNonAscii}`,
    );
    if (isWindows && hasNonAscii) {
        // The `open` npm package fails with `spawn UNKNOWN` on some Windows environments
        // due to spawning `powershell` without `.exe` extension and en-dash bug.
        // Use `cmd /c start` directly which handles Unicode paths natively.
        logger.info('file path contains non-ASCII characters, fallback to cmd start on Windows');
        try {
            await execFile('cmd', ['/c', 'start', '', filePath]);
            logger.info('cmd start executed successfully');
        } catch (error) {
            logger.error(`cmd start failed: ${error}`);
            throw error;
        }
        return;
    }
    const uri = Uri.file(filePath);
    logger.info(`open file by vscode builtin api, uri=${uri.toString()}, uri.fsPath=${uri.fsPath}`);
    return vscode.env.openExternal(uri);
}

export async function open(filePath: string, appConfig?: string | ExternalAppConfig) {
    logger.info(
        `open() called, filePath="${filePath}", appConfig type=${typeof appConfig}, isWindows=${isWindows}, remoteName=${
            vscode.env.remoteName
        }`,
    );

    // Convert WSL path to Windows path if needed (only once at the beginning)
    // Default is true to support Windows applications in WSL (the most common use case)
    const isWslRemote = vscode.env.remoteName === 'wsl';
    const shouldConvertWslPath =
        isWslRemote &&
        (typeof appConfig === 'object' ? appConfig.wslConvertWindowsPath !== false : true);

    let convertedPath = filePath;
    if (shouldConvertWslPath) {
        convertedPath = await wslToWindows(filePath, { wslCommand: 'wsl.exe' });
    }

    // In WSL Remote mode, the host process runs on Linux but `convertedPath`
    // is a Windows path. `vscode.Uri.file` cannot round-trip such paths on
    // Linux (it inserts a stray `/` prefix), so file path variables must be
    // parsed with win32 semantics and a direct fsPath override. See issue #83.
    const parseOptions: ParseVariablesOptions | undefined = shouldConvertWslPath
        ? { fsPathOverride: convertedPath, useWindowsPath: true }
        : undefined;

    if (typeof appConfig === 'string') {
        await openByPkg(convertedPath, {
            app: {
                name: appConfig,
            },
        });
    } else if (appConfig !== null && typeof appConfig === 'object') {
        if (appConfig.isElectronApp) {
            await openByBuiltinApi(convertedPath);
        } else if (appConfig.shellCommand) {
            const parsedCommand = (
                await parseVariables(
                    [appConfig.shellCommand!],
                    Uri.file(convertedPath),
                    parseOptions,
                )
            )[0];
            logger.info(`open file by shell command: "${parsedCommand}"`);
            // On Windows, switch console codepage to UTF-8 (65001) so that
            // non-ASCII characters (e.g. Chinese) in file paths are handled correctly.
            const execCommand = isWindows ? `chcp 65001 > nul && ${parsedCommand}` : parsedCommand;
            try {
                if (appConfig.shellEnv) {
                    const shellEnv = getShellEnv();

                    let additionalEnv: NodeJS.ProcessEnv;
                    if (isWindows && typeof appConfig.shellEnv.windows === 'object') {
                        additionalEnv = appConfig.shellEnv.windows;
                    } else if (isMacintosh && typeof appConfig.shellEnv.osx === 'object') {
                        additionalEnv = appConfig.shellEnv.osx;
                    } else if (isLinux && typeof appConfig.shellEnv.linux === 'object') {
                        additionalEnv = appConfig.shellEnv.linux;
                    } else {
                        additionalEnv = appConfig.shellEnv as NodeJS.ProcessEnv;
                    }

                    await mergeEnvironments(
                        shellEnv,
                        additionalEnv,
                        Uri.file(convertedPath),
                        parseOptions,
                    );
                    const options: ExecOptions = { env: shellEnv };
                    await exec(execCommand, options);
                } else {
                    await exec(execCommand);
                }
            } catch (error: any) {
                vscode.window.showErrorMessage(
                    `open file by shell command failed, execute: "${parsedCommand}"`,
                );
                logger.info(error);
            }
        } else if (appConfig.openCommand) {
            const args = await parseVariables(
                appConfig.args ?? [],
                Uri.file(convertedPath),
                parseOptions,
            );
            await openByPkg(convertedPath, {
                app: {
                    name: appConfig.openCommand,
                    arguments: args,
                },
            });
        }
    } else if (isWslRemote) {
        await openByPkg(convertedPath);
    } else {
        // On Windows, openByBuiltinApi internally falls back to cmd start for non-ASCII paths.
        logger.info('taking default path: openByBuiltinApi');
        await openByBuiltinApi(convertedPath);
    }
}
