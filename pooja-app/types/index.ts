export interface Product{name:string;hindi:string;cost:number}
export interface WeightOption{wg:number;label:string}
export interface Seller{brand:string;title:string;price:number;rating?:number;reviews?:number;trend?:string}
export interface MarketData{avg:number;min:number;max:number;suggested:number;count:number;premium_count:number;is_premium:boolean;sellers:Seller[];trend:string;fetched_at:string}
export type MarketPrices=Record<string,Record<string,MarketData>>
export interface Margins{mamaCost:number;pkg:number;launchPrice:number;steadyPrice:number;totalFees:number;totalCost:number;minViable:number;rate:number;refFee:number;refGst:number;cFee:number;cGst:number;ship:number;shipGst:number}
export interface GeneratedTitles{titles:string[];keywords:string[];tip:string}
export interface PacketData{brand:string;productName:string;weight:string;certifications:string[];ingredients:string;title:string;bulletPoints:string[];keywords:string[];description:string}
