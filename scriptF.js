// ============================================
// POOJA DRY FRUIT PRICING TOOL
// ============================================

const PRODUCTS = [
  { name:'Cashew',         hindi:'Kaju',     cost:920  },
  { name:'Almond',         hindi:'Badam',    cost:870  },
  { name:'Raisins',        hindi:'Kishmish', cost:460  },
  { name:'Pistachio',      hindi:'Pista',    cost:1080 },
  { name:'Anjeer',         hindi:'Anjeer',   cost:930  },
  { name:'Walnuts',        hindi:'Akhrot',   cost:1420 },
  { name:'Dried Dates',    hindi:'Chhuara',  cost:220  },
  { name:'Dried Apricots', hindi:'Jardalu',  cost:400  },
  { name:'Makhana',        hindi:'Makhana',  cost:1100 }
];

const WEIGHTS = [
  { wg:100,  label:'100g' },
  { wg:200,  label:'200g' },
  { wg:250,  label:'250g' },
  { wg:500,  label:'500g' },
  { wg:1000, label:'1kg'  }
];

const DEFAULT_WEIGHT = 250;
const GST            = 0.18;
const STALE_DAYS     = 7;
let   MARKET         = null;
let   SEL            = {};

// ─── PERSISTENCE ─────────────────────────────────────────────────────────────
function loadSavedCosts() {
  try { return JSON.parse(localStorage.getItem('pooja_costs') || '{}'); }
  catch { return {}; }
}
function saveCostToStorage(name, cost) {
  const all = loadSavedCosts();
  all[name] = cost;
  try { localStorage.setItem('pooja_costs', JSON.stringify(all)); } catch {}
}
const SAVED_COSTS = loadSavedCosts();

// Global packaging cost per pack (same for all products/weights as a starting default)
let PACKAGING_COST = (() => {
  try { return parseFloat(localStorage.getItem('pooja_packaging') || '0') || 0; }
  catch { return 0; }
})();
function savePackaging(v) {
  try { localStorage.setItem('pooja_packaging', String(v)); } catch {}
}

