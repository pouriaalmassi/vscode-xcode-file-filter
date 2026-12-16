// Asks Git which files have a source control status. Runs the git command itself rather
// than going through the built-in Git extension, which is not always running.
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

function git(gitPath, args, cwd) {
    return new Promise(resolve => {
        execFile(
            gitPath,
            // Keeps status from rewriting the index, which would trigger the file watcher again.
            ['--no-optional-locks', ...args],
            { cwd, maxBuffer: 64 * 1024 * 1024, windowsHide: true },
            (error, stdout) => resolve(error ? undefined : stdout)
        );
    });
}

// The paths, relative to `folder`, of the files in it that are staged, modified,
// untracked or in conflict; or undefined when the folder is not in a Git repository
// or Git cannot be run.
async function changedFiles(folder, gitPath = 'git') {
    const top = await git(gitPath, ['rev-parse', '--show-toplevel'], folder);
    const status = top && await git(gitPath, ['status', '--porcelain=v1', '-z', '--untracked-files=all'], folder);
    if (status === undefined) {
        return undefined;
    }
    // Git reports paths from the repository root, with symbolic links resolved.
    const inRepository = path.relative(top.trim(), fs.realpathSync.native(folder)).split(path.sep).join('/');
    const prefix = inRepository ? `${inRepository}/` : '';

    const entries = status.split('\0');
    const files = [];
    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (entry.length < 4) {
            continue;
        }
        const file = entry.slice(3);
        if (file.startsWith(prefix)) {
            files.push(file.slice(prefix.length));
        }
        // A rename or copy is followed by the path it came from.
        if (/[RC]/.test(entry.slice(0, 2))) {
            i++;
        }
    }
    return files;
}

module.exports = { changedFiles };
