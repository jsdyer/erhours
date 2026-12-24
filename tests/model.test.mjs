import test from 'node:test'
import assert from 'node:assert/strict'
import {overlaps,bcEdition,byYear,csv} from '../web/model.mjs'
test('local weekend, overnight and duplicate ranges at the same site',()=>{
 const windows=[['2026-07-03T21:30','2026-07-04T01:00'],['2026-07-04T00:00','2026-07-04T02:00']]
 assert.deepEqual(overlaps([{site:'A',windows},{site:'A',windows}]),{hours:4.5,overnight:4,weekend:2})
 assert.equal(overlaps([{site:'A',windows},{site:'B',windows}]).hours,9)
})
test('amendments preserve earlier captures and cancellations exclude hours',()=>{
 const a={site:'A',url:'one',captured:'1',issued:'2026-07-03',windows:[['2026-07-03T21:30','2026-07-04T01:00']]}
 const rows=[a,{...a,kind:'Reopening',url:'two',captured:'2'}]
 assert.equal(overlaps(bcEdition(rows,'1')).hours,3.5)
 assert.equal(overlaps(bcEdition(rows,'2')).hours,0)
})
test('new facilities and missing years',()=>{
 const rows=[{site:'New',year:'2018-19',total:1},{site:'New',year:'2020-21',total:14}]
 assert.equal(byYear(rows,'New','2020-21','total').diff,null)
 assert.equal(csv(rows,['site']).split('\n').length,3)
})
