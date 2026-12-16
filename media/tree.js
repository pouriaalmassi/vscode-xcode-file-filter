// Pure tree logic, shared by the webview (as a global) and the Node tests.
const FileTree = (() => {
    const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;

    const byName = (a, b) => compare(a.name, b.name);

    // Turns [{ uri, name, files: ['a/b.txt'] }] into nested, sorted nodes.
    function build(roots) {
        return roots.map(root => {
            const node = folder(root.name, root.uri, root.uri, '');
            const folders = new Map([['', node]]);
            const folderAt = path => {
                let found = folders.get(path);
                if (!found) {
                    const slash = path.lastIndexOf('/');
                    found = folder(path.slice(slash + 1), `${root.uri}\n${path}`, root.uri, path);
                    folders.set(path, found);
                    folderAt(path.slice(0, Math.max(slash, 0))).folders.push(found);
                }
                return found;
            };
            for (const path of root.files) {
                const slash = path.lastIndexOf('/');
                folderAt(path.slice(0, Math.max(slash, 0))).files.push({
                    id: `${root.uri}\n${path}`,
                    name: path.slice(slash + 1),
                    root: root.uri,
                    path
                });
            }
            for (const each of folders.values()) {
                each.folders.sort(byName);
                each.files.sort(byName);
            }
            return node;
        });
    }

    function folder(name, id, root, path) {
        return { id, name, root, path, folders: [], files: [] };
    }

    // Where `query` occurs in `name`, ignoring case, as [start, end], or undefined.
    function match(name, query) {
        const start = name.toLowerCase().indexOf(query.toLowerCase());
        return start < 0 ? undefined : [start, start + query.length];
    }

    // Flattens the tree into visible rows. With a query, only files whose name matches
    // are kept, and with a set (or map) of changed ids only the files in it, along with the
    // folders leading to them.
    function rows(tree, query, isExpanded, changed) {
        const filtering = Boolean(query || changed);
        const result = [];
        const visit = (node, depth) => {
            const index = result.length;
            const expanded = isExpanded(node);
            result.push({ node, depth, isFolder: true, expanded });
            if (!expanded && !filtering) {
                return true;
            }
            let found = false;
            for (const child of node.folders) {
                found = visit(child, depth + 1) || found;
            }
            for (const file of node.files) {
                const range = query ? match(file.name, query) : undefined;
                if ((!query || range) && (!changed || changed.has(file.id))) {
                    result.push({ node: file, depth: depth + 1, isFolder: false, match: range });
                    found = true;
                }
            }
            if (filtering && !found) {
                result.length = index;
            } else if (!expanded) {
                result.length = index + 1;
            }
            return found;
        };
        tree.forEach(root => visit(root, 0));
        return result;
    }

    return { build, match, rows };
})();

if (typeof module !== 'undefined') {
    module.exports = FileTree;
}
