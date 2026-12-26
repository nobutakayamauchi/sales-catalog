'use strict';

const $ = id => document.getElementById(id);
function el(tag, text, parent, attrs = {}) {
  const item = document.createElement(tag);
  if (text !== '') item.textContent = text;
  Object.assign(item,attrs);
  parent.append(item);
  return item;
}
let timer;
function say(text) {
  $('message').textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => { $('message').textContent = ''; }, 3800);
}
function download(filename, data) {
  const json = typeof data !== 'string';
  const url = URL.createObjectURL(new Blob([json ? JSON.stringify(data,null,2) : data],
    {type:json ? 'application/json' : 'text/plain;charset=utf-8'}));
  const link = el('a','',document.body,{href:url, download:filename});
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    $('manual').hidden = true;
    say('コピーしました');
  } catch {
    Object.assign($('manual'), {value:text, hidden:false});
    $('manual').focus();
    $('manual').select();
    say('選択した原稿を長押ししてコピーしてください');
  }
}

// Bump art.revision in engine.js whenever this rendering recipe changes.
function draw(art) {
  const [w,h] = art.size;
  const canvas = Object.assign(document.createElement('canvas'),{width:w,height:h});
  const ctx = canvas.getContext('2d');
  const [bg, accent] = art.ink;
  const rect = (x,y,width,height,color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,width,height);
  };
  function type(text,x,y,size,color,maxWidth,weight=900) {
    ctx.font = weight+' '+size+'px "Hiragino Sans","Noto Sans CJK JP",sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(text,x,y,maxWidth);
  }
  const tall = h > 800;
  const gap = tall ? 198 : 151;
  const base = tall ? 405 : 276;
  rect(0,0,w,h,bg);
  ctx.save();
  ctx.globalAlpha = .16;
  ctx.fillStyle = accent;
  ctx.translate(w, h*.48);
  if (art.layout === 0) {
    ctx.rotate(-.45);
    for(let i=-2; i<=2; i++) rect(i*102,-h,47,h*2,accent);
  } else if (art.layout === 1) {
    for (const r of [145,245,345]) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 35;
      ctx.beginPath();
      ctx.arc(0,0,r,0,2*Math.PI);
      ctx.stroke();
    }
  } else {
    ctx.rotate(.24);
    for(let i=0;i<3;i++) rect(-340+i*68,-220+i*68,370,410,accent);
  }
  ctx.restore();
  type(art.label,92,tall?133:94,54,accent,660,700);
  type(art.name,950,tall?133:94,51,'white',180,700);
  art.lines.forEach((line,i) => type(line,80,base+i*gap,gap*.91,i?accent:'white',1055));
  rect(92,h-(tall?245:164),1018,4,accent);
  type(art.footer,88,h-(tall?93:55),tall?95:77,'white',1040);
  return canvas.toDataURL('image/png');
}

