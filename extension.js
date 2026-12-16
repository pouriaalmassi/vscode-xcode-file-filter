const vscode = require('vscode');
const crypto = require('crypto');
const { loadIconTheme } = require('./iconTheme');
const { changedFiles } = require('./git');

const VIEW_ID = 'fileFilter.view';
const REFRESH_DELAY_MS = 300;

function activate(context) {
    const provider = new FileFilterView(context.extensionUri);
    const watcher = vscode.workspace.createFileSystemWatcher('**/*');

    context.subscriptions.push(
        provider,
        watcher,
        watcher.onDidCreate(uri => provider.fileChanged(uri)),
        watcher.onDidDelete(uri => provider.fileChanged(uri)),
        // Edits, and Git updating its index or HEAD, can change a file's status.
        watcher.onDidChange(() => provider.scheduleChanges()),
        // Git may have been used elsewhere, such as in another app.
        vscode.window.onDidChangeWindowState(state => state.focused && provider.scheduleChanges()),
        vscode.window.registerWebviewViewProvider(VIEW_ID, provider),
        vscode.commands.registerCommand('fileFilter.focusFilter', () => provider.focusFilter()),
        vscode.workspace.onDidChangeWorkspaceFolders(() => {
            provider.scheduleRefresh();
            provider.scheduleChanges();
        }),
        vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration('workbench.iconTheme')) {
                provider.render();
            } else if (e.affectsConfiguration('files.exclude') || e.affectsConfiguration('search.exclude')) {
                provider.scheduleRefresh();
            } else if (e.affectsConfiguration('git.path')) {
                provider.scheduleChanges();
            }
        })
    );
}

class FileFilterView {
    constructor(extensionUri) {
        this.extensionUri = extensionUri;
        this.view = undefined;
        this.ready = false;
        this.focusWhenReady = false;
        this.timer = undefined;
        this.scan = 0;
        this.changesTimer = undefined;
        this.changesScan = 0;
    }

    resolveWebviewView(view) {
        this.view = view;
        view.webview.onDidReceiveMessage(message => this.receive(message));
        view.onDidDispose(() => {
            if (this.view === view) {
                this.view = undefined;
                this.ready = false;
            }
        });
        this.render();
    }