// ─── FALLBACK DATA ────────────────────────────────────────────────────────────
const FALLBACK = {
  'Cashew':         {'100':{avg:169,min:99, max:280, count:8, sellers:[],trend:'→'},'200':{avg:279,min:159,max:449,count:10,sellers:[],trend:'→'},'250':{avg:339,min:199,max:560,count:12,sellers:[],trend:'→'},'500':{avg:599,min:349,max:950, count:10,sellers:[],trend:'→'},'1000':{avg:1099,min:649,max:1800,count:8,sellers:[],trend:'→'}},
  'Almond':         {'100':{avg:159,min:89, max:249, count:8, sellers:[],trend:'→'},'200':{avg:259,min:149,max:399,count:10,sellers:[],trend:'→'},'250':{avg:319,min:189,max:499,count:12,sellers:[],trend:'→'},'500':{avg:579,min:349,max:899, count:10,sellers:[],trend:'→'},'1000':{avg:1049,min:649,max:1699,count:8,sellers:[],trend:'→'}},
  'Raisins':        {'100':{avg:89, min:49, max:149, count:6, sellers:[],trend:'→'},'200':{avg:139,min:79, max:239,count:8, sellers:[],trend:'→'},'250':{avg:169,min:99, max:299,count:10,sellers:[],trend:'→'},'500':{avg:299,min:179,max:549, count:8, sellers:[],trend:'→'},'1000':{avg:549, min:299,max:999, count:6,sellers:[],trend:'→'}},
  'Pistachio':      {'100':{avg:199,min:99, max:329, count:6, sellers:[],trend:'→'},'200':{avg:319,min:189,max:519,count:8, sellers:[],trend:'→'},'250':{avg:389,min:249,max:649,count:10,sellers:[],trend:'→'},'500':{avg:699,min:449,max:1199,count:8, sellers:[],trend:'→'},'1000':{avg:1299,min:849,max:2199,count:6,sellers:[],trend:'→'}},
  'Anjeer':         {'100':{avg:149,min:79, max:249, count:6, sellers:[],trend:'→'},'200':{avg:229,min:129,max:399,count:8, sellers:[],trend:'→'},'250':{avg:279,min:169,max:499,count:10,sellers:[],trend:'→'},'500':{avg:519,min:299,max:899, count:8, sellers:[],trend:'→'},'1000':{avg:949, min:549,max:1599,count:6,sellers:[],trend:'→'}},
  'Walnuts':        {'100':{avg:159,min:89, max:279, count:6, sellers:[],trend:'→'},'200':{avg:249,min:139,max:439,count:8, sellers:[],trend:'→'},'250':{avg:309,min:179,max:549,count:10,sellers:[],trend:'→'},'500':{avg:579,min:329,max:999, count:8, sellers:[],trend:'→'},'1000':{avg:1049,min:599,max:1799,count:6,sellers:[],trend:'→'}},
  'Dried Dates':    {'100':{avg:109,min:59, max:199, count:5, sellers:[],trend:'→'},'200':{avg:169,min:99, max:319,count:6, sellers:[],trend:'→'},'250':{avg:209,min:129,max:399,count:8, sellers:[],trend:'→'},'500':{avg:389,min:229,max:749, count:6, sellers:[],trend:'→'},'1000':{avg:699, min:399,max:1299,count:5,sellers:[],trend:'→'}},
  'Dried Apricots': {'100':{avg:109,min:59, max:199, count:5, sellers:[],trend:'→'},'200':{avg:169,min:99, max:319,count:6, sellers:[],trend:'→'},'250':{avg:209,min:129,max:399,count:8, sellers:[],trend:'→'},'500':{avg:389,min:229,max:749, count:6, sellers:[],trend:'→'},'1000':{avg:699, min:399,max:1299,count:5,sellers:[],trend:'→'}},
  'Makhana':        {'100':{avg:169,min:99, max:299, count:6, sellers:[],trend:'→'},'200':{avg:279,min:169,max:499,count:8, sellers:[],trend:'→'},'250':{avg:349,min:219,max:649,count:10,sellers:[],trend:'→'},'500':{avg:649,min:399,max:1199,count:8, sellers:[],trend:'→'},'1000':{avg:1099,min:649,max:1999,count:6,sellers:[],trend:'→'}}
};

