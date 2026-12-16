# Xcode File Filter

Filter your project's files the way Xcode's navigator does. Type in the field below the file tree and it narrows to the files whose name contains that text, inside the folders they live in, with the match in bold.

| Xcode | VS Code with this extension |
| --- | --- |
| ![Typing "icon" in the filter field of Xcode's project navigator](images/filter-xcode.gif) | ![Typing "icon" in the filter field of Xcode File Filter in VS Code](images/filter-vscode.gif) |

## Use it

Click the filter icon in the activity bar, or press **⌥⌘J**, the same shortcut as Xcode (**Ctrl+Alt+J** on Windows and Linux). Then start typing.

| Key | Action |
| --- | --- |
| ↑ ↓ | Move through the list, also from the filter field |
| ← → | Collapse or expand folders, when the list has focus |
| Return | Open the selected file, or the first match |
| Esc | Clear the filter |

Files with a source control status show a letter at the right, as in Xcode: **M** modified, **A** added, **?** untracked, **D** deleted, **R** renamed, **C** in conflict.

Click the **±** button at the right of the field to list only files with a source control status: staged, modified, untracked or in conflict, as `git status` reports them. It works together with the text you type. The button appears when the workspace is in a Git repository.

Click a file to preview it, or double-click to keep it open. Clearing the filter brings back the folders as you had them.

The view uses your file icon theme and color theme, and updates as files are added, deleted and changed.

## Good to know

- It is a view of its own. VS Code does not let extensions filter the built-in Explorer.
- The filter matches file names, not folder names, and ignores case.
- Files hidden by `files.exclude` or `search.exclude` are not listed, so add build folders there to keep them out of the results. Files ignored by Git are listed.
- Empty folders are not shown.
- Renaming, moving and deleting files still happens in the Explorer.

## Development

Open the [repository](https://github.com/pouriaalmassi/vscode-xcode-file-filter) in VS Code and press F5 to try your changes in a new window. There is no build step. Run the tests with `npm test`.

Found a problem? [Open an issue](https://github.com/pouriaalmassi/vscode-xcode-file-filter/issues).

This extension is not affiliated with Apple. Xcode is a trademark of Apple Inc.
