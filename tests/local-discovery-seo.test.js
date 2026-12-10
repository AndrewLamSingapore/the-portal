import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'https://the-portal-ten.vercel.app';
test('public local discovery pages declare reciprocal translated discovery metadata', () => {
  for (const route of ['local-discovery','local-discovery-zh']) {
    const html = fs.readFileSync(path.join(root, route+'.html'),'utf8');
    assert.ok(html.includes('rel="canonical" href="'+origin+'/'+route+'"'));
    assert.ok(html.includes('hreflang="en" href="'+origin+'/local-discovery"'));
    assert.ok(html.includes('hreflang="zh-CN" href="'+origin+'/local-discovery-zh"'));
    assert.ok(html.includes('property="og:image"'));
    assert.ok(html.includes('name="twitter:card"'));
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.equal(schema.url,origin+'/'+route);
    assert.equal(schema['@type'],'WebPage');
    assert.ok(fs.readFileSync(path.join(root,'sitemap.xml'),'utf8').includes('<loc>'+origin+'/'+route+'</loc>'));
  }
});