const today = () => new Date(Date.now()+9*3600000).toISOString().slice(0,10);
const newTrial = () => OFFER.id + '-' + Date.now().toString(36);
const inputs = {impressions:'一覧表示',views:'詳細閲覧',inquiries:'受信した相談',orders:'入金済み注文'};
const states = {};
let channel, state, profile, pack, busy = false;
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const title = () => OFFER.id + '-' + channel;
function defaults() {
  return {trial:newTrial(),start:Listing.day(today(),1),days:7,challenger:'B'};
}
function init(key) {
  if (busy) return;
  channel = key;
  profile = OFFER.channels[key];
  state = states[key] ??= {rows:profile.samples,selected:0,options:defaults(),plan:null,counts:null};
  for (const b of $('channels').children) b.setAttribute('aria-pressed',b.value===key);
  $('editor').open = false;
  render();
}
function render() {
  pack = Listing.create(OFFER,channel,state.rows);
  $('manual').hidden = true;
  const s = pack.stats;
  const tags = t => Object.entries(t).sort((a,b) => b[1]-a[1]).map(([k,n]) => k+' '+n).join('、') || '未確認';
  const n = Object.values(s.colors).reduce((a,b)=>a+b,0);
  $('coverage').textContent = '画像の色を確認 ' + n + ' / ' + s.total + ' 件';
  $('stats').replaceChildren();
  const money = s.prices.map(p => p.toLocaleString('ja-JP'));
  const range = money.length ? money[0]+(money.length>1?'〜'+money.at(-1):'')+'円' : '未確認';
  for(const [k,v] of [['掲載額（'+money.length+'件）',range],['主な訴求',tags(s.themes)],['背景の色',tags(s.colors)]]) {
    const box = el('div','',$('stats'));
    el('small',k,box);
    el('b',v,box);
  }
  const original = same(state.rows, profile.samples);
  $('source').textContent = '画像の数字　'+tags(s.numbers)+'　／　'+
    (original? OFFER.checked+' 調査例・'+profile.kind : '手入力を含む観察。元の掲載内容を再確認してください。');
  $('pixels').textContent = profile.size.join(' × ')+' px';
  const focus = pack.designs[1].tag;
  const known = Object.values(s.themes).reduce((a,b)=>a+b,0);
  $('tip').textContent = (known ? '主な訴求が「'+focus+'」の例は、分類できた'+known+'件中'+
    (s.themes[focus]??0)+'件。Bでこの切り口を試します。' : '訴求は未確認です。') +
    (n ? ' 配色は確認できた画像だけを参考にしています。' : ' 画像が未確認のため配色は仮案です。');
  $('designs').replaceChildren();
  for (const [i,d] of pack.designs.entries()) {
    const button = el('button','',$('designs'),{className:'card',onclick:()=>select(i)});
    el('img','',button,{src:draw(d.art),alt:d.art.lines.join('')+'、'+d.art.footer});
    el('span',d.variant+'　'+d.tag,button);
  }
  select(state.selected);
  edit(state.rows);
  setup();
}
function select(i) {
  state.selected = i;
  const d = pack.designs[i];
  for (const [j,b] of [...$('designs').children].entries()) b.setAttribute('aria-pressed', i===j);
  const name = title()+'-'+d.variant;
  $('why').textContent = d.variant+' 案　'+d.tag+'・'+d.art.color+'系';
  $('manual').hidden = true;
  $('zoom').src = $('designs').children[i].firstChild.src;
  $('zoom').alt = d.art.lines.join('') + '、' + d.art.footer;
  Object.assign($('png'),{href:$('designs').children[i].firstChild.src,download:name+'.png',textContent:d.variant+' のPNGを保存'});
  $('copyFields').replaceChildren();
  const text = [];
  for (const [key,value] of Object.entries(d.fields)) {
    const field = el('article','',$('copyFields'));
    const bar = el('div','',field,{className:'bar'});
    el('span',key+'　'+[...value].length+'字',bar,{className:'caption'});
    el('button','コピー',bar,{onclick:()=>copy(value)});
    el('p',value,field);
    text.push('【'+key+'】\n'+value);
  }
  $('copyAll').onclick = () => copy(text.join('\n\n'));
  $('saveCopy').onclick = () => download(name+'.txt',text.join('\n\n'));
}

// The editor is scoped to one channel. A pending edit cannot silently cross channels.
let draft = null;
function dirty() {
  $('dirty').textContent = '未反映です。変更を反映するか取り消してください。';
  $('undo').hidden = false;
  for (const b of $('channels').children) b.disabled = true;
  $('freeze').disabled = $('backup').disabled = $('restore').disabled = true;
}
function edit(rows) {
  const locked = !!state.plan;
  $('rows').replaceChildren();
  $('dirty').textContent = '';
  $('undo').hidden = true;
  for (const b of $('channels').children) b.disabled = false;
  $('freeze').disabled = $('backup').disabled = $('restore').disabled = false;
  $('add').hidden = $('apply').hidden = locked;
  draft = rows.map(row => [...row]);
  for (const row of draft) {
    const box = el('div','',$('rows'),{className:'edit'});
    const bar = el('div','',box,{className:'bar'});
    const source = el('a','出典を開く ↗',bar,{target:'_blank',rel:'noopener noreferrer'});
    const url = () => {
      source.hidden = !/^[1-9]\d{0,14}$/.test(row[0]);
      if (!source.hidden) source.href = profile.base+row[0];
    };
    url();
    if(!locked) el('button','行を除く',bar,{onclick:()=>{edit(draft.filter(x=>x!==row));dirty();}});
    const grid = el('div','',box,{className:'grid'});
    ['出品URLか番号','掲載額（円）','背景の色','主な訴求','画像の数字','対象範囲'].forEach((label,j)=>{
      const options = [null,null,Listing.colors,Listing.themes,Listing.numbers,null][j];
      const control = el(options?'select':'input','',el('label',label,grid),{disabled:locked});
      if (options) for(const option of options) el('option',option,control);
      if (j===1) control.inputMode = 'numeric';
      control.value = row[j] ?? '';
      control.oninput = () => {
        row[j] = j===0 ? Listing.listingId(control.value, profile) : j===1 ? (control.value==='' ? null : /^\d+$/.test(control.value) ? Number(control.value) : NaN) : control.value;
        url();
        dirty();
      };
    });
  }
}
$('undo').onclick = () => edit(state.rows);
$('add').onclick = () => {
  if (draft.length>=60) return say('60件まで登録できます');
  edit([...draft,['',null,'不明','不明','不明','']]);
  dirty();
  $('rows').lastChild.querySelector('input').focus();
};
$('apply').onclick = () => {
  try {
    Listing.validate(draft);
    state.rows = draft;
    render();
    $('editor').open = false;
    say('3案を再生成しました');
  } catch(e) {say(e.message);}
};

