import http from 'node:http';
import {readFile} from 'node:fs/promises';
const types={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',jpg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',ttf:'font/ttf',txt:'text/plain'};
const files=new Set(['index.html','app.js','crumbs.js','scene.js','paper.js','fortunes.js','style.css',...['background.jpg','whole.webp','left.webp','right.webp','crumbs.webp','key-border.svg','BonaNova-Bold.ttf','BonaNova-OFL.txt'].map(n=>'assets/'+n)]);
http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!files.has(name)){res.writeHead(404);return res.end();}
  try{const data=await readFile(new URL(name,import.meta.url));res.writeHead(200,{'Content-Type':types[name.split('.').at(-1)],'Cache-Control':'no-store'});res.end(data);}
  catch{res.writeHead(500);res.end();}
}).listen(Number(process.env.PORT||4178),'127.0.0.1',()=>console.log('Serving fortune cookie'));
