// 1 Gaj (square yard) = 9 square feet. Never infer an unknown unit.
const number = v => (typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(Number(v)) && Number(v)>0 ? Number(v) : null;
const key = v => String(v??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const units = [
 [1,['sqft','squarefeet','squarefoot','ft2','sqfeet']],
 [9,['sqyard','sqyards','sqyd','sqyds','squareyard','squareyards','gaj','gaz','gaj2','gaz2','yd2']],
 [10.76391041671,['sqmeter','sqmeters','sqmetre','sqmetres','sqm','squaremeter','squaremeters','squaremetre','squaremetres','m2']],
 [43560,['acre','acres']], [107639.1041671,['hectare','hectares','ha']]
];
export const squareFeetFactor = unit => units.find(([,aliases])=>aliases.includes(key(unit)))?.[0] ?? null;
export function areaPricing(p={}) {
 const type=String(p.propertyType||p.type||(/plot|land|^residential$|^commercial$/i.test(p.category||'')?p.category:p.buildingType)||'').trim();
 const isPlot=/plot|land/i.test(type);
 const rows=Array.isArray(p.areaDetails)?p.areaDetails.filter(a=>number(a?.value)!==null && typeof a.unit==='string' && a.unit.trim()):[];
 const area=(isPlot && (rows.find(a=>/plot|land/i.test(a.type||'')&&squareFeetFactor(a.unit))||rows.find(a=>/plot|land/i.test(a.type||'')))) || rows.find(a=>a.display===true && squareFeetFactor(a.unit)) || rows.find(a=>squareFeetFactor(a.unit)) || rows[0] ||
  (number(p.propertySize)!==null && p.sizeUnit ? {value:p.propertySize,unit:p.sizeUnit,type:''} : null);
 const areaValue=number(area?.value), areaUnit=area?.unit||null, factor=squareFeetFactor(areaUnit);
 const targetUnit=isPlot?'Gaj':type?'Sq. Ft.':null;
 const targetFactor=targetUnit==='Gaj'?9:1;
 const isRent=/rent|lease/i.test(String(p.listingType||p.transactionType||p.category||'')) || (number(p.rent?.amount)!==null && number(p.price?.amount??p.price)===null);
 const priceAmount=number(isRent ? p.rent?.amount??p.price?.amount??p.price : p.price?.amount??p.price);
 const priceUnit=isRent ? String(p.rent?.frequency||'') : typeof p.price==='object'?String(p.price?.unit||''): 'Total Price';
 const priceKey=key(priceUnit);
 let rate=null;
 if(priceAmount!==null && targetUnit && factor && areaValue) {
  if (!isRent && ['pricepersqft','persqft','pricepersquarefoot','pricepersquarefeet'].includes(priceKey)) rate=priceAmount*targetFactor;
  else if (!isRent && ['pricepergaj','pricepergaz','pergaj','pergaz','pricepersqyard'].includes(priceKey)) rate=priceAmount*targetFactor/9;
  else if(isRent || priceKey==='totalprice') rate=priceAmount/(areaValue*factor/targetFactor);
 }
 return {propertyType:type,areaValue,areaUnit,areaType:area?.type||null,priceAmount,priceUnit:priceUnit||null,pricePerArea:rate!==null&&Number.isFinite(rate)?Math.round(rate*100)/100:null,pricePerAreaUnit:targetUnit};
}