function setup() {
  const locked = !!state.plan;
  for (const [key,value] of Object.entries(state.options)) {
    Object.assign($(key),{value,disabled:locked});
    $(key).oninput = () => {
      state.options[key] = key==='days' ? Number($(key).value) : $(key).value;
      calendar();
    };
  }
  calendar();
  $('freeze').hidden = locked;
  $('study').hidden = !locked;
  if (locked) showCounts();
}
function calendar() {
  const {start,days,challenger} = state.options;
  try {
    $('period').textContent = 'A　'+start+' 〜 '+Listing.day(start,days-1)+'　／　'+challenger+'　'+
      Listing.day(start,days)+' 〜 '+Listing.day(start,2*days-1);
  } catch { $('period').textContent = '開始日を設定してください'; }
}
async function guard(action) {
  if (busy) return;
  busy = true;
  document.querySelector('main').inert = true;
  try { await action(); }
  catch (e) { say(e.message); }
  finally { document.querySelector('main').inert = busy = false; }
}
$('freeze').onclick = () => guard(async()=>{
  if (!globalThis.crypto?.subtle) throw Error('計画の固定には Web Crypto 対応ブラウザが必要です');
  if (state.options.start <= today()) throw Error('事前計画には日本時間で明日以降を選択してください');
  state.plan = await Listing.freeze(OFFER,channel,state.rows,state.options);
  state.counts = Listing.observations(state.plan);
  edit(state.rows);
  setup();
  say('計画と作業データを保存してください');
});
$('release').onclick = () => {
  if (!confirm('保存前の集計は失われます。比較を終了しますか？')) return;
  state.plan = state.counts = null;
  state.options = defaults();
  render();
};
$('savePlan').onclick = () => download(title()+'-'+state.plan.trial+'-plan.json',state.plan);
function validCounts(plan, counts) {
  const expected = Listing.observations(plan);
  for(const [i,row] of counts.arms.entries()) {
    for (const key of Object.keys(inputs)) {
      const n = row[key];
      if (n!==null && !(Number.isSafeInteger(n) && n>=0)) return false;
      expected.arms[i][key] = n;
    }
    if (typeof row.verified!=='boolean') return false;
    expected.arms[i].verified = row.verified;
    for (const [n,d] of ratios) {
      if(row[n]!==null && row[d]!==null && row[n]>row[d]) return false;
    }
  }
  return same(expected, counts);
}
const ratios = [['views','impressions','閲覧／表示'],['inquiries','views','相談／閲覧'],
  ['orders','views','注文／閲覧'],['inquiries','impressions','相談／表示'],['orders','impressions','注文／表示']];
