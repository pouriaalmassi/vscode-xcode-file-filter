(() => {
    const ROW_HEIGHT = 22;
    const OVERSCAN = 8;
    const INDENT = 12;
    const SVG = 'http://www.w3.org/2000/svg';
    const STATUS_NAMES = { M: 'Modified', A: 'Added', '?': 'Untracked', D: 'Deleted', R: 'Renamed', C: 'Conflicted' };

    const vscode = acquireVsCodeApi();
    const list = document.getElementById('list');
    const rowsElement = document.getElementById('rows');
    const message = document.getElementById('message');
    const bar = document.getElementById('bar');
    const input = document.getElementById('filter');
    const clear = document.getElementById('clear');
    const changesButton = document.getElementById('changes');

    const saved = vscode.getState() || {};
    // Folders the user flipped from their default: roots start open, the rest closed.
    const toggled = new Set(saved.toggled);
    // While filtering everything starts open, so collapsed folders are tracked apart
    // and the unfiltered layout comes back untouched.
    const collapsedInFilter = new Set();
    let selected = saved.selected;
    let tree;
    let rows = [];
    let icons;
    // The status letter of each file with a source control status, by id, or undefined
    // when the workspace is not in a Git repository.
    let changed;
    // Whether the ± button is on: only files with a source control status are listed.
    let changesOnly = Boolean(saved.changesOnly);
    input.value = saved.query || '';

    const query = () => input.value.trim();
    const changedFilter = () => (changesOnly ? changed : undefined);
    const filtering = () => Boolean(query() || changedFilter());

    function isExpanded(node) {
        return filtering() ? !collapsedInFilter.has(node.id) : toggled.has(node.id) !== (node.path === '');
    }

    function setExpanded(node, expanded) {
        if (isExpanded(node) === expanded) {
            return;
        }
        const set = filtering() ? collapsedInFilter : toggled;
        set.has(node.id) ? set.delete(node.id) : set.add(node.id);
        update();
    }

    function update() {
        const text = query();
        const changedOnly = changedFilter();
        clear.hidden = !input.value;
        changesButton.hidden = !changed;
        changesButton.setAttribute('aria-pressed', changesOnly);
        bar.classList.toggle('active', filtering());
        vscode.setState({ query: input.value, changesOnly, toggled: [...toggled], selected });
        if (!tree) {
            return;
        }
        rows = FileTree.rows(tree, text, isExpanded, changedOnly);
        message.hidden = rows.length > 0;
        message.textContent = !tree.length ? 'Open a folder to see its files.'
            : !changedOnly ? `No files match “${text}”.`
            : text ? `No changed files match “${text}”.`
            : 'No files have source control changes.';
        rowsElement.style.height = `${rows.length * ROW_HEIGHT}px`;
        draw();
    }

    function draw() {
        const start = Math.max(0, Math.floor(list.scrollTop / ROW_HEIGHT) - OVERSCAN);
        const end = Math.ceil((list.scrollTop + list.clientHeight) / ROW_HEIGHT) + OVERSCAN;
        rowsElement.replaceChildren(...rows.slice(start, end).map((row, i) => rowElement(row, start + i)));
        const active = rowsElement.querySelector('.selected');
        active ? list.setAttribute('aria-activedescendant', active.id) : list.removeAttribute('aria-activedescendant');
    }

    function rowElement(row, index) {
        const { node } = row;
        const element = document.createElement('div');
        element.className = 'row';
        element.id = `row-${index}`;
        element.dataset.index = index;
        element.title = node.path || node.name;
        element.style.top = `${index * ROW_HEIGHT}px`;
        element.style.paddingLeft = `${4 + row.depth * INDENT}px`;
        element.setAttribute('role', 'treeitem');
        element.setAttribute('aria-level', row.depth + 1);
        element.setAttribute('aria-selected', node.id === selected);
        element.classList.toggle('selected', node.id === selected);
        if (row.isFolder) {
            element.setAttribute('aria-expanded', row.expanded);
        }

        const twistie = svg(row.isFolder ? 'M6 4l4 4-4 4' : '');
        twistie.setAttribute('class', row.expanded ? 'twistie expanded' : 'twistie');
        element.append(twistie, iconElement(row), labelElement(row));
        const status = !row.isFolder && changed && changed.get(node.id);
        if (status) {
            const badge = document.createElement('span');
            badge.className = 'status';
            badge.textContent = status;
            badge.title = STATUS_NAMES[status];
            element.append(badge);
            element.title += ` • ${STATUS_NAMES[status]}`;
        }
        return element;
    }

    function labelElement({ node, match }) {
        const label = document.createElement('span');
        label.className = 'label';
        if (!match) {
            label.textContent = node.name;
            return label;
        }
        const bold = document.createElement('b');
        bold.textContent = node.name.slice(...match);
        label.append(dim(node.name.slice(0, match[0])), bold, dim(node.name.slice(match[1])));
        return label;
    }

    function dim(text) {
        const span = document.createElement('span');
        span.className = 'dim';
        span.textContent = text;
        return span;
    }

    function iconElement({ node, isFolder, expanded }) {
        const element = document.createElement('span');
        element.className = 'icon';
        const light = /\bvscode-(high-contrast-)?light\b/.test(document.body.className);
        const icon = icons && (isFolder
            ? FileIcons.folderIcon(icons, node.name, { root: node.path === '', expanded, light })
            : FileIcons.fileIcon(icons, node.name, light));
        if (icon && icon.src) {
            const image = document.createElement('img');
            image.src = icon.src;
            image.alt = '';
            element.append(image);
        } else if (icon && icon.character) {
            const font = icons.fonts.find(each => each.id === icon.font) || icons.fonts[0] || {};
            element.textContent = icon.character.replace(/\\([0-9a-f]+)/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
            element.setAttribute('aria-hidden', 'true');
            element.style.fontFamily = `"${fontName(font)}"`;
            element.style.fontSize = icon.size || font.size || '';
            element.style.color = icon.color || '';
        } else {
            // Many themes, the default included, have no folder icon.
            element.append(svg(isFolder
                ? 'M1.5 3.5a1 1 0 0 1 1-1h3.6l1.5 1.5h5.9a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z'
                : 'M4 1.5h5l3.5 3.5v9.5H4zM5 2.5v11h6.5V5.5h-3v-3z'));
        }
        return element;
    }

    function svg(path) {
        const element = document.createElementNS(SVG, 'svg');
        element.setAttribute('viewBox', '0 0 16 16');
        element.setAttribute('aria-hidden', 'true');
        const shape = document.createElementNS(SVG, 'path');
        shape.setAttribute('d', path);
        shape.setAttribute('fill-rule', 'evenodd');
        element.append(shape);
        return element;
    }

    const fontName = font => `file-icons-${font.id}`;

    function loadFonts() {
        for (const font of icons ? icons.fonts : []) {
            const face = new FontFace(fontName(font), font.src, { weight: font.weight, style: font.style });
            document.fonts.add(face);
            face.load().catch(error => console.warn('File Filter: icon font failed to load', error));
        }
    }

    function select(index) {
        const row = rows[index];
        if (!row) {
            return;
        }
        selected = row.node.id;
        const top = index * ROW_HEIGHT;
        if (top < list.scrollTop) {
            list.scrollTop = top;
        } else if (top + ROW_HEIGHT > list.scrollTop + list.clientHeight) {
            list.scrollTop = top + ROW_HEIGHT - list.clientHeight;
        }
        update();
    }

    function activate(row, pin) {
        if (row.isFolder) {
            setExpanded(row.node, !row.expanded);
        } else {
            vscode.postMessage({ type: 'open', root: row.node.root, path: row.node.path, pin });
        }
    }

    const selectedIndex = () => rows.findIndex(row => row.node.id === selected);

    // Keys that act on the list from either the list or the filter field.
    function navigate(event) {
        const index = selectedIndex();
        const page = Math.max(1, Math.floor(list.clientHeight / ROW_HEIGHT) - 1);
        switch (event.key) {
            case 'ArrowDown':
                select(Math.min(index + 1, rows.length - 1));
                return true;
            case 'ArrowUp':
                select(index < 0 ? rows.length - 1 : Math.max(index - 1, 0));
                return true;
            case 'PageDown':
                select(Math.min(index + page, rows.length - 1));
                return true;
            case 'PageUp':
                select(Math.max(index - page, 0));
                return true;
            case 'Enter': {
                const row = rows[index] || (filtering() && rows.find(each => !each.isFolder));
                if (row) {
                    selected = row.node.id;
                    update();
                    activate(row, true);
                }
                return true;
            }
            case 'Escape':
                clearFilter();
                return true;
        }
        return false;
    }

    function navigateTree(event) {
        const index = selectedIndex();
        const row = rows[index];
        switch (event.key) {
            case 'Home':
                select(0);
                return true;
            case 'End':
                select(rows.length - 1);
                return true;
            case ' ':
                if (row) {
                    activate(row, false);
                }
                return true;
            case 'ArrowRight':
                if (row && row.isFolder) {
                    row.expanded ? select(index + 1) : setExpanded(row.node, true);
                }
                return true;
            case 'ArrowLeft':
                if (row && row.isFolder && row.expanded) {
                    setExpanded(row.node, false);
                } else if (row) {
                    select(rows.findLastIndex((each, i) => i < index && each.depth < row.depth));
                }
                return true;
        }
        return false;
    }

    function clearFilter() {
        input.value = '';
        filterChanged();
        input.focus();
    }

    function toggleChanges() {
        changesOnly = !changesOnly;
        filterChanged();
    }

    function filterChanged() {
        collapsedInFilter.clear();
        if (filtering()) {
            // Return should open the first match, not something selected earlier.
            selected = undefined;
        }
        list.scrollTop = 0;
        update();
    }

    input.addEventListener('input', filterChanged);
    clear.addEventListener('click', clearFilter);
    changesButton.addEventListener('click', toggleChanges);

    document.addEventListener('keydown', event => {
        if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.target.closest('button')) {
            return;
        }
        if (navigate(event) || (event.target === list && navigateTree(event))) {
            event.preventDefault();
        }
    });

    list.addEventListener('click', event => {
        const element = event.target.closest('.row');
        if (element) {
            const row = rows[element.dataset.index];
            selected = row.node.id;
            update();
            // The second click of a double click keeps the file open; it must not re-toggle a folder.
            if (event.detail === 1 || !row.isFolder) {
                activate(row, event.detail > 1);
            }
        }
    });

    list.addEventListener('scroll', () => requestAnimationFrame(draw));
    new ResizeObserver(draw).observe(list);
    // Switching between light and dark themes changes the body's class.
    new MutationObserver(draw).observe(document.body, { attributeFilter: ['class'] });

    window.addEventListener('message', ({ data }) => {
        switch (data.type) {
            case 'icons':
                icons = data.icons;
                loadFonts();
                draw();
                break;
            case 'files':
                tree = FileTree.build(data.roots);
                update();
                break;
            case 'changes':
                changed = data.changed ? new Map(data.changed) : undefined;
                update();
                break;
            case 'focus':
                input.focus();
                input.select();
                break;
        }
    });

    update();
    vscode.postMessage({ type: 'ready' });
})();
