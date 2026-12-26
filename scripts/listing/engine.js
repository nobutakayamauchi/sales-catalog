'use strict';

// Never interpolate observed words or prices into buyer copy.
const Listing = (() => {
  const palettes = {
    緑: ['#064b40', '#e0fc83'], 紫: ['#392476', '#fbc7ff'], 橙: ['#8c2d17', '#ffd686'],
    青: ['#0c3b70', '#a9eeff'], 黒: ['#232130', '#e0e1ff']
  };
  const colors = [...Object.keys(palettes), '赤', '黄', '桃', '白', '灰', 'その他', '不明'];
  const themes = ['仕様書','発注資料','要件整理','手作業','見積もり','設計書','その他','不明'];
  const numbers = ['価格','経験年数','価格・経験年数','件数','納期','その他','なし','不明'];
  const slug = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
  function check(ok, message) {
    if (!ok) throw Error(message);
  }
  function day(date, offset = 0) {
    const d = new Date(date + 'T00:00:00Z');
    check(Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === date &&
      /^\d{4}-\d\d-\d\d$/.test(date) && date >= '2000-01-01' && date < '9999-01-01', '日付を確認してください');
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0,10);
  }
  function listingId(value, profile) {
    const input = value.trim();
    if (/^[1-9]\d{0,14}$/.test(input)) return input;
    // Accept only a link to the active marketplace. Discard query and fragment.
    const path = input.split(/[?#]/, 1)[0].replace(/\/$/, '');
    const id = path.slice(profile.base.length);
    return path.startsWith(profile.base) && /^[1-9]\d{0,14}$/.test(id) ? id : '';
  }
  function validate(rows) {
    check(Array.isArray(rows) && rows.length <= 60, '1販路につき60件までです');
    const seen = new Set();
    for (const row of rows) {
      check(Array.isArray(row) && row.length === 6, '観察行の形式を確認してください');
      const [id, yen, color, theme, number, scope] = row;
      check(typeof id === 'string' && /^[1-9]\d{0,14}$/.test(id) && !seen.has(id), '出品番号が空欄・重複・形式違いです');
      check(yen === null || (Number.isSafeInteger(yen) && yen > 0 && yen < 1e10), '掲載額は正の整数か空欄です');
      check(colors.includes(color) && themes.includes(theme) && numbers.includes(number), '分類を確認してください');
      check(typeof scope === 'string' && scope.length <= 80, '対象範囲は80文字までです');
      seen.add(id);
    }
  }
  function tally(rows, column) {
    const counts = {};
    for (const row of rows) {
      const value = row[column];
      if (value !== '不明') counts[value] = (counts[value] || 0) + 1;
    }
    return counts;
  }
  function analyse(rows) {
    validate(rows);
    const prices = rows.map(r => r[1]).filter(p => p !== null).sort((a,b) => a-b);
    return {total: rows.length, prices, colors: tally(rows,2), themes: tally(rows,3), numbers: tally(rows,4)};
  }
  function create(offer, channel, rows) {
    const profile = offer.channels[channel];
    check(Object.hasOwn(offer.channels, channel), '販路が見つかりません');
    const stats = analyse(rows);
    const byCount = (counts, key) => (a,b) => (counts[key(a)] || 0) - (counts[key(b)] || 0);
    const inks = Object.keys(palettes).sort(byCount(stats.colors, key => key));
    // A always preserves the reviewed baseline. Only the challengers use the sample.
    const options = offer.angles.map((angle,i) => ({...angle, title:profile.titles[i]}));
    const order = [options[0], ...options.slice(1).sort(byCount(stats.themes, a => a.tag))];
    const price = offer.price.toLocaleString('ja-JP') + '円';
    const designs = order.map((a,i) => {
      const body = [a.intro, offer.scope, offer.details].join('\n\n');
      const fields = {
        タイトル:a.title, 補足:a.sub, [profile.section]:body,
        [profile.request]:offer.before, 設計料金:price
      };
      const color = i ? inks.filter(c => c !== '黒')[i-1] : '黒';
      const art = {revision:1, size:profile.size, color, ink:palettes[color], label:offer.label,
        name:offer.name, lines:a.lines, footer:offer.footer, layout:i};
      return {variant:'ABC'[i], tag:a.tag, fields, art};
    });
    return {stats, designs};
  }
  async function sha(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    const buffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2,'0')).join('');
  }
  async function freeze(offer, channel, rows, {trial, start, days, challenger}) {
    check(typeof trial === 'string' && slug.test(trial), '試験名は半角英字で始まる64文字以内の英数字、_、-です');
    check(['B','C'].includes(challenger) && [7,14,21].includes(days), '期間または案が不正です');
    const {designs} = create(offer, channel, rows);
    const arms = [];
    for (const design of designs.filter(d => ['A',challenger].includes(d.variant))) {
      const creative = await sha([offer.id,channel,design.fields,design.art]);
      const offset = arms.length * days;
      arms.push({variant:design.variant,creative,start:day(start,offset),end:day(start,offset+days)});
    }
    return {schema:'listing-plan/v1', product:offer.id, channel, price_jpy:offer.price, trial, arms};
  }
  function observations(plan) {
    return {...plan, schema:'listing-counts/v1', arms:plan.arms.map(a =>
      ({...a,impressions:null,views:null,inquiries:null,orders:null,verified:false}))};
  }
  async function backup(data) {
    return {data, checksum:await sha(data)};
  }
  async function unpack(saved) {
    check(saved.checksum === await sha(saved.data), '保存データの照合に失敗しました');
    return saved.data;
  }
  return {colors, themes, numbers, create, freeze, observations, day, validate, listingId, backup, unpack};
})();
if (typeof module !== 'undefined') module.exports = Listing;