function showCounts() {
  $('counts').replaceChildren();
  for (const arm of state.counts.arms) {
    const field = el('fieldset','',$('counts'));
    el('legend',arm.variant+' 案　'+arm.start+' から',field);
    const grid = el('div','',field,{className:'grid'});
    for (const [key,label] of Object.entries(inputs)) {
      const input = el('input','',el('label',label,grid),{inputMode:'numeric',value:arm[key]??'',placeholder:'未確認'});
      input.oninput = () => {
        arm[key] = input.value==='' ? null : /^\d+$/.test(input.value) ? Number(input.value) : NaN;
        arm.verified = box.checked = false;
        preview();
      };
    }
    const label = el('label','',field,{className:'choice'});
    const box = el('input','',label,{type:'checkbox',checked:arm.verified});
    el('span','期間・掲載版・販売状況・重複を照合済み',label);
    box.onchange = () => { arm.verified = box.checked; preview(); };
  }
  preview();
}
function preview() {
  const target = $('feedback');
  target.replaceChildren();
  const invalid = !validCounts(state.plan,state.counts);
  $('saveCounts').disabled = $('backup').disabled = invalid;
  const [a,b] = state.counts.arms;
  const reasons = [];
  if(invalid) reasons.push('件数の形式または大小関係を確認してください');
  if(today()<b.end) reasons.push('期間未了');
  if([a,b].some(r=>!r.verified)) reasons.push('未照合');
  if([a,b].some(r=>Object.keys(inputs).some(k=>r[k]===null))) reasons.push('欠測あり');
  if([a,b].some(r=>(r.impressions??100)<100 || (r.views??20)<20)) reasons.push('表示・閲覧が少数');
  el('p', reasons.length ? '比較保留　'+reasons.join('・') : '参考値　'+b.variant+' − A の差（ポイント）',target,{className:'panel'});
  if(reasons.length) return;
  const table = el('table','',target);
  const head = el('tr','',table);
  for(const name of ['指標','A',b.variant,'差']) el('th',name,head);
  for(const [n,d,name] of ratios) {
    const [x,y] = [a,b].map(row=>row[n]/row[d]*100);
    const tr = el('tr','',table);
    el('th',name,tr);
    for(const value of [x.toFixed(2)+'%',y.toFixed(2)+'%',(y-x).toFixed(2)]) el('td',value,tr);
  }
}
$('saveCounts').onclick = () => download(title()+'-'+state.plan.trial+'-counts.json', state.counts);
$('backup').onclick = () => guard(async()=>{
  if (!globalThis.crypto?.subtle) throw Error('作業データの保存には Web Crypto 対応ブラウザが必要です');
  const {rows,options} = state;
  await Listing.freeze(OFFER,channel,rows,options);
  const data = {schema:'listing-work/v1',product:OFFER.id,channel,base:profile.base,
    source:OFFER.salesSha256,...state,designs:pack.designs};
  download(title()+'-'+options.trial+'-work.json', await Listing.backup(data));
});
$('restore').onchange = () => guard(async()=>{
  const file = $('restore').files[0];
  $('restore').value = '';
  if(!file) return;
  let restored, key;
  try {
    if(file.size>250000) throw Error();
    const data = await Listing.unpack(JSON.parse(await file.text()));
    key = data.channel;
    const {rows, selected, plan, counts, options} = data;
    if(data.schema!=='listing-work/v1' || data.product!==OFFER.id || data.source!==OFFER.salesSha256 ||
        !Object.hasOwn(OFFER.channels,key) || data.base!==OFFER.channels[key].base || ![0,1,2].includes(selected) ||
        !same(data.designs, Listing.create(OFFER,key,rows).designs) ||
        !same(Object.keys(options).sort(),['challenger','days','start','trial'])) throw Error();
    const regenerated = await Listing.freeze(OFFER,key,rows,options);
    if(plan===null ? counts!==null : (!same(plan,regenerated) || !validCounts(plan,counts))) throw Error();
    restored = {rows,selected,options,plan,counts};
  } catch { throw Error('この版で保存した作業データを選択してください。現在の内容は維持しました'); }
  if (!confirm(OFFER.channels[key].name+' の作業を保存データで置き換えますか？')) return;
  states[key] = restored;
  busy = false;
  init(key);
  say('作業を復元しました');
});
$('product').textContent = OFFER.name+'　'+OFFER.price.toLocaleString('ja-JP')+'円';
$('stamp').textContent = OFFER.checked+' 時点の固定版。最新の販売条件は公開前に正本で再確認してください。';
for (const [key,p] of Object.entries(OFFER.channels)) {
  el('button',p.name,$('channels'),{value:key,onclick:()=>init(key)});
}
init(Object.keys(OFFER.channels)[0]);