// ─── FEE MODEL ───────────────────────────────────────────────────────────────
function referralRate(price) {
  if (price <= 300)  return 0.00;
  if (price <= 500)  return 0.06;
  if (price <= 1000) return 0.08;
  return 0.09;
}
function closingFee(price) {
  if (price <= 500)  return 13;
  if (price <= 1000) return 26;
  return 71;
}
function easyShipFee(wg) {
  if (wg <= 500)  return 65;
  if (wg <= 1000) return 85;
  if (wg <= 2000) return 122;
  if (wg <= 5000) return 122 + 34 * Math.ceil((wg - 2000) / 1000);
  return 122 + 102 + 18 * Math.ceil((wg - 5000) / 1000);
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────
function gid(id) { return document.getElementById(id); }
function fmt(n)  {
  if (n === null || n === undefined || isNaN(n)) return '—';
  return '₹' + Math.round(n).toLocaleString('en-IN');
}
function wLbl(wg) { return wg >= 1000 ? (wg / 1000) + 'kg' : wg + 'g'; }
function el(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined && txt !== null) e.textContent = txt;
  return e;
}
function getMkt(name, wg) {
  const key = String(wg);
  if (MARKET   && MARKET[name]   && MARKET[name][key])   return MARKET[name][key];
  if (FALLBACK && FALLBACK[name] && FALLBACK[name][key]) return FALLBACK[name][key];
  return null;
}
function getTrendIcon(trend) {
  if (trend === '📈') return '<span class="trend-up">📈</span>';
  if (trend === '📉') return '<span class="trend-down">📉</span>';
  return '<span class="trend-stable">→</span>';
}
function dataAgeDays() {
  if (!MARKET) return null;
  const fp = Object.values(MARKET)[0] || {};
  const fw = fp['250'] || fp['200'] || Object.values(fp)[0] || {};
  if (!fw.fetched_at) return null;
  try {
    const d = new Date(fw.fetched_at);
    return isNaN(d.getTime()) ? null : Math.floor((Date.now() - d.getTime()) / 86400000);
  } catch { return null; }
}
function competitionInfo(count) {
  if (!count || count === 0) return { label:'—',      cls:'comp-none',   pct:0   };
  if (count <= 3)            return { label:'Low',    cls:'comp-low',    pct:25  };
  if (count <= 7)            return { label:'Medium', cls:'comp-medium', pct:60  };
  return                            { label:'High',   cls:'comp-high',   pct:100 };
}
function getMarketBadge(price, mkt, minViable) {
  if (!mkt) return { text:'—', cls:'badge-gray' };
  if (minViable > mkt.avg)      return { text:'❌ Cost too high',  cls:'badge-red'    };
  if (price <= mkt.avg * 0.95)  return { text:'🔽 Below market',  cls:'badge-green'  };
  if (price <= mkt.avg * 1.05)  return { text:'✓ At market',      cls:'badge-gray'   };
  if (price <= mkt.max)         return { text:'↑ Above average',  cls:'badge-yellow' };
  return                               { text:'⚠️ Above highest', cls:'badge-red'    };
}

// ─── VIABLE WEIGHT SUGGESTION ─────────────────────────────────────────────────
// When a product isn't viable at the current weight, find which weights ARE viable
function getViableWeights(name, costPerKg, packaging) {
  return WEIGHTS
    .filter(w => {
      const mkt = getMkt(name, w.wg);
      if (!mkt) return false;
      const c = compute(costPerKg, w.wg, mkt, packaging);
      return c.minViable <= mkt.avg;
    })
    .map(w => wLbl(w.wg));
}

// ─── CORE CALC ───────────────────────────────────────────────────────────────
// packaging = cost of pouch + label per pack (global, same for all)
function compute(costPerKg, wg, mkt, packaging) {
  const pkg      = packaging !== undefined ? packaging : PACKAGING_COST;
  const mamaCost = Math.round(costPerKg * wg / 1000) + pkg;  // packaging added here
  const ship     = easyShipFee(wg);

  // Break-even — iterative with correct fee brackets
  let bep = mamaCost + ship * (1 + GST) + 20;
  for (let i = 0; i < 60; i++) {
    const fees = (bep * referralRate(bep) + closingFee(bep) + ship) * (1 + GST);
    const next = mamaCost + fees;
    if (Math.abs(next - bep) < 0.5) { bep = next; break; }
    bep = bep + (next - bep) * 0.5;
  }
  const minViable = Math.ceil(bep);

  // Steady state price — market-driven, for after 50+ reviews
  let steadyPrice;
  if (mkt) {
    const target = mkt.avg * 0.95;
    if      (minViable <= target * 0.90) steadyPrice = Math.ceil(target / 10) * 10 - 1;
    else if (minViable <= mkt.avg)       steadyPrice = Math.ceil(mkt.avg / 10) * 10 - 1;
    else                                 steadyPrice = Math.ceil(minViable * 1.08 / 10) * 10 - 1;
    if (steadyPrice < minViable) steadyPrice = Math.ceil(minViable * 1.05 / 10) * 10 - 1;
  } else {
    steadyPrice = Math.ceil(minViable * 1.20 / 10) * 10 - 1;
  }

  // Launch price — always below steady, just above break-even
  const launchRaw   = Math.min(minViable * 1.05, steadyPrice * 0.94);
  const launchPrice = Math.max(Math.ceil(launchRaw / 10) * 10 - 1, minViable);

  // Fees at LAUNCH price — this is what you actually pay at the start
  const rate      = referralRate(launchPrice);
  const refFee    = Math.round(launchPrice * rate);
  const refGst    = Math.round(refFee * GST);
  const cFee      = closingFee(launchPrice);
  const cGst      = Math.round(cFee * GST);
  const shipGst   = Math.round(ship * GST);
  const totalFees = refFee + refGst + cFee + cGst + ship + shipGst;
  const totalCost = mamaCost + totalFees;

  return { mamaCost, pkg, launchPrice, steadyPrice, totalFees, totalCost, minViable,
           rate, refFee, refGst, cFee, cGst, ship, shipGst };
}

