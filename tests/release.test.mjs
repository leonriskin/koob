import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('HTML and every browser runtime module use the same asset version',async()=>{
  const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
  const {version}=JSON.parse(await read('package.json'));
  const html=await read('index.html'),main=await read('src/main.js');
  assert.ok(html.includes('KOOB v'+version));
  for(const path of ['style.css','main.js'])assert.ok(html.includes('./src/'+path+'?v='+version+'"'));
  for(const path of ['game.js','effects.js'])assert.ok(main.includes("'./"+path+'?v='+version+"'"));
});
