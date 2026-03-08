import type{Product,WeightOption}from'@/types'
export const PRODUCTS:Product[]=[
  {name:'Cashew',hindi:'Kaju',cost:920},
  {name:'Almond',hindi:'Badam',cost:870},
  {name:'Raisins',hindi:'Kishmish',cost:460},
  {name:'Pistachio',hindi:'Pista',cost:1080},
  {name:'Anjeer',hindi:'Anjeer',cost:930},
  {name:'Walnuts',hindi:'Akhrot',cost:1420},
  {name:'Dried Dates',hindi:'Chhuara',cost:220},
  {name:'Dried Apricots',hindi:'Jardalu',cost:400},
  {name:'Makhana',hindi:'Makhana',cost:1100},
]
export const WEIGHTS:WeightOption[]=[{wg:100,label:'100g'},{wg:200,label:'200g'},{wg:250,label:'250g'},{wg:500,label:'500g'},{wg:1000,label:'1kg'}]
export const DEFAULT_WEIGHT=250
export const GST=0.18
export const STALE_DAYS=7
