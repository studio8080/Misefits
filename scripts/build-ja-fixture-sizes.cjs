#!/usr/bin/env node
// Regenerate the dimension tables and counts in the existing Japanese guide.
// The editorial notes and advertising slots remain in the page, not in a copy.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'fixture-sizes.html');
const read = name => fs.readFileSync(name, 'utf8').replace(/\r\n/g, '\n');
const app = read(path.join(root, 'index.html'));
const source = app.match(/const LIBRARY =\s*(\[[\s\S]+?\]);\s*const ITEM_INDEX/);
assert(source, 'Cannot find the fixture library');
const library = new Function('return ' + source[1])();
const groups = library.filter(c => c.cat !== '自由図形');
const parts = groups.flatMap(c => c.items);
const total = parts.length;
const paid = parts.filter(p => p.pro).length;
const free = total - paid;
const escape = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function row(p) {
  assert(['rect', 'circle'].includes(p.shape), 'Review new fixture shape ' + p.key);
  assert(p.w > 0 && p.d > 0);
  const round = p.shape === 'circle';
  const size = round ? 'φ' + p.w : p.w + ' × ' + p.d;
  return '          <tr><td>' + escape(p.name) + (p.pro ? '<span class="pro-tag">PRO</span>' : '') +
    '</td><td class="num">' + size + '</td><td>' + (round ? '円' : '長方形') +
    '</td><td>' + (p.pro ? 'MiseFits Pro' : '無料') + '</td></tr>';
}
const current = read(file);
assert.equal((current.match(/class="blk cat"/g) || []).length, groups.length,
  'A new category requires a Japanese heading and editorial note');
const old = current.match(/<strong>(\d+)点<\/strong>（無料\d+点／Pro\d+点）/);
assert(old, 'Missing Japanese catalogue summary');
let out = current.replace(old[0], '<strong>' + total + '点</strong>（無料' + free + '点／Pro' + paid + '点）')
  .replace(/(業種別|寸法（mm）を|寸法を)\d+点/g, '$1' + total + '点');
groups.forEach(({cat, items}, i) => {
  const section = out.match(new RegExp('<section class="blk cat" id="c' + i + '">[\\s\\S]+?</section>'));
  const label = escape(cat);
  assert(section && section[0].includes('<h2>' + label + '<span class="cat-count">'),
    'Check category anchors for ' + cat);
  const chip = out.match(new RegExp('<a href="#c' + i + '">[^<]+<span>\\d+点</span></a>'));
  assert(chip && chip[0].includes('>' + label + '<span>'));
  assert(section[0].includes('<tbody>'));
  out = out.replace(chip[0], () => chip[0].replace(/\d+点/, items.length + '点'))
    .replace(section[0], () => section[0]
      .replace(/class="cat-count">\d+点/, 'class="cat-count">' + items.length + '点')
      .replace(/<tbody>[\s\S]*?<\/tbody>/, () => '<tbody>\n' + items.map(row).join('\n') + '\n        </tbody>'));
});
if (process.argv.includes('--check')) assert(out === current, 'Regenerate fixture-sizes.html');
else if (out !== current) fs.writeFileSync(file, out);
console.log('fixture-sizes.html: ' + total + ' fixtures, ' + free + ' free and ' + paid + ' Pro.');
