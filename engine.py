"""Протокол эксперимента и расчёт отчёта. Только стандартная библиотека."""
import json
import math
import secrets
from pathlib import Path
from statistics import mean, stdev

ROOT = Path(__file__).resolve().parent
DEFAULT = json.loads((ROOT / 'examples/cases.json').read_text(encoding='utf-8'))
ARMS = 'ABC'


def check(ok, msg='Неверный формат данных'):
    if not ok:
        raise ValueError(msg)


def validate_cases(cases):
    check(isinstance(cases, list) and 4 <= len(cases) <= 60, 'Нужно от 4 до 60 заданий')
    seen, groups = set(), {}
    for item in cases:
        check(isinstance(item, dict) and set(item) == set(DEFAULT[0]), 'Проверьте поля по шаблону')
        for key, value in item.items():
            if key in ('truth','hint'):
                check(type(value) is int and value in (0,1), 'Номер варианта равен 0 или 1')
            else:
                check(isinstance(value, str) and value.strip() == value and 0 < len(value) <=
                      (45 if key == 'queue' else 110 if key in ('left','right') else 800),
                      'Пустое поле, лишние пробелы или превышена длина')
        check(item['left'] != item['right'], 'Варианты должны различаться')
        pair = item['message'], item['detail']
        check(pair not in seen, 'Повтор задания')
        seen.add(pair)
        groups.setdefault(item['queue'], set()).add(item['truth'] == item['hint'])
    check(len(groups)<=2 and all(len(b)==2 for b in groups.values()),
          'Нужна одна или две очереди с верными и ошибочными советами в каждой')


def new(title, cases, limit=2, save=5, target=30, seed=None):
    validate_cases(cases)
    check(isinstance(title, str) and 1 <= len(title.strip()) <= 80, 'Дайте пилоту короткое название')
    check(all(type(n) in (int,float) and 0 <= n <= top for n,top in [(limit,30),(save,300)]))
    check(type(target) is int and 1 <= target <= 500)
    if seed is None:
        seed = secrets.randbelow(2147483646)+1
    check(type(seed) is int and 1 <= seed < 2147483647)
    return dict(title=title.strip(), cases=cases, limit=limit, save=save, target=target, seed=seed, people=[])


def perm(items, seed):
    """Воспроизводимая перестановка Фишера–Йетса. Одинакова в обеих версиях."""
    result = list(items)
    state = seed % 2147483646 + 1
    for i in range(len(result)-1,0,-1):
        state = (state*48271) % 2147483647
        j = int((state/2147483647)*(i+1))
        result[i], result[j] = result[j], result[i]
    return result


def enroll(p, exp):
    check(type(exp) is int and exp in (0,1))
    n = sum(r['exp']==exp for r in p['people'])
    check(n < 3*p['target'], 'В этой группе опыта набор закончен')
    block = 2*(n//3)+exp
    s = p['seed']
    arm = perm(ARMS,s+block*104729)[n%3]
    order = perm(range(len(p['cases'])),s+100000000+exp*10000000+n*8191)
    row = dict(exp=exp, block=block, arm=arm, order=order, log=[], first=None, stop=False)
    p['people'].append(row)
    return row


def answer(p, r, action, choice=None, ms=None):
    check(not r['stop'] and len(r['log']) < len(r['order']), 'Сессия закрыта')
    if action=='stop':
        r['stop']=True
        return
    check(type(choice) is int and choice in (0,1), 'Выберите действие')
    if action=='first':
        check(r['arm']=='C' and r['first'] is None, 'Первый выбор уже зафиксирован')
        r['first']=choice
        return
    check(action=='final' and (r['arm']!='C' or r['first'] is not None), 'Сначала дайте свой ответ')
    check(type(ms) is int and 1 <= ms <= 86400000, 'Время вне диапазона')
    r['log'].append([r['first'],choice,ms])
    r['first']=None


def validate(p):
    check(isinstance(p,dict))
    ref=new(p['title'],p['cases'],p['limit'],p['save'],p['target'],p['seed'])
    check(isinstance(p['people'],list) and len(p['people'])<=6*p['target'])
    for row in p['people']:
        r=enroll(ref,row['exp'])
        for first,final,ms in row['log']:
            if first is not None:
                answer(ref,r,'first',first)
            answer(ref,r,'final',final,ms)
        if row['first'] is not None:
            answer(ref,r,'first',row['first'])
        if row['stop']:
            answer(ref,r,'stop')
        check(r==row,'Назначение группы, порядок или ответы изменены')
    check(p==ref)
    return p


def summary(p, queue):
    """Один вклад на человека. Контрасты внутри троек одного уровня опыта."""
    cases=p['cases']
    blocks={}
    loss=canlose=win=canwin=done=0
    data={g:[] for g in ARMS}
    for r in p['people']:
        if len(r['log'])!=len(cases):
            continue
        done+=1
        mistakes,seconds=[],[]
        for i,(first,final,ms) in zip(r['order'],r['log']):
            c=cases[i]
            if c['queue']!=queue:
                continue
            truth,hint=c['truth'],c['hint']
            mistakes.append(100*int(final!=truth))
            seconds.append(ms/1000)
            if first==truth and hint!=truth:
                canlose+=1
                loss+=int(final==hint)
            if first is not None and first!=truth and hint==truth:
                canwin+=1
                win+=int(final==truth)
        pair=(mean(mistakes),mean(seconds))
        data[r['arm']].append(pair)
        blocks.setdefault(r['block'],{})[r['arm']]=pair
    full=[b for b in blocks.values() if len(b)==3]
    n=len(full)
    ready=(n>=30 and n==2*p['target'] and done==len(p['people']))
    rows={}
    for g,v in data.items():
        row=dict(n=len(v),err=mean(x[0] for x in v) if v else None,
                 sec=mean(x[1] for x in v) if v else None)
        if g!='A':
            delta=[b[g][0]-b['A'][0] for b in full]
            saved=[b['A'][1]-b[g][1] for b in full]
            hi=lo=None
            if n>=2:
                hi=mean(delta)+3*stdev(delta)/math.sqrt(n)
                lo=mean(saved)-3*stdev(saved)/math.sqrt(n)
            ok=ready and stdev(delta)>1e-9 and stdev(saved)>1e-9
            row.update(hi=hi,lo=lo,ok=ok,passed=bool(ok and hi<=p['limit'] and lo>=p['save']))
        rows[g]=row
    qualified=[g for g in 'BC' if rows[g]['passed']]
    choice=max(qualified,key=lambda g:rows[g]['lo']) if qualified else (
        'A' if all(rows[g]['ok'] for g in 'BC') else None)
    return dict(queue=queue,done=done,n=n,rows=rows,loss=loss,canlose=canlose,
                win=win,canwin=canwin,choice=choice)


def report(p):
    return [summary(p,q) for q in dict.fromkeys(c['queue'] for c in p['cases'])]


if __name__=='__main__':
    import sys
    data=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8-sig'))
    print(json.dumps(report(validate(data)),ensure_ascii=False,indent=2))

