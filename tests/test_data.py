import unittest
from scripts.refresh import annual, sha_dt, bc_times, append, DATA
import json

class Data(unittest.TestCase):
    def test_integrity(self):
        d=json.loads((DATA/'archive.json').read_text())
        rows=annual(json.dumps(d['ns'][-1]['records']))
        self.assertTrue(any(r['site']=='Digby General Hospital' for r in rows))
        self.assertTrue(d['bc'] and d['sk'])
        self.assertEqual(sha_dt('December 23, 2026 - 4:00 p.m.'),'2026-12-23T16:00')

    def test_windows(self):
        self.assertEqual(bc_times('Unavailable from 6 p.m. Dec. 20, 2026 to 7 a.m. on Dec. 21, 2026.','2026-12-20'),[['2026-12-20T18:00','2026-12-21T07:00']])
        self.assertEqual(bc_times('Unavailable immediately until 9 am','2026-12-20'),[])
        self.assertEqual(bc_times('Unavailable from 10 pm to 1 am Dec. 21','2026-12-20'),[])

    def test_archive(self):
        d=[]
        self.assertTrue(append(d,{'edition':1},'first'))
        self.assertFalse(append(d,{'edition':1},'second'))
        self.assertTrue(append(d,{'edition':2},'third'))
        self.assertEqual(d[0]['captured'],'first')
