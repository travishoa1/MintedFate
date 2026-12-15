import {readFileSync,writeFileSync} from 'node:fs'
const roster=JSON.parse(readFileSync('index.html','utf8').split('id="roster">')[1].split('</script>')[0])
const {EBAY_CLIENT_ID:id,EBAY_CLIENT_SECRET:secret}=process.env
if(!id||!secret){console.log('No eBay keys configured. Publishing snapshot mode.');process.exit(0)}
async function request(url,options){
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(16000)})
 if(!r.ok)throw Error('eBay response '+r.status)
 return r.json()
}
const auth=await request('https://api.ebay.com/identity/v1/oauth2/token',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(id+':'+secret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',scope:'https://api.ebay.com/oauth/api_scope'})})
let items=new Map()
const players=Object.values(roster).flat()
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
for(let p of players){
 let q=p.replace(' Jr.','').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 for(let sort of ['newlyListed','endingSoonest']){
 let params=new URLSearchParams({q,category_ids:'261328',filter:'buyingOptions:{AUCTION},sellers:{psa},price:[..4000],priceCurrency:USD',sort,limit:'100'})
 const page=await request('https://api.ebay.com/buy/browse/v1/item_summary/search?'+params,{headers:{Authorization:'Bearer '+auth.access_token,'X-EBAY-C-MARKETPLACE-ID':'EBAY_US'}})
 for(let x of page.itemSummaries||[]){
 let id=x.legacyItemId||x.itemId.split('|')[1],v=x.currentBidPrice||(x.buyingOptions.length===1?x.price:null)
 if(!/^\d{9,15}$/.test(id)||x.seller?.username?.toLowerCase()!=='psa'||v?.currency!=='USD'||!(+v.value>0&&+v.value<=4000)||!x.buyingOptions.includes('AUCTION')||!(Date.parse(x.itemEndDate)>Date.now())||!normalize(x.title).includes(normalize(q)))continue
 items.set(id,{id,p,name:x.title,bid:+v.value,start:x.itemOriginDate||x.itemCreationDate,end:x.itemEndDate})
 }
 }
}
if(!items.size)throw Error('No matching items. Previous feed preserved.')
writeFileSync('feed.json',JSON.stringify({at:new Date().toISOString(),items:[...items.values()]}))

