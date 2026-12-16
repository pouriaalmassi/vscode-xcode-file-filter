const test = require('node:test');
const assert = require('node:assert');
const { build, match, rows } = require('../media/tree');
const { fileIcon, folderIcon } = require('../media/icons');

const tree = build([{
    uri: 'file:///app',
    name: 'App',
    files: ['Main.swift', 'README.md', 'Tests/B.swift', 'Tests/a.swift', 'docs/guide/intro.md', 'File10.txt', 'File2.txt']
}]);
const all = () => true;
const outline = list => list.map(row => '  '.repeat(row.depth) + row.node.name);

test('lists folders first, sorted naturally', () => {
    assert.deepStrictEqual(outline(rows(tree, '', all)), [
        'App', '  docs', '    guide', '      intro.md', '  Tests', '    a.swift', '    B.swift',
        '  File2.txt', '  File10.txt', '  Main.swift', '  README.md'
    ]);
});

test('keeps only matching files and the folders leading to them', () => {
    assert.deepStrictEqual(outline(rows(tree, '.SWIFT', all)), [
        'App', '  Tests', '    a.swift', '    B.swift', '  Main.swift'
    ]);
});

test('matches file names, not folder names', () => {
    assert.deepStrictEqual(rows(tree, 'guide', all), []);
});

test('a collapsed folder stays listed only if it contains a match', () => {
    const collapsed = node => node.path === '';
    assert.deepStrictEqual(outline(rows(tree, '.swift', collapsed)), ['App', '  Tests', '  Main.swift']);
    assert.deepStrictEqual(outline(rows(tree, '', () => false)), ['App']);
});

test('with a set of changed files, keeps only those and the folders leading to them', () => {
    const changed = new Set(['file:///app\nTests/B.swift', 'file:///app\nREADME.md']);
    assert.deepStrictEqual(outline(rows(tree, '', all, changed)), ['App', '  Tests', '    B.swift', '  README.md']);
    assert.deepStrictEqual(outline(rows(tree, '.swift', all, changed)), ['App', '  Tests', '    B.swift']);
    assert.deepStrictEqual(outline(rows(tree, '', node => node.path === '', changed)), ['App', '  Tests', '  README.md']);
    assert.deepStrictEqual(rows(tree, '', all, new Set()), []);
});

test('reports the matched range', () => {
    assert.deepStrictEqual(match('AppVersion.swift', '.Swift'), [10, 16]);
    assert.strictEqual(match('README.md', '.swift'), undefined);
});

test('icon lookup follows name, longest extension, language, default', () => {
    const icons = {
        definitions: { name: 'N', spec: 'S', swift: 'W', file: 'F', lightFile: 'L', dir: 'D' },
        base: { file: 'file', folder: 'dir', fileNames: { 'package.json': 'name' }, fileExtensions: { 'test.ts': 'spec' }, languageIds: { swift: 'swift' } },
        light: { file: 'lightFile' },
        languages: { names: {}, extensions: { swift: 'swift' } }
    };
    assert.strictEqual(fileIcon(icons, 'package.json'), 'N');
    assert.strictEqual(fileIcon(icons, 'a.test.ts'), 'S');
    assert.strictEqual(fileIcon(icons, 'A.swift'), 'W');
    assert.strictEqual(fileIcon(icons, 'A.swift', true), 'W');
    assert.strictEqual(fileIcon(icons, 'constructor'), 'F');
    assert.strictEqual(fileIcon(icons, 'x', true), 'L');
    assert.strictEqual(folderIcon(icons, 'src', { expanded: true }), 'D');
});
