// node --test testes/partilha.mjs — repartir um total por parcelas, horas × débito, e as linhas do modelo DGAV. Sem navegador.
import test from 'node:test';import assert from 'node:assert/strict';
import {contaRega,dividir,parcsDe,parteDe} from '../js/partilha.js';import {bbch,linhaDgav,livroDgav} from '../js/dgav.js';
const A={a:1,b:2,c:0.46},ar=i=>A[i];
test('as partes somam sempre o total; sem área não se inventa',()=>{
 for(const t of [100,20000,7,0.05]){const r=dividir(t,['a','b','c'],ar);assert.ok(Math.abs(r.reduce((x,y)=>x+y,0)-t)<1e-9,String(r))}
 assert.equal(dividir(100,['a','z'],ar),null);assert.deepEqual(dividir(100,['z'],ar),[100]);
 assert.equal(parteDe({parcelas:['a','b'],horas:9},'horas','b',ar),6);assert.equal(parteDe({parcelas:['a','z'],horas:9},'horas','a',ar),null);assert.equal(parteDe({parcela:'a',horas:0},'horas','a',ar),0);
 assert.deepEqual(parcsDe({parcela:'a'}),['a']);assert.deepEqual(contaRega(3,20,1),{m3:60,mm:6});assert.deepEqual(contaRega(3,20,0),{m3:60,mm:null});assert.equal(contaRega(3,null,1),null)});
test('modelo DGAV: nada impede de exportar, e o que falta é dito',()=>{
 assert.equal(bbch('F2 – Plena floração (65)'),'65');const l=linhaDgav({});assert.equal(l.c.length,13);assert.ok(l.falta.includes('n.º de autorização do produto')&&l.falta.includes('hora de início'));
 const r=livroDgav([{nome:'<A & B>\u0001'}],{nome:'E',hoje:'2027-01-01'});assert.equal(r.n,1);assert.equal(r.falta.length,1);assert.equal(String.fromCharCode(...r.bytes.slice(0,2)),'PK');assert.match(new TextDecoder().decode(r.bytes),/&lt;A &amp; B&gt;</)});
