import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {onRequestGet, onRequestPost} from '../functions/api/fireworks.js';

function database() {
  const sqlite = new DatabaseSync(':memory:');
  // Exercise upgrading an existing counter, before the live feed existed.
  const schema = readFileSync(new URL('./fireworks.sql', import.meta.url), 'utf8');
  sqlite.exec(schema.replace(/CREATE TABLE IF NOT EXISTS firework_live \([\s\S]*?\);/, ''));
  const db = {
    prepare(sql) {
      let args = [];
      const query = {
        bind(...values) { args = values; return query; },
        async run() { return sqlite.prepare(sql).run(...args); },
        async all() { return {results:sqlite.prepare(sql).all(...args)}; }
      };
      return query;
    },
    async batch(queries) {
      sqlite.exec('BEGIN');
      try { const results = []; for (const q of queries) results.push(await q.all()); sqlite.exec('COMMIT'); return results; }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    }
  };
  return {sqlite, env:{FIREWORKS:db}};
}
function request(method = 'GET', body, query = '') {
  const r = new Request('https://hpm.pub/api/fireworks' + query, {
    method, ...(body ? {headers:{'content-type':'application/json', origin:'https://hpm.pub'}, body:JSON.stringify(body)} : {})
  });
  r.cf = {country:'CN', regionCode:'SH'};
  return r;
}
test('shared counter upgrades, deduplicates retries and publishes the chosen pattern', async () => {
  const {env,sqlite} = database();
  try {
    const event = {eventId:randomUUID(), house:'gelanfenduo', pattern:'aixin', shareRegion:true};
    const first = await (await onRequestGet({env,request:request()})).json();
    assert.equal(first.cursor,0);
    assert.deepEqual(first.events,[]);
    const post = () => onRequestPost({env,request:request('POST',event)}).then(r=>r.json());
    assert.equal((await post()).total,1);
    assert.equal((await post()).total,1);
    const data = await (await onRequestGet({env,request:request('GET',null,'?since=0')})).json();
    assert.equal(data.events.length,1);
    assert.equal(data.events[0].eventId,event.eventId);
    assert.equal(data.events[0].pattern,'aixin');
    assert.deepEqual(data.groups,[{house:'gelanfenduo',country:'CN',province:'SH',total:1}]);
    assert.deepEqual((await (await onRequestGet({env,request:request('GET',null,'?since='+data.cursor)})).json()).events,[]);
    assert.deepEqual((await (await onRequestGet({env,request:request()})).json()).events,[]);
  } finally { sqlite.close(); }
});
test('recent replay is bounded while totals include every event', async () => {
  const {env,sqlite} = database();
  try {
    for (let i=0;i<12;i++) await onRequestPost({env,request:request('POST',{eventId:randomUUID(),pattern:'not-a-pattern'})});
    const data = await (await onRequestGet({env,request:request('GET',null,'?since=0')})).json();
    assert.equal(data.total,12);
    assert.equal(data.events.length,8);
    assert.ok(data.events.every(e=>e.pattern===''));
    assert.equal(data.events.at(-1).seq,data.cursor);
    sqlite.exec('UPDATE firework_live SET created_at=unixepoch()-60');
    const stale = await (await onRequestGet({env,request:request('GET',null,'?since=0')})).json();
    assert.equal(stale.total,12);
    assert.deepEqual(stale.events,[]);
  } finally { sqlite.close(); }
});
