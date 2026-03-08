'use client'
import{useState,useEffect,useCallback}from'react'
import{PRODUCTS,WEIGHTS,DEFAULT_WEIGHT,STALE_DAYS}from'@/lib/constants'
import{compute,wLabel,fmt,getMarketBadge,competitionInfo}from'@/lib/fees'
import type{MarketPrices,MarketData,Margins}from'@/types'

function loadCosts():Record<string,number>{try{return JSON.parse(localStorage.getItem('pooja_costs')||'{}')}catch{return{}}}
function saveCost(name:string,cost:number){const a=loadCosts();a[name]=cost;try{localStorage.setItem('pooja_costs',JSON.stringify(a))}catch{}}
function loadPkg():number{try{return parseFloat(localStorage.getItem('pooja_packaging')||'0')||0}catch{return 0}}
function savePkg(v:number){try{localStorage.setItem('pooja_packaging',String(v))}catch{}}

function Banner({market}:{market:MarketPrices|null}){
  const base={display:'inline-flex',alignItems:'center',gap:8,padding:'7px 16px',borderRadius:100,fontFamily:"'DM Mono',monospace",fontSize:11,border:'1.5px solid'} as React.CSSProperties
  if(!market)return <div style={{...base,background:'var(--yellow-bg)',color:'var(--amber)',borderColor:'var(--yellow-bd)'}}>⚠️ Estimated prices — run scraper for live data</div>
  const fp=Object.values(market)[0]||{};const fw=(fp['250']||fp['200']||Object.values(fp)[0]||{}) as MarketData
  const ts=fw.fetched_at||'';let days=0
  if(ts){try{days=Math.floor((Date.now()-new Date(ts).getTime())/86400000)}catch{}}
  if(days>=STALE_DAYS)return <div style={{...base,background:'var(--red-bg)',color:'var(--red)',borderColor:'var(--red-bd)'}}>⏰ Data {days} days old{ts?` · ${ts}`:''} — re-run scraper</div>
  return <div style={{...base,background:'var(--green-bg)',color:'var(--green)',borderColor:'var(--green-bd)'}}><span style={{width:6,height:6,borderRadius:'50%',background:'currentColor',display:'inline-block'}} className="dot-pulse"/>✅ Live prices loaded{ts?` · ${ts}`:''}</div>
}

