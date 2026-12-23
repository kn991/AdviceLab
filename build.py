"""Репликация искусственного прогона + сборка локального HTML."""
import csv
import json
import random
import sys
from pathlib import Path
from engine import DEFAULT, ROOT, new, enroll, answer, report, validate

EX=ROOT/'examples'
WEB=ROOT/'static'


def simulate():
    rng=random.Random(12509)
    p=new('Магазин «Полюс» · учебный прогон', DEFAULT, 2, 5, 45, 2535717)
    for k in range(270):
        exp=k%2
        r=enroll(p,exp)
        g=r['arm']
        ability=rng.uniform(-.045,.045)
        speed=rng.uniform(-3.5,3.5)
        for i in r['order']:
            c=DEFAULT[i]
            delivery=c['queue']=='Доставка'
            y=c['truth']
            initial=y if rng.random() < (.70+.09*exp+ability+.04*delivery) else 1-y
            follow=0
            if g=='B':
                follow=.92 if c['hint']==y else (.84 if delivery else .19)
            if g=='C':
                answer(p,r,'first',initial)
                follow=.82 if c['hint']==y else (.13 if delivery else .085)
            final=c['hint'] if rng.random()<follow else initial
            sec={'A':51,'B':32,'C':41}[g]+rng.uniform(-7,7)+speed-4*exp
            answer(p,r,'final',final,round(sec*1000))
    return validate(p)


def published():
    with (EX/'published.csv').open(encoding='utf-8') as f:
        rows=list(csv.DictReader(f))
    n=sum(int(row['n']) for row in rows)
    a,b=[sum(int(row['n'])*float(row[k]) for row in rows)/n for k in ('before','after')]
    return dict(n=n,before=a,after=b,gain=b-a)


def dump(obj):
    return json.dumps(obj,ensure_ascii=False,separators=(',',':'))


def build(dest):
    p=simulate()
    result=report(p)
    for name,data in [('sample',p),('summary',result),('aggregate',published())]:
        (EX/(name+'.json')).write_text(dump(data)+'\n',encoding='utf-8')
    read=lambda name:(WEB/name).read_text(encoding='utf-8')
    html=read('index.html').replace('<!--css-->','<style>'+read('style.css')+'</style>')
    html=html.replace('<!--app-->','<script>const SERVER=false, SAMPLE='+dump(p)+';\n'+
                      read('logic.js')+'\n'+read('ui.js')+'</script>')
    dest.write_text(html,encoding='utf-8')
    print(json.dumps(result,ensure_ascii=False,indent=2))
    print(published())


if __name__=='__main__':
    build(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'AdviceLab.html')

