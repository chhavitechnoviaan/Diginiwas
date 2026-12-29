import assert from "node:assert/strict";
import test, { before, after } from "node:test";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";

let server, PropertyPreview;
before(async () => {
  server = await createServer({server:{middlewareMode:true,watch:null}, appType:"custom"});
  ({PropertyPreview} = await server.ssrLoadModule("/src/pages/Admin/Property/PropertyManagement.jsx"));
});
after(async () => { await server?.close(); });

const render = (property) => renderToStaticMarkup(React.createElement(MemoryRouter, null,
  React.createElement(PropertyPreview, {open:true, property, onClose:()=>{}})));
const labels = (html) => Array.from(html.matchAll(/<p class="text-\[10px\] font-bold uppercase tracking-\[0\.12em\] text-\[#8197A2\]">([^<]+)<\/p>/g), (match)=>match[1]);
for (const buildingType of ["Residential","Commercial"]) {
  test(`${buildingType} sale: absent fields are removed and populated price and area remain`, () => {
    const html = render({title:"Plot example", status:"Draft", buildingType, propertyType:"Plot", transactionType:"Sale",
       price:9999998, pricePerSqft:100/9, bookingAmount:null, maintenance:"", negotiable:false,
       areaDetails:[{type:"Plot Area",value:10000,unit:"Sq. Ft."}], availability:{availableFrom:"Immediately"}, location:{city:"Indore"},
       specifications:{connectingRoadWidth:{value:30,unit:"Feet"}, keepUnitNoPrivate:true}});
    const names=labels(html);
    for (const absent of ["Booking Amount","Maintenance","BHK","Bedrooms","Connecting Road Width","Property Size","Latitude","Longitude","Full Address"]) assert.ok(!names.includes(absent), absent);
    for (const present of ["Total Price","Price Per Gaj (Gaj)","Negotiable","Plot Area","Availability","City"]) assert.ok(names.includes(present),present);
    assert.match(html,/₹99,99,998/);
    assert.match(html,/>No<\/p>/);
    assert.doesNotMatch(html,/Location map not available|No amenities added|No tags added|>—<\/p>/);
    if (buildingType==="Commercial") assert.ok(!names.includes("Rent Amount"));
  });
  test(`${buildingType} rental: zero fields hidden, false values, nested pricing and map preserved`, () => {
    const html=render({title:"Rent example",status:"Live",buildingType,propertyType:"Office",transactionType:"Rent",
      rent:{amount:15000,frequency:"Per Month",negotiable:false},maintenance:{amount:0},securityDeposit:{amount:0,type:"Zero Deposit"},
      furnishing:{status:"Furnished"}, specifications:{bathrooms:0,balconies:"0.00",coveredParking:0,openParking:"0",propertyFloor:0,powerBackup:false,liftAvailable:false},
      location:{latitude:0,longitude:75.5}, areaDetails:[{type:"Carpet Area",value:450,unit:"Sq. Ft."}]});
    const names=labels(html);
    for(const present of ["Rent Amount","Negotiable","Power Backup","Lift Available","Furnishing","Longitude"]) assert.ok(names.includes(present),present);
    assert.match(html,/₹15,000/); assert.doesNotMatch(html,/₹0(?:<|[ .])/); assert.match(html,/>No<\/p>/); assert.match(html,/Furnished/); assert.match(html,/maps\.google\.com\/maps\?q=0,75\.5/);
    for (const absent of ["Booking Amount","Maintenance","Security Deposit","Bathrooms","Balconies","Parking","Covered Parking","Open Parking","Floor No.","Latitude"]) assert.ok(!names.includes(absent),absent);
  });
}
test("entire empty sections disappear",()=>{
  const html=render({title:"Minimal",status:"Draft"});
  assert.doesNotMatch(html,/Pricing &amp; Commercial Details|Area, BHK &amp; Availability|Location Details|Property Specifications|Amenities &amp; Property Tags|Property Creator|Location map not available/);
});
test("populated booking amount and maintenance are retained",()=>{
  const html=render({title:"Sale",status:"Live",transactionType:"Sale",price:100000,bookingAmount:5000,maintenance:2500});
  assert.ok(labels(html).includes("Booking Amount")); assert.ok(labels(html).includes("Maintenance"));
  assert.match(html,/₹5,000/);assert.match(html,/₹2,500/);
});

test("zero-only specification and area sections hide; non-zero detail cards remain", () => {
  const html=render({title:"Plot",status:"Live",transactionType:"Sale",propertyType:"Plot",
    price:100000,bookingAmount:"0",maintenance:0,propertySize:0,carpetArea:"0.00",
    areaDetails:[{type:"Plot Area",value:0,unit:"Sq. Ft."}],
    specifications:{bathrooms:"0",balconies:0,coveredParking:0,openParking:0,propertyFloor:0,totalFloorCount:0,connectingRoadWidth:{value:0,unit:"Feet"}}});
  assert.doesNotMatch(html,/Property Specifications|Amenities &amp; Property Tags|Area, BHK &amp; Availability|>0<\/p>|₹0<\/p>/);
  assert.ok(!labels(html).includes("Booking Amount"));
  assert.ok(!labels(html).includes("Maintenance"));
  assert.match(html,/₹1,00,000/);
});
test("nonzero counts, unit-bearing values, and boolean No survive", () => {
  const html=render({title:"Home",status:"Live",propertyType:"Apartment",transactionType:"Sale",price:100000,
    specifications:{bathrooms:2,balconies:"1",coveredParking:1,openParking:0,propertyFloor:3,totalFloorCount:5,facing:"West",powerBackup:false,liftAvailable:false,connectingRoadWidth:{value:1000,unit:"Feet"}}});
  for (const label of ["Bathrooms","Balconies","Parking","Covered Parking","Floor No.","Total Floors","Facing","Power Backup","Lift Available","Connecting Road Width"]) assert.ok(labels(html).includes(label),label);
  assert.ok(!labels(html).includes("Open Parking"));
  assert.match(html,/1000 Feet/);
  assert.match(html,/>No<\/p>/);
});
