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

test('CSV requires an explicit allergen review for new or changed declarations', t => {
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

test('CSV rejects unknown, empty and duplicate headers before writing', t => {
  const { file, run } = project(t);
  const menuPath = file('config/menu.json');
  const before = fs.readFileSync(menuPath);
  const csv = file('headers.csv');
  for (const [columns, error] of [
    ['id;prcie', /Colonne CSV non riconosciute.*"prcie"/],
    ['id;price;', /Colonne CSV non riconosciute.*""/],
    ['id;price; price ', /Colonne duplicate/]
  ]) {
    fs.writeFileSync(csv, columns+'\nburrata;13;14\n');
    for (const flags of [[], ['--apply']]) {
      const result = run(['import-csv', csv, ...flags]);
      assert.equal(result.status, 1);
      assert.match(result.stderr, error);
    }
  }
  assert.deepEqual(fs.readFileSync(menuPath), before);
  assert.equal(fs.existsSync(file('config/backups')), false);
});

test('CSV preview and apply report the actual changed fields and count unchanged and new rows', t => {
  const { file, run } = project(t);
  const menuPath = file('config/menu.json');
  const before = fs.readFileSync(menuPath);
  const menu = JSON.parse(before);
  const updatedItem = menu.items.find(item => item.id === 'tartare');
  const previousPrice = updatedItem.price;
  const previousEnglishName = updatedItem.name.en;
  const quote = value => '"'+String(value).replaceAll('"','""')+'"';
  const row = item => [
    item.id,item.category,item.name.it,item.name.en,item.description.it,item.description.en,
    item.price,item.ingredients.map(i=>i.it).join('|'),item.ingredients.map(i=>i.en).join('|'),
    item.allergens.join('|'),'verified'
  ].map(quote).join(';');
  const unchanged = menu.items.find(item => item.id === 'burrata');
  const updated = {
    ...updatedItem,
    price: '17,23',
    name: {...updatedItem.name,en: 'Tartare "of the day"'}
  };
  const added = {
    ...unchanged,
    id: 'piatto-nuovo',
    name: {it:'Piatto nuovo',en:'New dish'},
    description: {it:'Descrizione; su due righe\nSeconda riga',en:'Dish description'}
  };
  const csv = file('changes.csv');
  fs.writeFileSync(csv,[
    'id;category;name_it;name_en;description_it;description_en;price;ingredients_it;ingredients_en;allergens;allergensStatus',
    row(updated),row(unchanged),row(added)
  ].join('\r\n'));

  const command = ['import-csv',csv];
  const preview = run(command);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Righe nuove 1 · Modificate 1 · Invariate 1/);
  const modified = preview.stdout.split('- tartare (modificata)\n')[1].split('- piatto-nuovo (nuova)\n')[0];
  assert.deepEqual(modified.trim().split('\n').map(line=>line.trim()),[
    'name_en  '+JSON.stringify(previousEnglishName)+' → '+JSON.stringify(updated.name.en),
    'price  '+previousPrice+' → 17.23'
  ]);
  assert.match(preview.stdout, /description_it  \(assente\) → "Descrizione; su due righe\\nSeconda riga"/);
  assert.doesNotMatch(preview.stdout, /burrata \(modificata\)/);
  assert.deepEqual(fs.readFileSync(menuPath), before);
  assert.equal(fs.existsSync(file('config/backups')), false);

  const applied = run([...command,'--apply']);
  assert.equal(applied.status, 0, applied.stderr);
  assert.match(applied.stdout, /Righe nuove 1 · Modificate 1 · Invariate 1/);
  const actual = JSON.parse(fs.readFileSync(menuPath));
  assert.deepEqual(actual.items.find(item=>item.id===updatedItem.id),{...updatedItem,price:17.23,name:updated.name});
  assert.deepEqual(actual.items.find(item=>item.id===unchanged.id),unchanged);
  assert.deepEqual(actual.items.find(item=>item.id===added.id).description,added.description);
  assert.equal(fs.readdirSync(file('config/backups')).length,1);
});

test('applying an unchanged CSV leaves the original bytes and creates no backup', t => {
  const { file, run } = project(t);
  const sitePath = file('config/site.json');
  const menuPath = file('config/menu.json');
  const siteBytes = fs.readFileSync(sitePath);
  const menu = JSON.parse(fs.readFileSync(menuPath));
  const item = menu.items.find(entry=>entry.id==='tartare');
  item.diet=null;
  const menuBytes=Buffer.from(JSON.stringify(menu));
  fs.writeFileSync(menuPath,menuBytes);
  const csv = file('unchanged.csv');
  const command = ['import-csv',csv,'--apply'];
  assert.equal(run(['export-csv',csv]).status,0);
  const unchanged = run(command);
  assert.equal(unchanged.status,0,unchanged.stderr);
  assert.match(unchanged.stdout,/Nessuna modifica da applicare/);
  assert.match(unchanged.stdout,new RegExp('Righe nuove 0 · Modificate 0 · Invariate '+menu.items.length));

  fs.writeFileSync(csv,'\uFEFF"id","allergens","price"\r\n"tartare","'+[...item.allergens].reverse().join('|')+'","'+item.price+',00"\r\n');
  const reordered = run(command);
  assert.equal(reordered.status,0,reordered.stderr);
  assert.match(reordered.stdout,/Righe nuove 0 · Modificate 0 · Invariate 1/);
  assert.deepEqual(fs.readFileSync(sitePath),siteBytes);
  assert.deepEqual(fs.readFileSync(menuPath),menuBytes);
  assert.equal(fs.existsSync(file('config/backups')),false);
  assert.equal(fs.existsSync(file('config/.menu-update')),false);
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

  const damagedSite = Buffer.from('{"restaurant":\r\n', 'utf8');
  const menuBeforeFailure = fs.readFileSync(menuPath);
  fs.writeFileSync(sitePath, damagedSite);
  const damagedFailure = run(command, ['--require', fault]);
  assert.equal(damagedFailure.status, 1);
  assert.match(damagedFailure.stderr, /Errore simulato sulla seconda sostituzione/);
  assert.deepEqual(fs.readFileSync(sitePath), damagedSite);
  assert.deepEqual(fs.readFileSync(menuPath), menuBeforeFailure);
  assert.equal(fs.existsSync(file('config/.menu-update')), false);
  const rawBackup = fs.readdirSync(file('config/backups'), {withFileTypes: true}).find(entry => entry.isDirectory());
  assert.deepEqual(fs.readFileSync(file(path.join('config/backups', rawBackup.name, 'site.json'))), damagedSite);
});

test('CSV ingredient changes require explicit review even when the allergen list is unchanged', t => {
  const { file, run } = project(t);
  const menuPath = file('config/menu.json');
  const before = fs.readFileSync(menuPath);
  const original = JSON.parse(before);
  const item = original.items.find(entry => entry.id === 'burrata');
  const csv = file('recipe.csv');
  const command = ['import-csv', csv];
  const ingredients = lang => item.ingredients.map(ingredient => ingredient[lang]).join('|');

  fs.writeFileSync(csv, 'id;ingredients_it;ingredients_en\nburrata; '+ingredients('it')+' ; '+ingredients('en')+' \n');
  assert.equal(run(command).status, 0);
  assert.deepEqual(fs.readFileSync(menuPath), before);

  fs.writeFileSync(csv, 'id;ingredients_en\nburrata;'+ingredients('en')+'|Parsley\n');
  assert.match(run(command).stderr, /colonne degli ingredienti per tutte le lingue attive/);

  const changedRecipe = 'burrata;'+ingredients('it')+'|Prezzemolo;'+ingredients('en')+'|Parsley';
  fs.writeFileSync(csv, 'id;ingredients_it;ingredients_en;allergens\n'+changedRecipe+';'+item.allergens.join('|')+'\n');
  for (const args of [command, [...command, '--apply']]) {
    const result = run(args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /burrata: verificare la dichiarazione degli allergeni/);
    assert.deepEqual(fs.readFileSync(menuPath), before);
  }
  assert.equal(fs.existsSync(file('config/backups')), false);

  fs.writeFileSync(csv, 'id;ingredients_it;ingredients_en;allergens;allergensStatus;allergensReviewed\n'+changedRecipe+';'+item.allergens.join('|')+';verified;yes\n');
  const preview = run(command);
  assert.equal(preview.status, 0, preview.stderr);
  assert.deepEqual(fs.readFileSync(menuPath), before);
  const applied = run([...command, '--apply']);
  assert.equal(applied.status, 0, applied.stderr);
  const updated = JSON.parse(fs.readFileSync(menuPath));
  item.ingredients.push({it:'Prezzemolo',en:'Parsley'});
  assert.deepEqual(updated, original);
});

test('CSV export does not preconfirm changed recipes', t => {
  const { file, run } = project(t);
  const menuPath = file('config/menu.json');
  const before = fs.readFileSync(menuPath);
  const item = JSON.parse(before).items.find(entry => entry.id === 'burrata');
  const csv = file('editable.csv');
  const exported = run(['export-csv', csv]);
  assert.equal(exported.status, 0, exported.stderr);
  const originalCsv = fs.readFileSync(csv, 'utf8');
  assert.match(originalCsv.split('\r\n')[0], /"allergensReviewed"/);

  const ingredients = item.ingredients.map(ingredient => ingredient.en);
  const originalIngredients = '"'+ingredients.join('|')+'"';
  ingredients[0] = 'Fresh burrata cheese';
  const editedCsv = originalCsv.split('\r\n').map(line =>
    line.startsWith('"burrata";') ? line.replace(originalIngredients, '"'+ingredients.join('|')+'"') : line
  ).join('\r\n');
  assert.notEqual(editedCsv, originalCsv);
  const command = ['import-csv', csv];
  fs.writeFileSync(csv, editedCsv);
  for (const args of [command, [...command, '--apply']]) {
    const result = run(args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /allergensReviewed=yes/);
    assert.deepEqual(fs.readFileSync(menuPath), before);
  }
  const declaration = '"'+item.allergens.join('|')+'";"verified";"";';
  const confirmedCsv = editedCsv.split('\r\n').map(line =>
    line.startsWith('"burrata";') ? line.replace(declaration, '"'+item.allergens.join('|')+'";"verified";"yes";') : line
  ).join('\r\n');
  fs.writeFileSync(csv, confirmedCsv);
  const applied = run([...command, '--apply']);
  assert.equal(applied.status, 0, applied.stderr);
  const updated = JSON.parse(fs.readFileSync(menuPath)).items.find(entry => entry.id === 'burrata');
  assert.equal(updated.ingredients[0].en, ingredients[0]);
  assert.ok(!Object.hasOwn(updated, 'allergensReviewed'));
});

test('English-only CSV round trip keeps existing inactive translations', t => {
  const { file, run } = project(t);
  const sitePath = file('config/site.json');
  const menuPath = file('config/menu.json');
  const site = JSON.parse(fs.readFileSync(sitePath));
  site.languages = ['en'];
  site.defaultLanguage = 'en';
  fs.writeFileSync(sitePath, JSON.stringify(site));
  const menu = JSON.parse(fs.readFileSync(menuPath));
  const ravioli = menu.items.find(item => item.id === 'ravioli');
  delete ravioli.name.it;
  delete ravioli.description.it;
  ravioli.ingredients.forEach(ingredient => delete ingredient.it);
  fs.writeFileSync(menuPath, JSON.stringify(menu));

  const csv = file('english.csv');
  const exported = run(['export-csv', csv]);
  assert.equal(exported.status, 0, exported.stderr);
  assert.match(fs.readFileSync(csv, 'utf8').split('\r\n')[0], /"name_en".*"description_en".*"ingredients_en"/);
  assert.doesNotMatch(fs.readFileSync(csv, 'utf8').split('\r\n')[0], /_it"/);
  const command = ['import-csv', csv, '--apply'];
  const roundTrip = run(command);
  assert.equal(roundTrip.status, 0, roundTrip.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(menuPath)), menu);

  const burrata = menu.items.find(item => item.id === 'burrata');
  const englishIngredients = burrata.ingredients.map(ingredient => ingredient.en);
  englishIngredients[0] = 'Fresh burrata';
  fs.writeFileSync(csv, [
    'id;name_en;ingredients_en;allergens;allergensStatus;allergensReviewed',
    ['burrata','Fresh burrata plate',englishIngredients.join('|'),burrata.allergens.join('|'),'verified','yes'].join(';')
  ].join('\n'));
  const applied = run(command);
  assert.equal(applied.status, 0, applied.stderr);
  burrata.name.en = 'Fresh burrata plate';
  burrata.ingredients[0].en = 'Fresh burrata';
  assert.deepEqual(JSON.parse(fs.readFileSync(menuPath)), menu);
});

test('JSON restore validates the backup and saves exact originals when the active pair is corrupt', t => {
  const { file, run } = project(t);
  const sitePath = file('config/site.json');
  const menuPath = file('config/menu.json');
  const site = JSON.parse(fs.readFileSync(sitePath));
  const menu = JSON.parse(fs.readFileSync(menuPath));
  site.restaurant.name = 'Locale ripristinato';
  menu.items[0].price += 1;
  const snapshot = file('restore.json');
  const command = ['restore-json', snapshot];
  const malformedSite = Buffer.from('{"restaurant":\r\n{\t','utf8');
  const malformedMenu = Buffer.from([0x7b,0x22,0xff,0x0d,0x0a]);
  fs.writeFileSync(sitePath, malformedSite);
  fs.writeFileSync(menuPath, malformedMenu);

  fs.writeFileSync(snapshot, JSON.stringify({schemaVersion:2,site,menu:{}}));
  const invalid = run([...command, '--apply']);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /menu.schemaVersion/);

  fs.writeFileSync(snapshot, JSON.stringify({schemaVersion:2,site,menu}));
  const preview = run(command);
  assert.equal(preview.status, 0, preview.stderr);
  assert.deepEqual(fs.readFileSync(sitePath), malformedSite);
  assert.deepEqual(fs.readFileSync(menuPath), malformedMenu);
  assert.equal(fs.existsSync(file('config/backups')), false);

  const applied = run([...command, '--apply']);
  assert.equal(applied.status, 0, applied.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(sitePath)), site);
  assert.deepEqual(JSON.parse(fs.readFileSync(menuPath)), menu);
  const [backup] = fs.readdirSync(file('config/backups'), {withFileTypes:true});
  assert.ok(backup.isDirectory());
  assert.deepEqual(fs.readFileSync(file(path.join('config/backups',backup.name,'site.json'))), malformedSite);
  assert.deepEqual(fs.readFileSync(file(path.join('config/backups',backup.name,'menu.json'))), malformedMenu);
});
