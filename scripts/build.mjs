import {mkdir,copyFile,readdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const sites=['unifyjobs.ghanti.org/unifyjobs.ghanti.org','unify.ghanti.org/unify.ghanti.org'];
const shared=await readdir(path.join(root,'shared'));
for(const site of sites){
  const assets=path.join(root,site,'assets');await mkdir(assets,{recursive:true});
  await copyFile(path.join(root,'Unify logo.jpeg'),path.join(assets,'unify-logo.jpeg'));
  for(const name of shared){if(/\.(css|js)$/.test(name))await copyFile(path.join(root,'shared',name),path.join(assets,name));}
}
console.log('Built shared assets for Jobs and AI. No private files were packaged.');
