'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '..', 'docs');
const site = new URL('https://example.test/edwin-focus/');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const head = html.slice(0,html.indexOf('</head>'));

function checkPng(src,size) {
  const resolved = new URL(src,site);
  assert.equal(resolved.origin,site.origin);
  assert.equal(path.posix.dirname(resolved.pathname),'/edwin-focus');
  const bytes = fs.readFileSync(path.join(dir,path.posix.basename(resolved.pathname)));
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.toString('ascii',12,16),'IHDR');
  assert.equal(bytes.readUInt32BE(16),size);
  assert.equal(bytes.readUInt32BE(20),size);
  assert.equal(bytes[25],2,'Opaque truecolor icon');
}

test('the hosted head links to a full-size iPhone Home Screen icon',()=>{
  const link = head.match(/<link\b[^>]*\brel="apple-touch-icon"[^>]*>/)?.[0];
  assert.ok(link);
  assert.match(link,/sizes="180x180"/);
  checkPng(link.match(/href="([^"]+)"/)[1],180);
  assert.match(head,/img-src 'self'/);
});

test('both standard PNG install icons resolve within the project on Pages',()=>{
  const manifest = JSON.parse(fs.readFileSync(path.join(dir,'manifest.webmanifest'),'utf8'));
  for(const size of [192,512]){
    const icon = manifest.icons.find(i=>i.type==='image/png'&&i.sizes===size+'x'+size);
    assert.ok(icon);
    checkPng(icon.src,size);
  }
});
