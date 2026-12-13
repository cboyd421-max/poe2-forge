'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const {parseLuaTable} = require('../tools/lua-data-table.cjs');
test('Generated Lua metadata preserves numbered keys, strings, flags and nested rectangles', () => {
  const data = parseLuaTable('return { classes={ [1]={name="Shadow",active=true} }, ["skills.webp"]={ icon={x=0,y=49,w=68,h=69} }, text="A\\n\\\"B\\\"", amount=-1.25e2 }');
  assert.equal(data.classes[1].name, 'Shadow'); assert.equal(data.classes[1].active, true);
  assert.equal(data['skills.webp'].icon.y, 49); assert.equal(data.text, 'A\n"B"'); assert.equal(data.amount, -125);
});
test('Only literal generated tables are accepted; expressions and trailing code never execute', () => {
  for (const text of ['return os.execute("x")','return {x=function() end}','return {x=1+1}','return {}; print("x")','return {x="a".."b"}','return {x=1,x=2}','return {x="\\z"}','return {x={'.repeat(40)]) assert.throws(() => parseLuaTable(text), /Invalid Lua data/);
});
test('Prototype-like source keys remain inert data', () => {
  const data = parseLuaTable('return { ["__proto__"]={polluted=true}, constructor="text" }');
  assert.equal(Object.getPrototypeOf(data), null); assert.equal(data.__proto__.polluted, true); assert.equal({}.polluted, undefined);
});
