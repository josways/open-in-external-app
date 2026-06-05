import path from 'node:path';

import vscode from 'vscode';

const VIEW_TYPE = 'openInExternalApp.defaultOpen';

const command: CommandModule = {
    identifier: 'setDefaultEditor',
    async handler(): Promise<void> {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showWarningMessage('No active editor');
            return;
        }

        const ext = path.extname(editor.document.fileName);
        if (!ext) {
            vscode.window.showWarningMessage('Current file has no extension');
            return;
        }

        const pattern = `*${ext}`;
        const config = vscode.workspace.getConfiguration('workbench');
        const associations = config.get<Record<string, string>>('editorAssociations') || {};

        if (associations[pattern] === VIEW_TYPE) {
            delete associations[pattern];
            await config.update(
                'editorAssociations',
                associations,
                vscode.ConfigurationTarget.Global,
            );
            vscode.window.showInformationMessage(`Reset ${ext} to VS Code default editor`);
        } else {
            associations[pattern] = VIEW_TYPE;
            await config.update(
                'editorAssociations',
                associations,
                vscode.ConfigurationTarget.Global,
            );
            vscode.window.showInformationMessage(
                `Set ${ext} files to open in external app by default`,
            );
        }
    },
};

export default command;
