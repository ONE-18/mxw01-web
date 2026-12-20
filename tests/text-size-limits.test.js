import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutRichText} from '../web/rich-layout.js';
test('oversize single grapheme fails clearly instead of silently dropping ink',()=>{
 assert.throws(()=>layoutRichText([{kind:'p',runs:[{text:'W'}]}],{size:96,family:'serif',width:384,measure:()=>({width:400,actualBoundingBoxRight:400})}),/glifo.*ancho|ancho.*glifo/);
});
