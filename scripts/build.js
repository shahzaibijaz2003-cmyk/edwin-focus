// Deterministic bundle. The only required build dependency is Node itself.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, 'src', file), 'utf8').replace(/\r\n/g, '\n').trimEnd();
const offline = read('index.html').replace(/<!-- bundle:([\w.-]+) -->/g, (_, file) => {
  if (file === 'license') {
    const notice = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8').replace(/\r\n/g, '\n').trim();
    if (notice.includes('--')) throw new Error('Invalid license comment');
    return '<!--\n' + notice + '\n-->';
  }
  const groups = {
    'style.css':['assets.css','style.css','daily.css','tasks.css','routine.css','smart.css','shifts.css','agenda.css','insights.css'],
    'core.js':['core.js','daily.js','tasks.js','routine.js','smart.js','shifts.js','agenda.js','insights.js']
  };
  const data = (groups[file] || [file]).map(read).join('\n');
  if (file.endsWith('.js') && !/<\/script/i.test(data)) return '<script>\n' + data + '\n</script>';
  if (file.endsWith('.css')) return '<style>\n' + data + '\n</style>';
  if (file.endsWith('.svg')) return data;
  throw new Error('Invalid bundle entry ' + file);
}) + '\n';
for (const name of ['dist/EDWIN-Focus.html','docs/index.html']) {
  const html = name==='docs/index.html' ? require('./online.js').hosted(offline) : offline;
  const out = path.join(root,name);
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8').replace(/\r\n/g, '\n') !== html) {
      throw new Error(name+' differs from source. Run node scripts/build.js');
    }
    console.log('Verified '+name);
  } else {
    fs.mkdirSync(path.dirname(out), {recursive: true});
    fs.writeFileSync(out, html);
    console.log('Built '+name);
  }
}
