import copy
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from engine import DEFAULT, new, answer, enroll, validate, report, perm, ROOT
from app import transaction, Handler
from build import simulate, published


class Workflow(unittest.TestCase):
    def setUp(self):
        self.p=new('Тест',DEFAULT,target=1,seed=45678)

    def test_balance(self):
        for level in (0,1):
            group=[enroll(self.p,level) for _ in range(3)]
            self.assertEqual(sorted(r['arm'] for r in group),list('ABC'))
            for r in group:
                self.assertEqual(sorted(r['order']),list(range(12)))
            self.assertRaises(ValueError,enroll,self.p,level)
        validate(self.p)

    def test_answers(self):
        for _ in range(3):
            r=enroll(self.p,0)
            if r['arm']=='C':
                self.assertRaises(ValueError,answer,self.p,r,'final',1,3000)
                answer(self.p,r,'first',0)
                self.assertRaises(ValueError,answer,self.p,r,'first',1)
            else:
                self.assertRaises(ValueError,answer,self.p,r,'first',0)
            self.assertRaises(ValueError,answer,self.p,r,'final',1,0)
            answer(self.p,r,'final',1,1234)
            answer(self.p,r,'stop')
            self.assertRaises(ValueError,answer,self.p,r,'final',1,3000)
        validate(self.p)
        self.assertTrue(all(q['done']==0 for q in report(self.p)))

    def test_transitions(self):
        for _ in range(3):
            r=enroll(self.p,1)
            for i in r['order']:
                c=DEFAULT[i]
                if r['arm']=='C':
                    answer(self.p,r,'first',1-c['hint'])
                answer(self.p,r,'final',c['hint'],5000)
        validate(self.p)
        for q in report(self.p):
            self.assertEqual([q[k] for k in ('loss','canlose','win','canwin')],[2,2,4,4])
            self.assertIsNone(q['choice'])

    def test_no_variation(self):
        p=new('X',DEFAULT,target=15,seed=2)
        for n in range(90):
            r=enroll(p,n%2)
            for i in r['order']:
                if r['arm']=='C':
                    answer(p,r,'first',DEFAULT[i]['truth'])
                answer(p,r,'final',DEFAULT[i]['truth'],1000)
        self.assertIsNone(report(p)[1]['choice'])

    def test_protocol(self):
        bad=copy.deepcopy(DEFAULT)
        bad[1]['left']=bad[1]['right']
        self.assertRaises(ValueError,new,'x',bad)
        self.assertRaises(ValueError,new,'x',DEFAULT[:3])
        self.assertRaises(ValueError,new,'x',DEFAULT,limit=-1)
        r=enroll(self.p,0)
        r['order'].reverse()
        self.assertRaises(ValueError,validate,self.p)

    def test_reproducible(self):
        p=simulate()
        self.assertEqual(p,json.loads((ROOT/'examples/sample.json').read_text(encoding='utf-8')))
        q=report(p)
        self.assertEqual([r['choice'] for r in q],['B','C'])
        self.assertEqual(q[1]['loss'],14)
        self.assertAlmostEqual(q[1]['rows']['B']['err'],30)
        p['save']=50
        self.assertEqual(report(p)[0]['choice'],'A')
        p['people'][-1]['log'].pop()
        answer(p,p['people'][-1],'stop')
        self.assertIsNone(report(p)[1]['choice'])

    def test_sqlite(self):
        with tempfile.TemporaryDirectory() as tmp:
            db=Path(tmp)/'t.sqlite3'
            self.assertIsNone(transaction(db,dict(op='read'))['p'])
            cmd=dict(op='new',title='т',cases=DEFAULT,limit=2,save=5,target=15)
            v=transaction(db,cmd)
            self.assertEqual(v['rev'],1)
            c=dict(op='enroll',exp=0,id=v['id'],rev=1)
            w=transaction(db,c)
            self.assertRaises(ValueError,transaction,db,c)
            self.assertRaises(ValueError,transaction,db,dict(c,rev=2))
            z=transaction(db,dict(op='stop',id=v['id'],rev=2))
            self.assertTrue(z['p']['people'][0]['stop'])
            self.assertEqual(len(transaction(db,cmd)['names']),2)
            self.assertEqual(transaction(db,dict(op='read',id=1))['p'],z['p'])

    def test_handlers_without_network(self):
        with tempfile.TemporaryDirectory() as tmp:
            h=Handler.__new__(Handler)
            h.server=SimpleNamespace(origin='http://127.0.0.1:8764',db=Path(tmp)/'db')
            received=[]
            h.reply=lambda *x:received.append(x)
            h.path='/'
            h.do_GET()
            self.assertIn('const SERVER=true',received.pop()[1])
            h.path='/action'
            def request(data):
                payload=json.dumps(data).encode()
                h.headers={'Origin':h.server.origin,'Content-Length':len(payload)}
                h.rfile=io.BytesIO(payload)
                h.do_POST()
                code,body=received.pop()
                self.assertEqual(code,200)
                return json.loads(body)
            v=request(dict(op='new',title='1',cases=DEFAULT,target=1,limit=2,save=5))
            def act(op,**fields):
                return request(dict(id=v['id'],rev=v['rev'],op=op,**fields))
            for i in range(6):
                v=act('enroll',exp=i%2)
                for k in v['p']['people'][-1]['order']:
                    if v['p']['people'][-1]['arm']=='C':
                        v=act('first',choice=0)
                    v=act('final',choice=DEFAULT[k]['truth'],ms=6000)
            self.assertEqual(v['report'][0]['n'],2)
            self.assertEqual(v['report'][0]['rows']['A']['err'],0)
            self.assertEqual(v['report'][1]['choice'],None)

    def test_published(self):
        self.assertEqual(published()['n'],7871)
        self.assertAlmostEqual(published()['gain'],6.706111,places=5)


if __name__=='__main__':
    unittest.main()

