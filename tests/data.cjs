const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function project(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-data-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const folder of ['scripts', 'config', 'src']) {
    fs.cpSync(path.resolve(__dirname, '..', folder), path.join(directory, folder), { recursive: true });
  }
  const file = name => path.join(directory, name);
  const run = (args, nodeArgs = []) => spawnSync(process.execPath, [...nodeArgs, 'scripts/data.mjs', ...args], {
    cwd: directory, encoding: 'utf8'
  });
  return { file, run };
}

test('CSV requires an explicit allergen review only for new or changed declarations', t => {
  const { file, run } = project(t);
  const menuPath = file('config/menu.json');
  const before = fs.readFileSync(menuPath);
  const current = JSON.parse(before).items.find(item => item.id === 'burrata');
  const csv = file('update.csv');
  const command = ['import-csv', csv];
  fs.writeFileSync(csv, 'id;allergens\nburrata;' + [...current.allergens].reverse().join('|') + '\n');
  assert.equal(run(command).status, 0);

  fs.writeFileSync(csv, 'id;allergens\nburrata;2\n');
  for (const args of [command, [...command, '--apply']]) {
    const result = run(args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /verificare la dichiarazione degli allergeni/);
    assert.deepEqual(fs.readFileSync(menuPath), before);
  }

  fs.writeFileSync(csv, 'id;allergensStatus\nburrata;unknown\n');
  assert.match(run(command).stderr, /allergeni da verificare/);
  fs.writeFileSync(csv, 'id;allergensStatus\nburrata;verified\n');
  assert.equal(run(command).status, 0);
  fs.writeFileSync(csv, 'id;allergensStatus\nnuovo;verified\n');
  assert.match(run(command).stderr, /entrambe le colonne/);
  fs.writeFileSync(csv, 'id;allergensStatus;allergens\nburrata;verified\n');
  assert.match(run(command).stderr, /numero di colonne/);

  fs.writeFileSync(csv, 'id;allergens;allergensStatus\nburrata;2;verified\n');
  assert.equal(run(command).status, 0);
  assert.deepEqual(fs.readFileSync(menuPath), before);
  const applied = run([...command, '--apply']);
  assert.equal(applied.status, 0, applied.stderr);
  const updated = JSON.parse(fs.readFileSync(menuPath)).items.find(item => item.id === current.id);
  assert.deepEqual(updated, { ...current, allergens: [2] });
});

test('JSON restore rolls back the first replacement if the second rename fails', t => {
  const { file, run } = project(t);
  const sitePath = file('config/site.json');
  const menuPath = file('config/menu.json');
  const originalSite = fs.readFileSync(sitePath);
  const originalMenu = fs.readFileSync(menuPath);
  const site = JSON.parse(originalSite);
  const menu = JSON.parse(originalMenu);
  site.restaurant.name = 'Nuovo locale';
  menu.items[0].price += 1;
  const snapshot = file('restore.json');
  fs.writeFileSync(snapshot, JSON.stringify({ schemaVersion: 2, site, menu }));
  const command = ['restore-json', snapshot, '--apply'];
  const fault = file('rename-failure.cjs');
  fs.writeFileSync(fault, `
    const assert = require('node:assert/strict');
    const fs = require('node:fs');
    const path = require('node:path');
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (path.basename(to) === 'menu.json') {
        const updated = JSON.parse(fs.readFileSync(path.join(path.dirname(to), 'site.json')));
        assert.equal(updated.restaurant.name, 'Nuovo locale');
        throw new Error('Errore simulato sulla seconda sostituzione');
      }
      return rename(from, to);
    };
  `);

  const failure = run(command, ['--require', fault]);
  assert.equal(failure.status, 1);
  assert.match(failure.stderr, /Errore simulato sulla seconda sostituzione/);
  assert.deepEqual(fs.readFileSync(sitePath), originalSite);
  assert.deepEqual(fs.readFileSync(menuPath), originalMenu);
  assert.equal(fs.existsSync(file('config/.menu-update')), false);
  assert.equal(fs.readdirSync(file('config/backups')).length, 1);

  const retry = run(command);
  assert.equal(retry.status, 0, retry.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(sitePath)), site);
  assert.deepEqual(JSON.parse(fs.readFileSync(menuPath)), menu);
});