function ProductCard({idx,market,packaging}:{idx:number;market:MarketPrices|null;packaging:number}){
  const p=PRODUCTS[idx]
  const[cost,setCost]=useState('')
  const[wg,setWg]=useState(DEFAULT_WEIGHT)
  const[saved,setSaved]=useState(false)
  const[open,setOpen]=useState(false)
  const[modal,setModal]=useState(false)

  useEffect(()=>{const c=loadCosts();setCost(String(c[p.name]!==undefined?c[p.name]:p.cost))},[p.name,p.cost])

  const mkt:MarketData|null=market?.[p.name]?.[String(wg)]??null
  const n=parseFloat(cost)||0
  const m:Margins|null=n>0?compute(n,wg,mkt,packaging):null
  const badge=m?getMarketBadge(m.steadyPrice,mkt,m.minViable):{text:'—',cls:'badge-gray'}

  return(
    <>
      <div style={{background:'var(--paper)',border:'1.5px solid var(--border)',borderRadius:14,boxShadow:'0 1px 8px rgba(80,50,20,.09)',transition:'all .2s'}} className="fade-up"
        onMouseEnter={e=>{const el=e.currentTarget as HTMLElement;el.style.transform='translateY(-3px)';el.style.boxShadow='0 8px 32px rgba(80,50,20,.13)'}}
        onMouseLeave={e=>{const el=e.currentTarget as HTMLElement;el.style.transform='translateY(0)';el.style.boxShadow='0 1px 8px rgba(80,50,20,.09)'}}>

        {/* Header */}
        <div style={{padding:'14px 18px',display:'flex',justifyContent:'space-between',alignItems:'center',background:'var(--paper2)',borderBottom:'1.5px solid var(--border)',borderRadius:'14px 14px 0 0'}}>
          <div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:20,fontWeight:700}}>{p.name}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:'var(--ink3)',marginTop:2}}>{p.hindi}</div>
          </div>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:500,padding:'4px 12px',borderRadius:100,border:'1.5px solid'}} className={badge.cls}>{badge.text}</span>
        </div>

        <div style={{padding:'16px 18px'}}>
          {/* Cost input */}
          <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:12}}>
            <label style={{fontSize:12,color:'var(--ink3)',fontWeight:600,whiteSpace:'nowrap'}}>Mama&apos;s cost</label>
            <div style={{position:'relative',flex:1}}>
              <span style={{position:'absolute',left:10,top:'50%',transform:'translateY(-50%)',color:'var(--ink3)',fontFamily:"'DM Mono',monospace",fontSize:13,pointerEvents:'none'}}>₹</span>
              <input type="number" min="1" placeholder="Cost per kg" value={cost}
                onChange={e=>setCost(e.target.value)}
                onFocus={e=>(e.target.style.borderColor='var(--accent)')}
                onBlur={e=>(e.target.style.borderColor='var(--border)')}
                style={{width:'100%',padding:'9px 10px 9px 26px',border:'1.5px solid var(--border)',borderRadius:8,fontSize:15,fontWeight:700,color:'var(--ink)',background:'var(--paper)',outline:'none',fontFamily:"'DM Mono',monospace"}}/>
            </div>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:12,color:'var(--ink3)'}}>/ kg</span>
            <button onClick={()=>{const v=parseFloat(cost);if(!v)return;saveCost(p.name,v);setSaved(true);setTimeout(()=>setSaved(false),1500)}}
              style={{background:'var(--paper2)',border:'1.5px solid var(--border)',borderRadius:8,padding:'6px 10px',fontSize:13,cursor:'pointer',flexShrink:0}}>
              {saved?'✅':'💾'}
            </button>
          </div>

          {/* Weight tabs */}
          <div style={{display:'flex',gap:5,marginBottom:14}}>
            {WEIGHTS.map(w=>{
              const cnt=market?.[p.name]?.[String(w.wg)]?.count||0
              const ci=competitionInfo(cnt)
              const cc=ci.label==='High'?'var(--red)':ci.label==='Medium'?'var(--amber)':'var(--green)'
              return(
                <button key={w.wg} onClick={()=>setWg(w.wg)}
                  style={{flex:1,textAlign:'center',padding:'6px 2px 5px',borderRadius:8,border:`1.5px solid ${wg===w.wg?'var(--accent)':'var(--border)'}`,fontFamily:"'DM Mono',monospace",fontSize:11,cursor:'pointer',color:wg===w.wg?'white':'var(--ink3)',background:wg===w.wg?'var(--accent)':'var(--paper)',transition:'all .12s'}}>
                  <div style={{marginBottom:4}}>{w.label}</div>
                  <div style={{height:3,background:'var(--border)',borderRadius:2,overflow:'hidden',margin:'0 4px'}}>
                    <div style={{height:'100%',width:`${ci.pct}%`,background:cc,borderRadius:2,transition:'width .3s'}}/>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Fee breakdown */}
          <details style={{background:'var(--paper2)',border:'1.5px solid var(--border)',borderRadius:8,marginBottom:14,overflow:'hidden'}} onToggle={e=>setOpen((e.currentTarget as HTMLDetailsElement).open)}>
            <summary style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'10px 14px',cursor:'pointer',listStyle:'none',fontFamily:"'DM Mono',monospace",fontSize:11,color:'var(--accent)',fontWeight:500,userSelect:'none'}}>
              📋 Fee breakdown (at launch price)
              <span style={{fontSize:11,color:'var(--ink2)',fontWeight:600,marginLeft:'auto',marginRight:8}}>{m?`Total cost: ${fmt(m.totalCost)}`:'Total cost: —'}</span>
              <span>{open?'﹣':'﹢'}</span>
            </summary>
            {m&&(
              <div style={{padding:'0 14px 10px'}}>
                {([
                  ['#f0eaff','var(--ink2)',`Mama's cost (${wLabel(wg)})`,fmt(m.mamaCost-m.pkg),'#5a2d91'],
                  ['#f0f4ff','var(--ink2)','Packaging (pouch + label)',m.pkg>0?fmt(m.pkg):'—','var(--blue)'],
                  ['var(--yellow-bg)','var(--ink2)',`Amazon referral (${(m.rate*100).toFixed(0)}%)`,fmt(m.refFee),'var(--ink)'],
                  ['var(--yellow-bg)','var(--ink2)','GST on referral (18%)',fmt(m.refGst),'var(--ink)'],
                  ['var(--yellow-bg)','var(--ink2)','Closing fee',fmt(m.cFee),'var(--ink)'],
                  ['var(--yellow-bg)','var(--ink2)','GST on closing (18%)',fmt(m.cGst),'var(--ink)'],
                  ['#eef4ff','var(--ink2)','Easy Ship delivery',fmt(m.ship),'var(--blue)'],
                  ['#eef4ff','var(--ink2)','GST on Easy Ship (18%)',fmt(m.shipGst),'var(--blue)'],
                ] as [string,string,string,string,string][]).map(([bg,lc,lbl,val,ac],i)=>(
                  <div key={i} style={{display:'flex',justifyContent:'space-between',padding:'7px 10px',borderRadius:6,marginBottom:3,fontSize:12,background:bg}}>
                    <span style={{color:lc}}>{lbl}</span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontWeight:500,color:ac}}>{val}</span>
                  </div>
                ))}
                <div style={{display:'flex',justifyContent:'space-between',padding:'10px',borderTop:'1.5px dashed var(--border)',marginTop:4,fontSize:13,fontWeight:600}}>
                  <span>Total cost per order</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:15,fontWeight:700}}>{fmt(m.totalCost)}</span>
                </div>
                <div style={{display:'flex',justifyContent:'space-between',padding:'8px 10px',borderRadius:6,background:'var(--red-bg)',fontSize:12}}>
                  <span style={{color:'var(--red)',fontWeight:600}}>🚦 Break-even price</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:'var(--red)'}}>{fmt(m.minViable)}</span>
                </div>
                {mkt&&m.minViable>mkt.avg&&(
                  <div style={{background:'var(--red-bg)',color:'var(--red)',border:'1px solid var(--red-bd)',borderRadius:6,padding:'8px 12px',fontSize:11,fontFamily:"'DM Mono',monospace",marginTop:6,lineHeight:1.5}}>
                    ⚠️ Break-even above market avg — this weight may not be viable
                  </div>
                )}
              </div>
            )}
          </details>

          {/* Dual price box */}
          <div style={{display:'flex',borderRadius:8,overflow:'hidden',marginBottom:14,border:'1.5px solid var(--border)'}}>
            <div style={{flex:1,padding:'14px 12px',textAlign:'center',background:'#1a1410'}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:'rgba(255,255,255,.5)',textTransform:'uppercase',letterSpacing:'1.5px',marginBottom:2}}>🚀 LAUNCH PRICE</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:'rgba(255,255,255,.35)',marginBottom:6}}>First 2–3 months · no reviews yet</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:34,fontWeight:700,color:'white',lineHeight:1.1,marginBottom:4}}>{m?fmt(m.launchPrice):'—'}</div>
              {m&&mkt&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:mkt.avg>=m.launchPrice?'#4ade80':'#fbbf24'}}>{mkt.avg>=m.launchPrice?`${fmt(mkt.avg-m.launchPrice)} below avg`:`${fmt(m.launchPrice-mkt.avg)} above avg`}</div>}
            </div>
            <div style={{width:1.5,background:'rgba(255,255,255,.15)',flexShrink:0}}/>
            <div style={{flex:1,padding:'14px 12px',textAlign:'center',background:'#2a3f2a'}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:'rgba(255,255,255,.5)',textTransform:'uppercase',letterSpacing:'1.5px',marginBottom:2}}>📈 STEADY PRICE</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:'rgba(255,255,255,.35)',marginBottom:6}}>After 50+ reviews</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:34,fontWeight:700,color:'white',lineHeight:1.1,marginBottom:4}}>{m?fmt(m.steadyPrice):'—'}</div>
              {m&&mkt&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:mkt.avg>=m.steadyPrice?'#4ade80':'#fbbf24'}}>{mkt.avg>=m.steadyPrice?`${fmt(mkt.avg-m.steadyPrice)} below avg`:`${fmt(m.steadyPrice-mkt.avg)} above avg`}</div>}
            </div>
          </div>

          {/* Quick stats */}
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:14}}>
            {[
              {lbl:'vs market avg',val:m&&mkt?(()=>{const d=m.steadyPrice-mkt.avg;return d<0?`${fmt(-d)} below`:`${fmt(d)} above`})():'—',good:m&&mkt?m.steadyPrice<=mkt.avg:false},
              {lbl:'Competition',val:mkt?`${competitionInfo(mkt.count||0).label} (${mkt.count||0})`:'—',good:mkt?(mkt.count||0)<=3:false},
            ].map((s,i)=>(
              <div key={i} style={{background:'var(--paper2)',border:'1.5px solid var(--border)',borderRadius:8,padding:10,textAlign:'center'}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:'var(--ink3)',textTransform:'uppercase',letterSpacing:'1px',marginBottom:4}}>{s.lbl}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:13,fontWeight:600,color:s.good?'var(--green)':'var(--amber)'}}>{s.val}</div>
              </div>
            ))}
          </div>

          {/* Market box */}
          <div style={{background:'var(--paper2)',border:'1.5px solid var(--border)',borderRadius:8,padding:'12px 14px'}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:'var(--ink2)',fontWeight:600}}>
                Competitors ({wLabel(wg)}): {mkt?.trend==='📈'?'📈':mkt?.trend==='📉'?'📉':'→'}
              </span>
              <div style={{display:'flex',gap:16}}>
                {[['Cheapest',mkt?.min],['Average',mkt?.avg],['Highest',mkt?.max]].map(([lbl,val])=>(
                  <div key={String(lbl)} style={{textAlign:'center'}}>
                    <span style={{display:'block',fontFamily:"'DM Mono',monospace",fontSize:9,color:'var(--ink3)',textTransform:'uppercase',marginBottom:3}}>{lbl}</span>
                    <b style={{fontFamily:"'DM Mono',monospace",fontSize:13,fontWeight:600}}>{val?fmt(Number(val)):'—'}</b>
                  </div>
                ))}
              </div>
            </div>
            {mkt?.sellers?.length>0&&(
              <button onClick={()=>setModal(true)} style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:'var(--blue)',background:'none',border:'none',cursor:'pointer',textDecoration:'underline',padding:0,marginTop:4}}>
                {mkt.is_premium?`⭐ ${mkt.premium_count} premium sellers — See who →`:'⚠️ See all sellers →'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Modal */}
      {modal&&mkt?.sellers&&(
        <div onClick={()=>setModal(false)} style={{position:'fixed',inset:0,background:'rgba(20,14,8,.65)',zIndex:1000,display:'flex',alignItems:'center',justifyContent:'center',padding:20,backdropFilter:'blur(4px)'}}>
          <div onClick={e=>e.stopPropagation()} style={{background:'var(--paper)',border:'1.5px solid var(--border)',borderRadius:14,padding:26,maxWidth:500,width:'100%',maxHeight:'88vh',overflowY:'auto',boxShadow:'0 8px 40px rgba(80,50,20,.14)'}}>
            <h3 style={{fontFamily:"'Fraunces',serif",fontSize:20,marginBottom:4}}>{p.name} — {wLabel(wg)} competitors</h3>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:12,color:'var(--ink3)',marginBottom:18}}>{mkt.is_premium?`⭐ ${mkt.premium_count} premium sellers (4.0+ stars, 250+ reviews)`:'⚠️ Showing all sellers'}</div>
            {mkt.sellers.map((s,i)=>(
              <div key={i} style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',padding:'12px 0',borderBottom:'1px solid var(--border)',gap:12}}>
                <div>
                  <div style={{fontWeight:700,fontSize:13}}>{s.brand||'—'}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:'var(--ink3)',marginTop:2,lineHeight:1.4}}>{s.title}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:'var(--amber)',marginTop:3}}>⭐ {s.rating||'—'} · {s.reviews?s.reviews.toLocaleString('en-IN')+' reviews':'—'}</div>
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:16,fontWeight:700,color:'var(--blue)',whiteSpace:'nowrap'}}>{s.price?fmt(s.price):'—'}</div>
              </div>
            ))}
            <button onClick={()=>setModal(false)} style={{marginTop:18,width:'100%',padding:12,background:'var(--ink)',color:'white',border:'none',borderRadius:8,fontSize:14,fontWeight:600,cursor:'pointer'}}>Close</button>
          </div>
        </div>
      )}
    </>
  )
}

