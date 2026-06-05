import vscode from 'vscode';
import { init } from 'vscode-nls-i18n';

import commands from './commands';
import { ExternalAppEditorProvider } from './customEditorProvider';
import { logger } from './utils/logger';

export function activate(context: vscode.ExtensionContext): void {
    init(context.extensionPath);

    logger.info(`language: ${vscode.env.language}`);
    const { remoteName } = vscode.env;
    if (remoteName) {
        logger.info(`active extension in ${remoteName} remote environment`);
    }

    commands.forEach((command) => {
        context.subscriptions.push(
            vscode.commands.registerCommand(command.identifier!, command.handler),
        );
    });

    context.subscriptions.push(
        vscode.window.registerCustomEditorProvider(
            'openInExternalApp.defaultOpen',
            new ExternalAppEditorProvider(),
        ),
    );
}

export function deactivate(): void {
    logger.dispose();
}