// ─── UPDATE CARD ─────────────────────────────────────────────────────────────
function updateCard(idx) {
  const p   = PRODUCTS[idx];
  const wg  = SEL[idx] || DEFAULT_WEIGHT;
  const mkt = getMkt(p.name, wg);

  const mktTitle = gid('mkt-title-'+idx);
  if (mktTitle) mktTitle.innerHTML = `Competitors (${wLbl(wg)}): ${getTrendIcon(mkt?.trend||'→')}`;
  const mMin = gid('m-min-'+idx); if (mMin) mMin.textContent = mkt ? fmt(mkt.min) : '—';
  const mAvg = gid('m-avg-'+idx); if (mAvg) mAvg.textContent = mkt ? fmt(mkt.avg) : '—';
  const mMax = gid('m-max-'+idx); if (mMax) mMax.textContent = mkt ? fmt(mkt.max) : '—';

  const note = gid('mkt-note-'+idx);
  if (note) {
    if (mkt && mkt.premium_count >= 3) {
      note.style.color = 'var(--green)';
      note.innerHTML = '⭐ '+mkt.premium_count+' premium sellers <span class="see-sellers" onclick="openModal('+idx+','+wg+')">See who →</span>';
    } else if (mkt && mkt.sellers && mkt.sellers.length) {
      note.style.color = 'var(--amber)';
      note.innerHTML = '⚠️ Showing all sellers <span class="see-sellers" onclick="openModal('+idx+','+wg+')">See who →</span>';
    } else { note.textContent = ''; }
  }

  WEIGHTS.forEach(w => {
    const barEl = gid(`comp-bar-${idx}-${w.wg}`);
    if (!barEl) return;
    const wMkt = getMkt(p.name, w.wg);
    const cnt  = wMkt ? (wMkt.count || (wMkt.sellers && wMkt.sellers.length) || 0) : 0;
    const ci   = competitionInfo(cnt);
    barEl.className = 'comp-bar '+ci.cls; barEl.style.width = ci.pct+'%';
    barEl.title = ci.label+' competition · '+cnt+' sellers';
  });

  const cost  = parseFloat(gid('ci-'+idx)?.value) || 0;
  const badge = gid('badge-'+idx);

  if (!cost || isNaN(cost)) {
    if (badge) { badge.textContent = '—'; badge.className = 'badge badge-gray'; }
    ['b-mama-','b-ref-','b-refgst-','b-close-','b-closegst-','b-ship-','b-shipgst-',
     'b-total-','lp-launch-','lp-steady-','b-minviable-','b-pkg-'].forEach(pfx => {
      const e = gid(pfx+idx); if (e) e.textContent = '—';
    });
    const bml = gid('b-mama-lbl-'+idx); if (bml) bml.textContent = "Mama's cost ("+wLbl(wg)+')';
    const br  = gid('b-rate-'+idx);     if (br)  br.textContent  = '—';
    ['ls-launch-','ls-steady-'].forEach(pfx => {
      const e = gid(pfx+idx); if (e) { e.textContent = ''; e.className = 'list-sub'; }
    });
    const fi = gid('fee-summary-'+idx); if (fi) fi.textContent = 'Total cost: —';
    ['qs-beat-','qs-demand-'].forEach(pfx => { const e = gid(pfx+idx); if (e) e.textContent = '—'; });
    const mv = gid('mvp-warn-'+idx); if (mv) mv.style.display = 'none';
    return;
  }

  const c = compute(cost, wg, mkt);
  if (!c) return;

  const bdg = getMarketBadge(c.steadyPrice, mkt, c.minViable);
  if (badge) { badge.textContent = bdg.text; badge.className = 'badge '+bdg.cls; }

  // Fee rows (all at LAUNCH price)
  if (gid('b-mama-lbl-'+idx)) gid('b-mama-lbl-'+idx).textContent = "Mama's cost ("+wLbl(wg)+')';
  if (gid('b-mama-'+idx))     gid('b-mama-'+idx).textContent     = fmt(c.mamaCost - c.pkg);
  if (gid('b-pkg-'+idx))      gid('b-pkg-'+idx).textContent      = c.pkg > 0 ? fmt(c.pkg) : '—';
  if (gid('b-rate-'+idx))     gid('b-rate-'+idx).textContent     = (c.rate*100).toFixed(0)+'%';
  if (gid('b-ref-'+idx))      gid('b-ref-'+idx).textContent      = fmt(c.refFee);
  if (gid('b-refgst-'+idx))   gid('b-refgst-'+idx).textContent   = fmt(c.refGst);
  if (gid('b-close-'+idx))    gid('b-close-'+idx).textContent    = fmt(c.cFee);
  if (gid('b-closegst-'+idx)) gid('b-closegst-'+idx).textContent = fmt(c.cGst);
  if (gid('b-ship-'+idx))     gid('b-ship-'+idx).textContent     = fmt(c.ship);
  if (gid('b-shipgst-'+idx))  gid('b-shipgst-'+idx).textContent  = fmt(c.shipGst);
  if (gid('b-total-'+idx))    gid('b-total-'+idx).textContent    = fmt(c.totalCost);
  if (gid('fee-summary-'+idx)) gid('fee-summary-'+idx).textContent = 'Total cost: '+fmt(c.totalCost);
  if (gid('b-minviable-'+idx)) gid('b-minviable-'+idx).textContent = fmt(c.minViable);

  // Min viable warning + viable weight suggestions
  const mvpWarn = gid('mvp-warn-'+idx);
  if (mvpWarn) {
    if (mkt && c.minViable > mkt.avg) {
      const viable = getViableWeights(p.name, cost, c.pkg);
      if (viable.length > 0) {
        mvpWarn.innerHTML = `⚠️ Not viable at ${wLbl(wg)} — try <strong>${viable.join(', ')}</strong> instead`;
      } else {
        mvpWarn.textContent = `⚠️ Break-even is above market avg at every weight — mama's cost may be too high`;
      }
      mvpWarn.style.display = 'block';
    } else { mvpWarn.style.display = 'none'; }
  }

  // Dual prices
  if (gid('lp-launch-'+idx)) gid('lp-launch-'+idx).textContent = fmt(c.launchPrice);
  if (gid('lp-steady-'+idx)) gid('lp-steady-'+idx).textContent = fmt(c.steadyPrice);

  function setSub(id, price) {
    const e = gid(id);
    if (!e || !mkt) return;
    const diff = mkt.avg - price;
    e.textContent = diff > 0 ? fmt(diff)+' below market avg' : fmt(-diff)+' above market avg';
    e.className = 'list-sub '+(diff > 0 ? 'good' : 'warn');
  }
  setSub('ls-launch-'+idx, c.launchPrice);
  setSub('ls-steady-'+idx, c.steadyPrice);

  const qb = gid('qs-beat-'+idx);
  if (qb && mkt) {
    const diff = c.steadyPrice - mkt.avg;
    qb.textContent = diff < 0 ? fmt(-diff)+' below' : fmt(diff)+' above';
    qb.className = 'stat-value '+(diff < 0 ? 'good' : 'warn');
  }
  const qd = gid('qs-demand-'+idx);
  if (qd && mkt) {
    const cnt = mkt.count || (mkt.sellers && mkt.sellers.length) || 0;
    const ci  = competitionInfo(cnt);
    qd.textContent = ci.label+' ('+cnt+')';
    qd.className   = 'stat-value comp-label-'+ci.cls.replace('comp-','');
  }
}