export default function PricingPage(){
  const[market,setMarket]=useState<MarketPrices|null>(null)
  const[packaging,setPackaging]=useState(0)
  const[pkgInput,setPkgInput]=useState('')

  useEffect(()=>{
    const p=loadPkg();setPkgInput(String(p||''));setPackaging(p)
    fetch('/market_prices.json').then(r=>r.ok?r.json():null).then(d=>{if(d)setMarket(d)}).catch(()=>{})
  },[])

  const handlePkg=useCallback((v:string)=>{
    setPkgInput(v);const n=parseFloat(v)||0;setPackaging(n);savePkg(n)
  },[])

  return(
    <div style={{maxWidth:1280,margin:'0 auto',padding:'32px 20px 100px'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:28,flexWrap:'wrap',gap:16}}>
        <div>
          <h1 style={{fontFamily:"'Fraunces',serif",fontSize:34,fontWeight:700,lineHeight:1.1}}>🌰 Pooja <em style={{fontStyle:'italic',color:'var(--accent)'}}>Dry Fruit</em> Pricing</h1>
          <p style={{fontFamily:"'DM Mono',monospace",fontSize:12,color:'var(--ink3)',marginTop:5}}>Easy Ship · Launch price to get reviews · Steady price to grow</p>
        </div>
        <div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:10}}>
          <div style={{display:'flex',alignItems:'center',gap:10,background:'var(--paper2)',border:'1.5px solid var(--border)',borderRadius:100,padding:'8px 16px 8px 14px'}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:'var(--ink2)',fontWeight:600,whiteSpace:'nowrap'}}>📦 Packaging cost per pack</span>
            <div style={{position:'relative',width:72}}>
              <span style={{position:'absolute',left:10,top:'50%',transform:'translateY(-50%)',fontFamily:"'DM Mono',monospace",fontSize:13,color:'var(--ink3)',pointerEvents:'none'}}>₹</span>
              <input type="number" min="0" step="1" placeholder="0" value={pkgInput}
                onChange={e=>handlePkg(e.target.value)}
                onFocus={e=>(e.target.style.borderColor='var(--accent)')}
                onBlur={e=>(e.target.style.borderColor='var(--border)')}
                style={{width:'100%',padding:'5px 6px 5px 20px',border:'1.5px solid var(--border)',borderRadius:8,fontFamily:"'DM Mono',monospace",fontSize:13,fontWeight:700,color:'var(--ink)',background:'white',outline:'none'}}/>
            </div>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:'var(--ink3)',whiteSpace:'nowrap'}}>pouch + label</span>
          </div>
          <Banner market={market}/>
        </div>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill, minmax(340px, 1fr))',gap:18}}>
        {PRODUCTS.map((_,idx)=>(
          <div key={idx} style={{animationDelay:`${idx*0.05}s`}}>
            <ProductCard idx={idx} market={market} packaging={packaging}/>
          </div>
        ))}
      </div>
    </div>
  )
}
