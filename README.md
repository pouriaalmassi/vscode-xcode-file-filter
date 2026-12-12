# File Filter

An Xcode-style file navigator for VS Code: a file tree with a filter field below it. Typing narrows the tree to files whose name contains the text, keeps the folders leading to them, and bolds the match.

## Try it

Open this folder in VS Code and press F5, then open a project in the new window. Or, from a terminal:

```sh
code --extensionDevelopmentPath="$PWD" /path/to/a/project
```

Click the filter icon in the activity bar, or press ⌥⌘J (Ctrl+Alt+J on Windows and Linux).

| Key | Action |
| --- | --- |
| ↑ ↓ | Move through the list, also from the filter field |
| ← → | Collapse or expand, when the list has focus |
| Return | Open the selected file, or the first match |
| Esc | Clear the filter |

Files hidden by `files.exclude` or `search.exclude` are not listed. Empty folders are not shown.

## Layout

- `extension.js`: registers the view, scans and watches the workspace, opens files
- `iconTheme.js`: reads the active file icon theme
- `media/`: the page shown in the sidebar; `tree.js` and `icons.js` are plain logic with no DOM
- `test/`: run with `npm test`
