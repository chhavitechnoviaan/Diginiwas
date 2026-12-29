import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
test('property notification SSR: complete gallery, price, location, area, nonproperty and historical fallback',async()=>{
 const server=await createServer({server:{middlewareMode:true},appType:'custom'});
 try{
  const {PropertyCard}=await server.ssrLoadModule('/src/pages/Admin/Notifications.jsx');
  const render=data=>renderToStaticMarkup(React.createElement(PropertyCard,{item:{data},onView:()=>{}}));
  const property={_id:'abcdef123456abcdef123456',title:'Premium plot',propertyId:'DWRS-1',listingType:'Sell',propertyType:'Plot',price:{amount:1500000},location:{city:'Indore',locality:'Chandra Nagar'},areaDetails:[{value:1500,unit:'Sq. Yard'}],media:{images:Array.from({length:6},(_,i)=>({url:'https://example.com/'+i+'.jpg'})),videos:[{url:'https://example.com/tour.mp4'}]}};
  const html=render({propertyDetails:property});
  for(const value of ['Premium plot','DWRS-1','Indore','Chandra Nagar','₹15,00,000','1,500 Sq. Yard','View property','Show property photo 6','1 video'])assert.ok(html.includes(value),value);
  assert.equal(render({}), '');
  const historic=render({propertyDetails:{...property,snapshotOnly:true,media:{images:[]}}});
  assert.match(historic,/Historical snapshot/);assert.ok(!historic.includes('View property'));
 }finally{await server.close();}
});
