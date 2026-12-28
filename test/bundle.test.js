'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');
const html = source('dist/EDWIN-Focus.html');
const app = source('src/app.js');

test('bundle contains executable local scripts and no unresolved build markers', () => {
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length,4);
  for (const [,body] of blocks) new vm.Script(body);
  assert.doesNotMatch(html,/<!-- bundle:/);
});

test('app bundles all resources and denies remote connections by policy', () => {
  assert.match(html,/default-src 'none'/);
  assert.match(html,/connect-src 'none'/);
  assert.match(html,/form-action 'none'/);
  assert.doesNotMatch(html,/<(?:script|link|img|iframe|audio|video|object)\b[^>]*(?:src|href|data)\s*=/i);
  assert.doesNotMatch(html,/\b(?:fetch|WebSocket|XMLHttpRequest|sendBeacon|importScripts|EventSource)\s*\(|@import\b/);
  assert.doesNotMatch(app,/innerHTML|outerHTML|document\.write\b|insertAdjacentHTML|\beval\s*\(/);
});

test('every fixed element reference resolves to a unique id', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for (const [,id] of app.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(id),id);
});

test('every declared UI label has English and Roman Urdu copy', () => {
  const context = {};
  vm.runInNewContext(source('src/words.js'),context);
  const keys = [...html.matchAll(/data-(?:label|t)="([^"]+)"/g), ...app.matchAll(/word\('([^']+)'\)/g)];
  for (const [,name] of keys) {
    const pair = context.EdwinWords[name];
    assert.equal(pair?.length,2,name);
    assert.ok(pair.every(part=>typeof part==='string' && part.trim()),name);
  }
});

test('the offline file travels with the full MIT notice', () => {
  const license = source('LICENSE').trim().replace(/\r\n/g, '\n');
  assert.match(license, /^MIT License/);
  assert.ok(html.replace(/\r\n/g, '\n').includes(license));
});

test('the Pages demo and downloadable app use the same verified build', () => {
  assert.equal(source('docs/index.html'),html);
});
