"""Локальный сервер для одного рабочего места. Python 3.8+, без установки пакетов."""
import argparse
import json
import sqlite3
import threading
import webbrowser
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from engine import ROOT, answer, check, enroll, new, report

STATIC=ROOT/'static'


def dispatch(p, cmd):
    op=cmd['op']
    if op=='new':
        return new(cmd['title'],cmd['cases'],cmd['limit'],cmd['save'],cmd['target'])
    check(p is not None)
    active=p['people'][-1] if p['people'] else None
    if active and (active['stop'] or len(active['log'])==len(p['cases'])):
        active=None
    if op=='enroll':
        check(active is None, 'Сначала завершите предыдущую сессию')
        enroll(p,cmd['exp'])
    else:
        check(active is not None,'Нет активной сессии')
        answer(p,active,op,cmd.get('choice'),cmd.get('ms'))
    return p


def transaction(db,cmd):
    """Снимки независимых пилотов. Обновление только для ожидаемой версии."""
    with closing(sqlite3.connect(str(db),timeout=5)) as con, con:
        con.execute('CREATE TABLE IF NOT EXISTS pilots(id INTEGER PRIMARY KEY, rev INTEGER, data TEXT)')
        con.execute('BEGIN IMMEDIATE')
        idx=cmd.get('id')
        if cmd['op']=='new':
            p=dispatch(None,cmd)
            idx=con.execute('INSERT INTO pilots(rev,data) VALUES(1,?)',(json.dumps(p),)).lastrowid
            rev=1
        else:
            query='SELECT id,rev,data FROM pilots '
            row=(con.execute(query+'ORDER BY id DESC LIMIT 1') if idx is None else
                 con.execute(query+'WHERE id=?',(idx,))).fetchone()
            idx,rev,p=(row[0],row[1],json.loads(row[2])) if row else (None,0,None)
            if cmd['op']!='read':
                check(cmd.get('rev')==rev,'Пилот изменён. Обновите страницу.')
                p=dispatch(p,cmd)
                rev+=1
                con.execute('UPDATE pilots SET rev=?,data=? WHERE id=?',(rev,json.dumps(p),idx))
        names=[[i,json.loads(s)['title']] for i,s in con.execute('SELECT id,data FROM pilots ORDER BY id DESC')]
        return dict(id=idx,rev=rev,p=p,names=names,report=report(p) if p else [])


def page():
    get=lambda f:(STATIC/f).read_text(encoding='utf-8')
    sample=(ROOT/'examples/sample.json').read_text(encoding='utf-8')
    return get('index.html').replace('<!--css-->','<style>'+get('style.css')+'</style>').replace(
        '<!--app-->','<script>const SERVER=true, SAMPLE='+sample+';\n'+get('logic.js')+'\n'+get('ui.js')+'</script>')


class Handler(BaseHTTPRequestHandler):
    def reply(self,status,body,mime='application/json'):
        data=body.encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path!='/':
            return self.reply(404,'{}')
        self.reply(200,page(),'text/html')

    def do_POST(self):
        if self.path!='/action' or self.headers.get('Origin')!=self.server.origin:
            return self.reply(403,'{}')
        try:
            n=int(self.headers.get('Content-Length',0))
            check(0<n<2000000)
            cmd=json.loads(self.rfile.read(n))
            check(isinstance(cmd,dict))
            self.reply(200,json.dumps(transaction(self.server.db,cmd)))
        except (ValueError,KeyError,IndexError,TypeError,OverflowError,sqlite3.Error) as exc:
            self.reply(400,json.dumps(dict(error=str(exc) if type(exc)==ValueError else 'Не удалось сохранить действие')))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8764)
    parser.add_argument('--db',type=Path,default=ROOT/'pilots.sqlite3')
    parser.add_argument('--no-browser',action='store_true')
    args=parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1',args.port),Handler) as server:
        server.db=args.db
        server.origin='http://127.0.0.1:'+str(server.server_port)
        print(server.origin,flush=True)
        if not args.no_browser:
            threading.Timer(.45,lambda:webbrowser.open(server.origin)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

