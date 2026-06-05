import type {
    CancellationToken,
    CustomDocument,
    CustomReadonlyEditorProvider,
    Uri,
    WebviewPanel,
} from 'vscode';

import openInExternalApp from './openInExternalApp';
import { logger } from './utils/logger';

export class ExternalAppEditorProvider implements CustomReadonlyEditorProvider {
    openCustomDocument(uri: Uri): CustomDocument {
        return { uri, dispose() {} };
    }

    async resolveCustomEditor(
        document: CustomDocument,
        webviewPanel: WebviewPanel,
        _token: CancellationToken,
    ): Promise<void> {
        try {
            await openInExternalApp(document.uri);
        } catch (error) {
            logger.error(`resolveCustomEditor: openInExternalApp failed: ${error}`);
            webviewPanel.webview.html = `<!DOCTYPE html>
<html>
<body style="display:flex;justify-content:center;align-items:center;height:100vh;font-family:system-ui,sans-serif;color:#888;margin:0">
  <div style="text-align:center">
    <p style="font-size:24px;margin-bottom:8px">⚠️</p>
    <p>Failed to open file in external application</p>
    <p style="font-size:12px;opacity:0.7;margin-top:16px">Right-click tab → "Reopen With" to edit in VS Code</p>
  </div>
</body>
</html>`;
            return;
        }

        webviewPanel.webview.html = `<!DOCTYPE html>
<html>
<body style="display:flex;justify-content:center;align-items:center;height:100vh;font-family:system-ui,sans-serif;color:#888;margin:0">
  <div style="text-align:center">
    <p style="font-size:24px;margin-bottom:8px">📄</p>
    <p>File opened in external application</p>
    <p style="font-size:12px;opacity:0.7;margin-top:16px">Right-click tab → "Reopen With" to edit in VS Code</p>
  </div>
</body>
</html>`;

        setTimeout(() => {
            try {
                webviewPanel.dispose();
            } catch {}
        }, 1500);
    }
}
