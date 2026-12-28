import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRoom, postMessage, hideMessage } from '../lib/discovery-rooms.js';

// Existing CI-owned, network-isolated PostgreSQL; no hosted database or secrets.
const container = process.env.PORTAL_ADMISSION_TEST_CONTAINER;
assert.match(container || '', /^abex-portal-admission-[a-z0-9-]+$/);
function command(args, input = '') {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    child.stdout.on('data', chunk => out += chunk);
    child.stderr.on('data', chunk => err += chunk);
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(out.trim()) : reject(Error(err.slice(-1500))));
    child.stdin.end(input);
  });
}
assert.equal(await command(['inspect','--format','{{index .Config.Labels "portal.admission-test"}}',container]),'1');
assert.equal(await command(['inspect','--format','{{.HostConfig.NetworkMode}}',container]),'none');
const database = 'portal_discovery_rooms_test';
await command(['exec',container,'createdb','-U','postgres',database]);
const psql = text => command(['exec','-i',container,'psql','-X','-qAt','-F','\t','-v','ON_ERROR_STOP=1','-U','postgres','-d',database],text);
const literal = value => {
  if (value === null) return 'NULL';
  assert.equal(typeof value, 'string');
  return "'" + value.replaceAll("'", "''") + "'";
};
async function sql(parts, ...values) {
  const query = parts.reduce((s, part, i) => s + part + (i < values.length ? literal(values[i]) : ''), '').trim();
  if (/^with target as/i.test(query)) {
    const result = await psql(query + ';');
    const [eligible, message] = result.split('\t');
    return [{eligible:eligible==='t',message:message ? JSON.parse(message) : null}];
  }
  if (/\breturning\b/i.test(query)) {
    return JSON.parse(await psql("WITH receipt AS (" + query + ") SELECT coalesce(json_agg(receipt), '[]'::json) FROM receipt;"));
  }
  await psql(query + ';');
  return [];
}
const { room:a } = await createRoom(sql,{topic:'Room A',consent:true});
const { room:b } = await createRoom(sql,{topic:'Room B',consent:true});
const root = await postMessage(sql,{roomId:a.id,text:"Evidence with an apostrophe: it's test data.",consent:true});
assert.equal(root.message.room_id,a.id);
const reply = await postMessage(sql,{roomId:a.id,parentId:root.message.id,text:'Same-room reply',consent:true});
assert.equal(reply.message.parent_id,root.message.id);
assert.equal((await postMessage(sql,{roomId:a.id,parentId:root.message.id,text:'Same-room reply',consent:true})).duplicate,true);
for (const [roomId,parentId] of [[b.id,root.message.id],[a.id,'missing'],['missing',null]]) {
  assert.deepEqual(await postMessage(sql,{roomId,parentId,text:'Same-room reply',consent:true}),{ok:false,reason:'room_or_parent_unavailable'});
}
await hideMessage(sql,{id:root.message.id});
assert.equal((await postMessage(sql,{roomId:a.id,parentId:root.message.id,text:'Hidden parent',consent:true})).ok,false);
await psql("UPDATE discovery_rooms SET status='CLOSED' WHERE id="+literal(b.id)+";");
assert.equal((await postMessage(sql,{roomId:b.id,text:'Closed room',consent:true})).ok,false);
assert.equal(await psql('SELECT count(*) FROM discovery_room_messages;'),'2');
assert.equal(await psql('SELECT count(*) FROM discovery_room_messages WHERE status=\'HIDDEN\';'),'1');
console.log('PASS actual PostgreSQL: same-room parent, cross-room/missing/hidden parent denial, closed room denial, deduplication and historical retention');
