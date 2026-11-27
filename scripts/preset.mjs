import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const presets={
 osteria:{light:{paper:'#f8f8f3',surface:'#ffffff',ink:'#193d32',muted:'#59685e',accent:'#bb3e1f',line:'#d9e0d4',soft:'#ebf0e7'},dark:{paper:'#101a17',surface:'#18241f',ink:'#e5eee6',muted:'#acb9af',accent:'#ff9673',line:'#35473b',soft:'#24392c'},typography:'serif'},
 contemporaneo:{light:{paper:'#f7f5f2',surface:'#ffffff',ink:'#252333',muted:'#62606e',accent:'#824033',line:'#dcd9e2',soft:'#eeeaf4'},dark:{paper:'#17151e',surface:'#221f2b',ink:'#f0ecf7',muted:'#bdb5ca',accent:'#f4ad94',line:'#494052',soft:'#352e40'},typography:'sans'},
 pizzeria:{light:{paper:'#fff8ee',surface:'#ffffff',ink:'#4b241d',muted:'#745b50',accent:'#a93221',line:'#e8d8ca',soft:'#f5e6d5'},dark:{paper:'#201614',surface:'#2b1d19',ink:'#fff1e4',muted:'#d7bbae',accent:'#ffaa80',line:'#5e4338',soft:'#402b23'},typography:'serif'}
};
const name=process.argv[2];if(!presets[name]){console.error('Scegli: '+Object.keys(presets).join(', '));process.exit(1);}const file=fileURLToPath(new URL('../config/site.json',import.meta.url)),site=JSON.parse(fs.readFileSync(file));site.branding={preset:name,...presets[name]};fs.writeFileSync(file,JSON.stringify(site,null,2)+'\n');console.log('Preset applicato: '+name+'. Rigenera il sito con npm run build.');
