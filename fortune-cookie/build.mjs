import {cp,mkdir} from 'node:fs/promises';
const files=['index.html','style.css','app.js','crumbs.js','scene.js','paper.js','fortunes.js','assets'];
await mkdir('dist',{recursive:true});
for(const name of files)await cp(name,'dist/'+name,{recursive:true});
