import test from 'node:test';
import assert from 'node:assert/strict';
import {B1103_PHOTO_DRAFT} from '../src/b1103-photo-draft.mjs';
import {B1103_PROVISIONAL_GROUPS} from '../src/b1103-provisional.mjs';
import {B1103_LEFT_GROUPS,B1103_GROUPED_PHOTO_PREVIEW} from '../src/b1103-photo-grouping-preview.mjs';

test('local B1103 review combines the requested points without dropping any original point',()=>{
 assert.deepEqual(B1103_LEFT_GROUPS,[[1],[2],[3],[4],[5],[6],[7,8,12,13],[9,10],[11,14],[15,16],[17],[18]]);
 assert.deepEqual(B1103_LEFT_GROUPS.flat().sort((a,b)=>a-b),Array.from({length:18},(_,i)=>i+1));
 const left=B1103_GROUPED_PHOTO_PREVIEW.at(-1);
 assert.deepEqual(left.points.map(p=>p[0]),Array.from({length:12},(_,i)=>i+1));
 assert.deepEqual(left.points.slice(2,6).map(p=>p[1]),[55,67,78,90]);
 assert.equal(B1103_PHOTO_DRAFT.at(-1).points.length,18);
 assert.equal(B1103_PROVISIONAL_GROUPS.length,31);
 for(let i=0;i<3;i++)assert.equal(B1103_GROUPED_PHOTO_PREVIEW[i].points,B1103_PHOTO_DRAFT[i].points);
});

test('local material labels and aligned cabinet markers preserve operational v1',()=>{
 const [door,rear,chair,cabinet]=B1103_GROUPED_PHOTO_PREVIEW;
 assert.equal(door.title,'Puerta corredera exterior');
 assert.deepEqual(door.previewItems[2],['Botellas de oxígeno de 5 l · 2 unidades','Botellas de oxígeno de 10 l · 2 unidades']);
 assert.deepEqual(rear.previewItems,{1:['Tablero espinal · 1 unidad'],2:['Rampa de asistencia']});
 assert.deepEqual(chair.previewItems[1],['Silla + cargador · 1 unidad']);
 assert.deepEqual(cabinet.points[0],[1,50,14]);
 assert.deepEqual(cabinet.points.filter(p=>[2,3,5].includes(p[0])).map(p=>p[1]),[74,74,74]);
 const [p2,p3,p5]=[2,3,5].map(id=>cabinet.points.find(p=>p[0]===id));
 assert.ok(Math.abs((p3[2]-p2[2])-(p5[2]-p3[2]))<0.00001);
 assert.equal(B1103_PHOTO_DRAFT[0].title,'Lateral izquierdo exterior');
 assert.ok(B1103_PHOTO_DRAFT.every(z=>!z.previewItems));
 assert.equal(B1103_PROVISIONAL_GROUPS.length,31);
});