    // (Re)loads the page. The page answers with "ready", which triggers the first scan.
    render() {
        if (!this.view) {
            return;
        }
        this.ready = false;
        const { webview } = this.view;
        const media = vscode.Uri.joinPath(this.extensionUri, 'media');
        const theme = loadIconTheme(uri => webview.asWebviewUri(uri).toString());
        this.icons = theme && theme.data;

        webview.options = {
            enableScripts: true,
            localResourceRoots: theme ? [media, theme.root] : [media]
        };

        const nonce = crypto.randomBytes(16).toString('hex');
        const asset = name => webview.asWebviewUri(vscode.Uri.joinPath(media, name));
        webview.html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}'; img-src ${webview.cspSource} data:; font-src ${webview.cspSource} data:">
<link rel="stylesheet" href="${asset('view.css')}">
</head>
<body>
<div id="list" role="tree" aria-label="Files" tabindex="0"><div id="rows"></div></div>
<div id="message" role="status" hidden></div>
<div id="bar">
    <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8"/><path d="M4 5.8h8M5.2 8.2h5.6M6.4 10.6h3.2"/></svg>
    <input id="filter" type="text" placeholder="Filter" aria-label="Filter files by name" aria-controls="list" spellcheck="false" autocomplete="off">
    <button id="clear" title="Clear filter" aria-label="Clear filter" hidden><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5"/></svg></button>
    <button id="changes" title="Show only files with source control status" aria-label="Show only files with source control status" aria-pressed="false" hidden><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M8 3.9v4.2M5.9 6h4.2M5.9 10.9h4.2"/></svg></button>
</div>
<script nonce="${nonce}" src="${asset('tree.js')}"></script>
<script nonce="${nonce}" src="${asset('icons.js')}"></script>
<script nonce="${nonce}" src="${asset('view.js')}"></script>
</body>
</html>`;
    }

    receive(message) {
        switch (message.type) {
            case 'ready':
                this.ready = true;
                this.view.webview.postMessage({ type: 'icons', icons: this.icons });
                this.refresh();
                this.postChanges();
                if (this.focusWhenReady) {
                    this.focusWhenReady = false;
                    this.view.webview.postMessage({ type: 'focus' });
                }
                break;
            case 'open':
                vscode.commands.executeCommand(
                    'vscode.open',
                    vscode.Uri.joinPath(vscode.Uri.parse(message.root), message.path),
                    { preview: !message.pin, preserveFocus: !message.pin }
                );
                break;
        }
    }

    async focusFilter() {
        this.focusWhenReady = true;
        await vscode.commands.executeCommand(`${VIEW_ID}.focus`);
        if (this.ready && this.focusWhenReady) {
            this.focusWhenReady = false;
            this.view.webview.postMessage({ type: 'focus' });
        }
    }

    fileChanged(uri) {
        this.scheduleChanges();
        // Git and package managers churn through these, and neither is listed by default.
        if (!/\/(\.git|node_modules)\//.test(uri.path)) {
            this.scheduleRefresh();
        }
    }

    scheduleRefresh() {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.refresh(), REFRESH_DELAY_MS);
    }

    async refresh() {
        if (!this.ready) {
            return;
        }
        const scan = ++this.scan;
        const folders = vscode.workspace.workspaceFolders || [];
        const roots = await Promise.all(folders.map(async folder => {
            const found = await vscode.workspace.findFiles(
                new vscode.RelativePattern(folder, '**/*'),
                excludePattern(folder.uri)
            );
            const prefix = folder.uri.path.replace(/\/*$/, '/').length;
            return {
                uri: folder.uri.toString(),
                name: folder.name,
                files: found.map(uri => uri.path.slice(prefix))
            };
        }));
        // A newer scan may have started, or the page reloaded, while this one ran.
        if (scan === this.scan && this.ready) {
            this.view.webview.postMessage({ type: 'files', roots });
        }
    }

    scheduleChanges() {
        clearTimeout(this.changesTimer);
        this.changesTimer = setTimeout(() => this.postChanges(), REFRESH_DELAY_MS);
    }

    // Sends [id, status letter] for each file Git lists as changed, with ids in the form
    // the tree uses, or null when no workspace folder is in a Git repository.
    async postChanges() {
        if (!this.ready) {
            return;
        }
        const scan = ++this.changesScan;
        const gitPath = gitExecutable();
        const folders = (vscode.workspace.workspaceFolders || []).filter(folder => folder.uri.scheme === 'file');
        const found = await Promise.all(folders.map(folder => changedFiles(folder.uri.fsPath, gitPath)
            .catch(error => console.warn('File Filter: git status failed', error))));
        const changed = found.some(files => files)
            ? folders.flatMap((folder, i) => [...(found[i] || [])].map(([file, status]) => [`${folder.uri.toString()}\n${file}`, status]))
            : null;
        if (scan === this.changesScan && this.ready) {
            this.view.webview.postMessage({ type: 'changes', changed });
        }
    }

    dispose() {
        clearTimeout(this.timer);
        clearTimeout(this.changesTimer);
    }
}

// The git.path setting may name one path or a list of them to try; the first is used.
function gitExecutable() {
    const setting = vscode.workspace.getConfiguration('git').get('path');
    const first = Array.isArray(setting) ? setting[0] : setting;
    return typeof first === 'string' && first ? first : 'git';
}

// Passing a pattern to findFiles replaces files.exclude, so both settings are merged here.
function excludePattern(scope) {
    const globs = ['files', 'search'].flatMap(section => {
        const exclude = vscode.workspace.getConfiguration(section, scope).get('exclude') || {};
        return Object.keys(exclude).filter(glob => exclude[glob] === true);
    });
    return globs.length ? `{${[...new Set(globs)].join(',')}}` : undefined;
}

module.exports = { activate };
