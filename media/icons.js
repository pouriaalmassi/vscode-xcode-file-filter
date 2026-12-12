// Looks up icons in a file icon theme, following VS Code's precedence:
// exact file name, then longest extension, then language, then the default.
const FileIcons = (() => {
    // 'a.test.ts' -> ['test.ts', 'ts']
    function suffixes(name) {
        const parts = name.split('.');
        return parts.slice(1).map((_, index) => parts.slice(index + 1).join('.'));
    }

    function first(table, keys) {
        const key = keys.find(candidate => table && Object.hasOwn(table, candidate));
        return key === undefined ? undefined : table[key];
    }

    function fileIcon(icons, name, light) {
        const lower = name.toLowerCase();
        const endings = suffixes(lower);
        const language = first(icons.languages.names, [lower]) || first(icons.languages.extensions, endings);
        return pick(icons, light, theme =>
            first(theme.fileNames, [lower]) ||
            first(theme.fileExtensions, endings) ||
            (language && first(theme.languageIds, [language]))
        ) || pick(icons, light, theme => theme.file);
    }

    function folderIcon(icons, name, { root, expanded, light }) {
        const lower = [name.toLowerCase()];
        return pick(icons, light, theme => {
            if (root) {
                const icon = (expanded && theme.rootFolderExpanded) || theme.rootFolder;
                if (icon) {
                    return icon;
                }
            }
            return first(expanded ? theme.folderNamesExpanded : theme.folderNames, lower);
        }) || pick(icons, light, theme => (expanded && theme.folderExpanded) || theme.folder);
    }

    // The theme's light section overrides its base section.
    function pick(icons, light, find) {
        const id = (light && icons.light && find(icons.light)) || find(icons.base);
        return id && icons.definitions[id];
    }

    return { fileIcon, folderIcon };
})();

if (typeof module !== 'undefined') {
    module.exports = FileIcons;
}
