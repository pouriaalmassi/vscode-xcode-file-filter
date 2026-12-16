const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { changedFiles, statusLetter } = require('../git');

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

    const app = await changedFiles(path.join(repo, 'app'));
    assert.deepStrictEqual(Object.fromEntries([...app].sort()), {
        'edited.txt': 'M', 'new name.txt': 'R', 'new/untracked.txt': '?', 'staged.txt': 'A'
    });
    assert.strictEqual((await changedFiles(repo)).get('top.txt'), 'M');
});

test('turns porcelain codes into the letters Xcode shows', () => {
    const letters = ['??', ' M', 'M ', 'MM', 'A ', 'AM', ' D', 'R ', 'RM', 'UU', 'AA', 'DU']
        .map(code => statusLetter(code)).join('');
    assert.strictEqual(letters, '?MMMAADRRCCC');
});

test('reports nothing outside a Git repository', async t => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'file-filter-'));
    t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
    assert.strictEqual(await changedFiles(folder), undefined);
    assert.strictEqual(await changedFiles(folder, '/no/such/git'), undefined);
});
