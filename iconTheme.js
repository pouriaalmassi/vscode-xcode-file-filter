const vscode = require('vscode');
const fs = require('fs');

// Webviews can't use the active file icon theme directly, so read its definition
// and hand the page everything it needs to look icons up itself.
function loadIconTheme(toWebviewUri) {
    const id = vscode.workspace.getConfiguration('workbench').get('iconTheme');
    if (!id) {
        return undefined;
    }
    for (const extension of vscode.extensions.all) {
        const themes = (extension.packageJSON.contributes || {}).iconThemes || [];
        const theme = themes.find(candidate => candidate.id === id);
        if (!theme) {
            continue;
        }
        const file = vscode.Uri.joinPath(extension.extensionUri, theme.path);
        try {
            const json = JSON.parse(fs.readFileSync(file.fsPath, 'utf8'));
            const resolve = path => toWebviewUri(vscode.Uri.joinPath(file, '..', path));
            return { root: extension.extensionUri, data: describe(json, resolve) };
        } catch (error) {
            console.warn(`File Filter: could not read icon theme "${id}"`, error);
            return undefined;
        }
    }
    return undefined;
}

function describe(json, resolve) {
    const definitions = {};
    for (const [id, definition] of Object.entries(json.iconDefinitions || {})) {
        definitions[id] = definition.iconPath
            ? { src: resolve(definition.iconPath) }
            : {
                character: definition.fontCharacter,
                color: definition.fontColor,
                size: definition.fontSize,
                font: definition.fontId
            };
    }
    const { file, folder, folderExpanded, rootFolder, rootFolderExpanded } = json;
    const { folderNames, folderNamesExpanded, fileExtensions, fileNames, languageIds } = json;
    return {
        definitions,
        fonts: (json.fonts || []).map(font => ({
            id: font.id,
            src: font.src.map(src => `url("${resolve(src.path)}") format("${src.format}")`).join(', '),
            weight: font.weight,
            style: font.style,
            size: font.size
        })),
        base: {
            file, folder, folderExpanded, rootFolder, rootFolderExpanded,
            folderNames, folderNamesExpanded, fileExtensions, fileNames, languageIds
        },
        light: json.light,
        languages: languageAssociations()
    };
}

// Themes such as the default one key some icons by language rather than extension.
function languageAssociations() {
    const extensions = {};
    const names = {};
    for (const extension of vscode.extensions.all) {
        for (const language of (extension.packageJSON.contributes || {}).languages || []) {
            for (const suffix of language.extensions || []) {
                const key = suffix.replace(/^\./, '').toLowerCase();
                extensions[key] = extensions[key] || language.id;
            }
            for (const name of language.filenames || []) {
                const key = name.toLowerCase();
                names[key] = names[key] || language.id;
            }
        }
    }
    return { extensions, names };
}

module.exports = { loadIconTheme };