// ─── BUILD CARDS ─────────────────────────────────────────────────────────────
function buildCards() {
  const grid = gid('grid');
  if (!grid) return;
  grid.innerHTML = '';

  PRODUCTS.forEach((p, idx) => {
    SEL[idx] = DEFAULT_WEIGHT;
    const savedCost = SAVED_COSTS[p.name] !== undefined ? SAVED_COSTS[p.name] : p.cost;
    const card = el('div','card');
    card.style.animationDelay = (idx*0.05)+'s';

    // Header
    const hdr = el('div','card-header');
    const nw  = el('div');
    nw.appendChild(el('div','card-name',p.name));
    nw.appendChild(el('div','card-hindi',p.hindi));
    const bdg = el('div','badge badge-gray','—'); bdg.id = 'badge-'+idx;
    hdr.appendChild(nw); hdr.appendChild(bdg);
    card.appendChild(hdr);

    const body = el('div','card-body');

    // Cost input
    const ir = el('div','input-row');
    ir.appendChild(el('label',null,"Mama's cost"));
    const iw = el('div','inp-wrap');
    iw.appendChild(el('span','inp-sym','₹'));
    const inp = document.createElement('input');
    inp.type='number'; inp.id='ci-'+idx; inp.min='1';
    inp.placeholder='Cost per kg'; inp.value=savedCost;
    inp.addEventListener('input', ()=>updateCard(idx));
    iw.appendChild(inp);
    ir.appendChild(iw);
    ir.appendChild(el('span','kg-label','/ kg'));
    const saveBtn = el('button','save-cost-btn','💾');
    saveBtn.title='Save cost for next time';
    saveBtn.addEventListener('click', ()=>{
      const v = parseFloat(inp.value);
      if (!v||isNaN(v)) return;
      saveCostToStorage(p.name,v); SAVED_COSTS[p.name]=v;
      saveBtn.textContent='✅'; setTimeout(()=>{saveBtn.textContent='💾';},1500);
    });
    ir.appendChild(saveBtn);
    body.appendChild(ir);

    // Weight tabs
    const wtabs = el('div','wtabs');
    WEIGHTS.forEach(w => {
      const tab = el('div','wtab'+(w.wg===DEFAULT_WEIGHT?' active':''));
      tab.appendChild(el('div','wtab-label',w.label));
      const bw = el('div','comp-bar-wrap');
      const bi = el('div','comp-bar'); bi.id=`comp-bar-${idx}-${w.wg}`;
      bw.appendChild(bi); tab.appendChild(bw);
      tab.addEventListener('click',()=>{
        SEL[idx]=w.wg;
        wtabs.querySelectorAll('.wtab').forEach(t=>t.classList.remove('active'));
        tab.classList.add('active'); updateCard(idx);
      });
      wtabs.appendChild(tab);
    });
    body.appendChild(wtabs);

    // Fee breakdown
    const det  = document.createElement('details');
    det.className='fee-details';
    const summ = document.createElement('summary');
    summ.appendChild(document.createTextNode('📋 Fee breakdown (at launch price)  '));
    const feeSum = el('span','total-inline','Total cost: —'); feeSum.id='fee-summary-'+idx;
    summ.appendChild(feeSum); det.appendChild(summ);
    const fr = el('div','fee-rows');

    function mkbrow(cls,lbl,aid,lid) {
      const row=el('div','brow '+cls);
      const l=el('span','lbl',lbl); if(lid)l.id=lid;
      const a=el('span','amt','—'); a.id=aid;
      row.appendChild(l); row.appendChild(a); fr.appendChild(row);
    }

    mkbrow('mama',"Mama's cost (250g)",'b-mama-'+idx,'b-mama-lbl-'+idx);
    mkbrow('pkg', 'Packaging (pouch + label)', 'b-pkg-'+idx);

    const rrow=el('div','brow amz');
    const rlbl=el('span','lbl');
    rlbl.appendChild(document.createTextNode('Amazon referral ('));
    const rs=el('span',null,'—'); rs.id='b-rate-'+idx;
    rlbl.appendChild(rs); rlbl.appendChild(document.createTextNode(')'));
    const ra=el('span','amt','—'); ra.id='b-ref-'+idx;
    rrow.appendChild(rlbl); rrow.appendChild(ra); fr.appendChild(rrow);

    mkbrow('amz','GST on referral (18%)','b-refgst-'+idx);
    mkbrow('amz','Closing fee','b-close-'+idx);
    mkbrow('amz','GST on closing (18%)','b-closegst-'+idx);
    mkbrow('ship','Easy Ship delivery','b-ship-'+idx);
    mkbrow('ship','GST on Easy Ship (18%)','b-shipgst-'+idx);

    const tr=el('div','fee-total-row');
    tr.appendChild(el('span',null,'Total cost per order'));
    const ta=el('span','amt','—'); ta.id='b-total-'+idx;
    tr.appendChild(ta); fr.appendChild(tr);

    const mr=el('div','brow mvp');
    mr.appendChild(el('span','lbl','🚦 Min viable price (break-even)'));
    const ma=el('span','amt','—'); ma.id='b-minviable-'+idx;
    mr.appendChild(ma); fr.appendChild(mr);

    const mw=el('div','mvp-warn'); mw.id='mvp-warn-'+idx; mw.style.display='none';
    fr.appendChild(mw);

    det.appendChild(fr); body.appendChild(det);

    // Dual price box
    const pb = el('div','price-box');

    const lhalf = el('div','price-half price-launch');
    lhalf.appendChild(el('div','price-phase','🚀 LAUNCH PRICE'));
    lhalf.appendChild(el('div','price-hint','First 2–3 months · no reviews yet'));
    const lpEl = el('div','price-amount','—'); lpEl.id='lp-launch-'+idx;
    lhalf.appendChild(lpEl);
    const lsEl = el('div','list-sub',''); lsEl.id='ls-launch-'+idx;
    lhalf.appendChild(lsEl);
    pb.appendChild(lhalf);

    pb.appendChild(el('div','price-divider',''));

    const shalf = el('div','price-half price-steady');
    shalf.appendChild(el('div','price-phase','📈 STEADY PRICE'));
    shalf.appendChild(el('div','price-hint','After 50+ reviews'));
    const spEl = el('div','price-amount','—'); spEl.id='lp-steady-'+idx;
    shalf.appendChild(spEl);
    const ssEl = el('div','list-sub',''); ssEl.id='ls-steady-'+idx;
    shalf.appendChild(ssEl);
    pb.appendChild(shalf);

    body.appendChild(pb);

    // Quick stats
    const qs = el('div','quick-stats');
    [['qs-beat-'+idx,'vs market avg'],['qs-demand-'+idx,'Competition']].forEach(d=>{
      const s=el('div','stat');
      s.appendChild(el('div','stat-label',d[1]));
      const sv=el('div','stat-value','—'); sv.id=d[0];
      s.appendChild(sv); qs.appendChild(s);
    });
    body.appendChild(qs);

    // Market box
    const mb=el('div','market-box');
    const mbt=el('div','market-top');
    const mtl=el('span','market-top-label','Competitors ('+wLbl(DEFAULT_WEIGHT)+'):');
    mtl.id='mkt-title-'+idx;
    const mvs=el('div','mvals');
    [['min','Cheapest'],['avg','Average'],['max','Highest']].forEach(([k,lbl])=>{
      const d=el('div','mval');
      d.appendChild(el('span',null,lbl));
      const b=el('b',null,'—'); b.id='m-'+k+'-'+idx;
      d.appendChild(b); mvs.appendChild(d);
    });
    mbt.appendChild(mtl); mbt.appendChild(mvs); mb.appendChild(mbt);
    const mn=el('div','market-note',''); mn.id='mkt-note-'+idx;
    mb.appendChild(mn); body.appendChild(mb);

    card.appendChild(body);
    grid.appendChild(card);
    updateCard(idx);
  });
}

