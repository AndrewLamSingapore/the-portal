import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../discover-together.js', import.meta.url), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
function harness() {
  const requests = [], timers = new Map(), nodes = new Map();
  let timerId = 0;
  class Node {
    constructor() { this.events = new Map(); this.hidden = false; this.value = ''; this.checked = false; this.html = ''; }
    set innerHTML(value) {
      this.html = value;
      if (this === nodes.get('roomView')) {
        for (const id of ['tgMessagesList','tgFacilitator','replyForm','replyText','replyConsent','replyStatus','aiFacilitate','facilitateStatus']) nodes.set(id, new Node());
        nodes.get('tgMessagesList').html = value;
      }
      if (this === nodes.get('tgRooms')) this.buttons = ['A','B'].map(id => {
        const node = new Node(); node.getAttribute = () => id; return node;
      });
    }
    get innerHTML() { return this.html; }
    addEventListener(type, fn) { this.events.set(type, fn); }
    querySelectorAll(selector) { return selector === '[data-room]' ? this.buttons || [] : []; }
    contains(button) { return button.list === this; }
    focus() {}
    scrollIntoView() {}
    fire(type, event={}) { return this.events.get(type)?.(event); }
  }
  const get = id => { if (!nodes.has(id)) nodes.set(id, new Node()); return nodes.get(id); };
  const fetch = (url, options) => new Promise(resolve => requests.push({
    url, body: options?.body && JSON.parse(options.body),
    resolve: (payload, ok=true) => resolve({ok, json: async () => payload})
  }));
  vm.runInNewContext(source, {
    document: {getElementById:get}, window:{location:{search:''}}, URLSearchParams, fetch,
    setInterval:fn => {timers.set(++timerId,fn); return timerId;}, clearInterval:id => timers.delete(id)
  });
  const answer = async (url, payload) => {
    const index = requests.findIndex(r => r.url === url);
    assert.notEqual(index,-1,'expected request ' + url);
    const [request] = requests.splice(index,1); request.resolve(payload); await flush(); return request;
  };
  const room = (id, message='message '+id) => ({room:{id,topic:'Room '+id},messages:[{id:'parent-'+id,text:message,author_kind:'human'}]});
  const click = id => get('tgRooms').buttons.find(b => b.getAttribute()===id).fire('click');
  const poll = () => [...timers.values()][0]();
  const reply = id => { const button = {list:get('tgMessagesList'),getAttribute:()=>id}; get('roomView').fire('click',{target:{closest:()=>button}}); };
  const submit = () => { get('replyText').value='A contribution'; get('replyConsent').checked=true; return get('replyForm').fire('submit',{preventDefault(){}}); };
  return { requests, timers, get, answer, room, click, poll, reply, submit };
}
async function start() {
  const h=harness(); await h.answer('/api/rooms',{rooms:[{id:'A',topic:'Room A'},{id:'B',topic:'Room B'}]}); return h;
}
test('out-of-order room opens cannot overwrite the most recently selected room', async () => {
  const h=await start(); h.click('A'); h.click('B'); await h.answer('/api/rooms?id=B',h.room('B')); await h.answer('/api/rooms?id=A',h.room('A'));
  assert.match(h.get('roomView').innerHTML,/Room B/); assert.equal(h.timers.size,1);
});
test('old polls cannot replace the new room; new polls are serialized and refreshed replies work', async () => {
  const h=await start(); h.click('A'); await h.answer('/api/rooms?id=A',h.room('A')); h.poll();
  h.click('B'); await h.answer('/api/rooms?id=B',h.room('B')); await h.answer('/api/rooms?id=A',h.room('A','stale content'));
  assert.doesNotMatch(h.get('tgMessagesList').innerHTML,/stale content/);
  h.poll(); h.poll(); assert.equal(h.requests.filter(r=>r.url==='/api/rooms?id=B').length,1);
  await h.answer('/api/rooms?id=B',h.room('B','refreshed content'));
  assert.match(h.get('tgMessagesList').innerHTML,/refreshed content/);
  h.reply('parent-B'); h.submit(); h.submit();
  assert.equal(h.requests.filter(r=>r.url==='/api/rooms/messages').length,1);
  assert.deepEqual(h.requests.find(r=>r.url==='/api/rooms/messages').body,{room_id:'B',text:'A contribution',consent:true,parent_id:'parent-B'});
});
test('switching rooms clears reply context and delayed submission cannot reopen the old room', async () => {
  const h=await start(); h.click('A'); await h.answer('/api/rooms?id=A',h.room('A')); h.reply('parent-A'); h.submit();
  h.click('B'); await h.answer('/api/rooms?id=B',h.room('B')); await h.answer('/api/rooms/messages',{ok:true});
  assert.match(h.get('roomView').innerHTML,/Room B/); assert.equal(h.requests.length,0);
  h.submit(); assert.equal(h.requests[0].body.parent_id,null); assert.equal(h.requests[0].body.room_id,'B');
});
test('mismatched room identity fails closed', async () => {
  const h=await start(); h.click('A'); await h.answer('/api/rooms?id=A',h.room('B')); assert.equal(h.get('roomView').hidden,true); assert.equal(h.timers.size,0); assert.match(h.get('tgStatus').textContent,/identity/);
});
