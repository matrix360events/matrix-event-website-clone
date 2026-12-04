import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = p => fs.readFileSync(new URL('../web/'+p,import.meta.url),'utf8');
const archive = JSON.parse(read('events.json'));
const work = read('work.html');
const pages = ['index.html','what-we-create.html','work.html','talent.html','craft.html','astrum.html'];
test('public archive IDs unique and rendered in Work register', () => {
 assert.equal(new Set(archive.map(e=>e.id)).size,archive.length);
 assert.equal((work.match(/data-archive-id="/g)||[]).length,archive.length);
 for(const e of archive) { assert.ok(work.includes('data-archive-id="'+e.id+'"'),e.id); assert.ok(e.name && e.category && e.kind); }
});
test('archive media and occasion buttons resolve', () => {
 for(const e of archive) if(e.image) assert.ok(fs.existsSync(new URL('../web/assets/'+e.image+'.webp',import.meta.url)),e.image);
 for(const p of pages){const html=read(p);const choices=new Set([...html.matchAll(/name="event" value="([^"]+)"/g)].map(m=>m[1]));
 for(const m of html.matchAll(/data-occasion="([^"]+)"/g)) assert.ok(choices.has(m[1]),p+': '+m[1]);}
});
test('production SEO metadata points to current domain', () => {
 for(const p of [...pages,'robots.txt','sitemap.xml']) {const html=read(p);assert.ok(!html.includes('matrix-events-experience.matrix360consulting.chatgpt.site'),p);assert.ok(html.includes('https://matrix360events.com'),p);}
});
test('homepage and work retain working entry points',()=>{const home=read('index.html');for(const id of ['studio','brief','planner','testimonials','our-promise'])assert.ok(home.includes('id="'+id+'"'),id);for(const id of ['archive-search','archive-count','register','brief'])assert.ok(work.includes('id="'+id+'"'),id);assert.ok(read('what-we-create.html').includes('id="activations"'));});