// ─── SELLER MODAL ────────────────────────────────────────────────────────────
function openModal(idx, wg) {
  const p   = PRODUCTS[idx];
  const mkt = getMkt(p.name, wg);
  if (!mkt || !mkt.sellers || !mkt.sellers.length) {
    alert('No seller data yet — run the scraper first!'); return;
  }
  gid('modalTitle').textContent = p.name+' — '+wLbl(wg)+' competitors';
  gid('modalSub').textContent   = mkt.is_premium
    ? '⭐ '+mkt.premium_count+' premium sellers (4.0+ stars, 250+ reviews)'
    : '⚠️ Showing all sellers';
  const body = gid('modalBody'); body.innerHTML = '';
  mkt.sellers.forEach(s=>{
    const row=el('div','seller-row');
    const info=el('div');
    info.appendChild(el('div','seller-brand',s.brand||'—'));
    info.appendChild(el('div','seller-title',s.title||''));
    info.appendChild(el('div','seller-meta',
      '⭐ '+(s.rating||'—')+'  ·  '+(s.reviews?s.reviews.toLocaleString()+' reviews':'—')+' '+getTrendIcon(s.trend||'→')
    ));
    row.appendChild(info);
    row.appendChild(el('div','seller-price',s.price?fmt(s.price):'—'));
    body.appendChild(row);
  });
  gid('sellerModal').classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeModal() {
  gid('sellerModal').classList.remove('open');
  document.body.style.overflow = '';
}

// ─── PACKAGING INPUT (global) ─────────────────────────────────────────────────
function initPackagingInput() {
  const inp = gid('packaging-inp');
  if (!inp) return;
  inp.value = PACKAGING_COST || '';
  inp.addEventListener('input', () => {
    PACKAGING_COST = parseFloat(inp.value) || 0;
    savePackaging(PACKAGING_COST);
    PRODUCTS.forEach((_, idx) => updateCard(idx));
  });
}

// ─── LOAD + INIT ──────────────────────────────────────────────────────────────
async function loadPrices() {
  try {
    const res = await fetch('market_prices.json');
    if (!res.ok) throw new Error('not ok');
    MARKET = await res.json();
    const fp  = Object.values(MARKET)[0] || {};
    const fw  = fp['250'] || fp['200'] || Object.values(fp)[0] || {};
    const ts  = fw.fetched_at ? '  ·  '+fw.fetched_at : '';
    const days = dataAgeDays();
    if (days !== null && days >= STALE_DAYS) {
      gid('banner').className        = 'banner stale';
      gid('banner-text').textContent = `⏰ Market data is ${days} day${days>1?'s':''} old${ts} — re-run the scraper`;
    } else {
      gid('banner').className        = 'banner live';
      gid('banner-text').textContent = '✅ Live Amazon.in prices loaded'+ts;
    }
  } catch {
    MARKET = null;
    gid('banner').className        = 'banner fallback';
    gid('banner-text').textContent = '⚠️ Estimated prices — run scraper for live data';
  }
  buildCards();
  initPackagingInput();
}

gid('sellerModal').addEventListener('click', e=>{ if(e.target===gid('sellerModal')) closeModal(); });
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeModal(); });

loadPrices();
window.openModal  = openModal;
window.closeModal = closeModal;