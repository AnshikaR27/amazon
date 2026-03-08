import{GST}from'./constants'
import type{Margins,MarketData}from'@/types'
export function referralRate(p:number){if(p<=300)return 0;if(p<=500)return 0.06;if(p<=1000)return 0.08;return 0.09}
export function closingFee(p:number){if(p<=300)return 13;if(p<=500)return 13;if(p<=1000)return 26;return 71}
export function easyShipFee(w:number){if(w<=500)return 65;if(w<=1000)return 85;if(w<=2000)return 122;if(w<=5000)return 122+34*Math.ceil((w-2000)/1000);return 224+18*Math.ceil((w-5000)/1000)}
export function wLabel(wg:number){return wg>=1000?`${wg/1000}kg`:`${wg}g`}
export function fmt(n:number){return'₹'+Math.round(n).toLocaleString('en-IN')}
export function competitionInfo(count:number){if(!count)return{label:'—',pct:0};if(count<=3)return{label:'Low',pct:25};if(count<=7)return{label:'Medium',pct:60};return{label:'High',pct:100}}
export function getMarketBadge(price:number,mkt:MarketData|null,minViable:number){
  if(!mkt)return{text:'—',cls:'badge-gray'}
  if(minViable>mkt.avg)return{text:'❌ Cost too high',cls:'badge-red'}
  if(price<=mkt.avg*0.95)return{text:'🔽 Below market',cls:'badge-green'}
  if(price<=mkt.avg*1.05)return{text:'✓ At market',cls:'badge-gray'}
  if(price<=mkt.max)return{text:'↑ Above average',cls:'badge-yellow'}
  return{text:'⚠️ Above highest',cls:'badge-red'}
}
export function compute(costPerKg:number,weightG:number,mkt:MarketData|null,pkg=0):Margins{
  const mamaCost=Math.round(costPerKg*weightG/1000)+pkg
  const ship=easyShipFee(weightG)
  let bep=mamaCost+ship*(1+GST)+20
  for(let i=0;i<60;i++){const fees=(bep*referralRate(bep)+closingFee(bep)+ship)*(1+GST);const next=mamaCost+fees;if(Math.abs(next-bep)<0.5){bep=next;break};bep=bep+(next-bep)*0.5}
  const minViable=Math.ceil(bep)
  let steadyPrice:number
  if(mkt){const t=mkt.avg*0.95;if(minViable<=t*0.90)steadyPrice=Math.ceil(t/10)*10-1;else if(minViable<=mkt.avg)steadyPrice=Math.ceil(mkt.avg/10)*10-1;else steadyPrice=Math.ceil(minViable*1.08/10)*10-1;if(steadyPrice<minViable)steadyPrice=Math.ceil(minViable*1.05/10)*10-1}
  else steadyPrice=Math.ceil(minViable*1.20/10)*10-1
  const launchRaw=Math.min(minViable*1.05,steadyPrice*0.94)
  const launchPrice=Math.max(Math.ceil(launchRaw/10)*10-1,minViable)
  const rate=referralRate(launchPrice);const refFee=Math.round(launchPrice*rate);const refGst=Math.round(refFee*GST)
  const cFee=closingFee(launchPrice);const cGst=Math.round(cFee*GST);const shipGst=Math.round(ship*GST)
  const totalFees=refFee+refGst+cFee+cGst+ship+shipGst;const totalCost=mamaCost+totalFees
  return{mamaCost,pkg,launchPrice,steadyPrice,totalFees,totalCost,minViable,rate,refFee,refGst,cFee,cGst,ship,shipGst}
}
