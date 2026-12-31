import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {publicURL,download} from '../scripts/syllabus-url.mjs';
import {outlineFromText,extract} from '../src/syllabus-import.mjs';

test('university module paragraphs omit metadata, outcomes and book lists',()=>{
 const modules=outlineFromText('Course Code: C1\nPrerequisites\nCourse Content\nModule-1: Basics\nArrays, Linked lists, Trees\nModule II: Runtime\n• Search (30 min)\n• Sorting (2 hours)\nCourse Learning Outcomes\nExample outcome\nList of Text Books\nBook');
 assert.deepEqual(modules.map(m=>m.name),['Module-1: Basics','Module II: Runtime']);
 assert.deepEqual(modules[0].topics.map(t=>t[1]),['Arrays','Linked lists','Trees']);
 assert.deepEqual(modules[1].topics.map(t=>t.slice(1)),[['Search',30],['Sorting',120]]);
});
test('preserves formatted text, recognizes simple lists and rejects empty sources',async()=>{
 assert.equal(outlineFromText('Physics | Heat | 50')[0].topics[0][2],50);
 assert.deepEqual(outlineFromText('1. Pressure\n2. Velocity')[0].topics.map(t=>t[1]),['Pressure','Velocity']);
 assert.throws(()=>outlineFromText('  '),/searchable PDF/);
 await assert.rejects(extract(new Uint8Array(2),'application/msword'),/docx/);
});
test('URL import accepts public HTTPS only and checks each destination',async()=>{
 for(const u of ['file:///x','https://127.0.0.1','http://college.example','https://a:b@college.example/','https://college.example:8080/'])assert.throws(()=>publicURL(u));
 const lookup=async host=>[{address:host==='college.example'?'93.184.216.34':'192.168.1.1'}];
 const response=(statusCode,headers,content='')=>Object.assign(Readable.from([Buffer.from(content)]),{statusCode,headers});
 const page=await download('https://college.example/course',lookup,async(url,address)=>{
  assert.equal(address,'93.184.216.34');
  return response(200,{'content-type':'text/html; charset=utf-8'},'module');
 });
 assert.equal(page.mime,'text/html');
 assert.equal(page.data.toString(),'module');
 let calls=0;
 await assert.rejects(download('https://college.example',lookup,async()=>{
  calls++;return response(302,{location:'https://internal.example/course'});
 }),/public syllabus/);
 assert.equal(calls,1);
 await assert.rejects(download('https://college.example',lookup,async()=>response(200,{'content-type':'application/pdf','content-length':'9999999'})),/8 MB/);
});
