import test from 'node:test';
import assert from 'node:assert/strict';
import { savedPropertyMediaAndNumbers as snapshot } from '../utils/savedPropertySnapshot.js';
test('nested sale price and media with empty legacy images', () => {
  assert.deepEqual(snapshot({price:{amount:12550000},images:[],media:{images:[{url:'https://example.com/image.jpg'}]},areaDetails:[{value:90}]}), {price:12550000,image:'https://example.com/image.jpg',propertySize:90});
});
test('legacy numeric fields and image ordering', () => {
  assert.deepEqual(snapshot({price:500,propertySize:100,carpetArea:80,images:[{url:'legacy'}],media:{images:['nested']}}),{price:500,image:'legacy',propertySize:100});
});
test('rental amount and displayed area', () => {
  assert.deepEqual(snapshot({rent:{amount:'25000'},areaDetails:[{value:90},{value:'120',display:true}]}),{price:25000,image:'',propertySize:120});
});
test('invalid numbers and missing values', () => {
  for (const value of [NaN,Infinity,-1,'bad','',null,{},true]) assert.deepEqual(snapshot({price:value,propertySize:value}),{price:0,image:'',propertySize:0});
});
test('invalid primary area falls back to valid legacy area', () => {
  assert.equal(snapshot({propertySize:'bad',carpetArea:'80'}).propertySize,80);
});
test('zero price is preserved and zero size falls back', () => {
  assert.deepEqual(snapshot({price:0,rent:{amount:500},propertySize:0,superBuiltupArea:120}),{price:0,image:'',propertySize:120});
});
