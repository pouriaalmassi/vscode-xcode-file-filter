const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { changedFiles } = require('../git');

test('lists staged, modified, untracked and renamed files, relative to the folder', async t => {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'file-filter-'));
    t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
    const run = (...args) => execFileSync('git', args, { cwd: repo, stdio: 'ignore' });
    const write = (file, text) => {
        fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
        fs.writeFileSync(path.join(repo, file), text);
    };

    run('init', '-q');
    run('config', 'user.email', 'test@example.com');
    run('config', 'user.name', 'Test');
    for (const file of ['top.txt', 'app/same.txt', 'app/edited.txt', 'app/old name.txt']) {
        write(file, file);
    }
    run('add', '.');
    run('commit', '-q', '-m', 'start');

    write('top.txt', 'changed');
    write('app/edited.txt', 'changed');
    write('app/new/untracked.txt', 'new');
    write('app/staged.txt', 'new');
    run('add', 'app/staged.txt');
    run('mv', 'app/old name.txt', 'app/new name.txt');

    assert.deepStrictEqual((await changedFiles(path.join(repo, 'app'))).sort(), [
        'edited.txt', 'new name.txt', 'new/untracked.txt', 'staged.txt'
    ]);
    assert.deepStrictEqual((await changedFiles(repo)).length, 5);
});

test('reports nothing outside a Git repository', async t => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'file-filter-'));
    t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
    assert.strictEqual(await changedFiles(folder), undefined);
    assert.strictEqual(await changedFiles(folder, '/no/such/git'), undefined);
});
