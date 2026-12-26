'use strict';
// Build outside the served tree. Only the reviewed offer and public example rows travel.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {create} = require('./engine.js');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const digest = text => createHash('sha256').update(text).digest('hex');

function reviewed(catalog, lp, profile) {
  const entries = catalog.filter(p => p.id === profile.id);
  const [p] = entries;
  if (entries.length !== 1 || p.status !== 'for_sale' || p.currency !== 'JPY' ||
      !Number.isSafeInteger(p.price) || p.price <= 0 || digest(JSON.stringify(p)) !== profile.catalogSha256 ||
      digest(lp) !== profile.salesSha256) {
    throw Error('商品台帳または販売条件が変わりました。正本と原稿を再照合してください');
  }
  const offer = {...profile, price:p.price, name:p.name};
  for (const [key, channel] of Object.entries(offer.channels)) {
    create(offer, key, channel.samples);
  }
  return offer;
}

function build() {
  const profile = require('./axis.json');
  const offer = reviewed(JSON.parse(read('../../data/products.json')),
    read('../../products/' + profile.id + '/sales.html'), profile);
  const js = ['engine.js','studio.js'].map(read).join('\n');
  return read('studio.tpl').replace('/* LISTING */', () =>
    'const OFFER = ' + JSON.stringify(offer).replace(/</g, '\\u003c') + ';\n' + js);
}
module.exports = {build, reviewed};
if (require.main === module) process.stdout.write(build());
