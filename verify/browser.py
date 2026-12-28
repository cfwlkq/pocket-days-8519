from pathlib import Path
from playwright.sync_api import sync_playwright
import csv,io,json,sys
from decimal import Decimal
from datetime import date, timedelta
root=Path(__file__).resolve().parents[1]
out=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else None
if out:out.mkdir(parents=True,exist_ok=True)
cases=json.loads((root/'inputs/cases.json').read_text('utf8'))
def run(b,width):
    errs=[];calls=[]
    t=b.new_page(viewport={'width':width,'height':930},locale='zh-CN',timezone_id='America/Los_Angeles' if width==390 else 'Asia/Shanghai',offline=True,accept_downloads=True)
    t.on('pageerror',lambda e:errs.append(str(e)))
    t.on('request',lambda r:calls.append(r.url) if not r.url.startswith(('file:','blob:')) else None)
    t.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    t.set_default_timeout(4000)
    t.goto((root/'reference/index.html').as_uri())
    loc=t.locator
    def text(q):return loc(q).inner_text()
    def click(q):loc(q).click()
    def check():
        assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        assert t.evaluate("""Array.from(document.querySelectorAll('#days button,.amount,.bar,.summary,.card,.numbers')).every(x=>!x.offsetWidth||x.scrollWidth<=x.clientWidth+1)"""),(width,t.evaluate("""Array.from(document.querySelectorAll('#days button,.amount,.bar,.summary,.card,.numbers')).filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>[x.className,x.scrollWidth,x.clientWidth])""")[:3])
        assert not errs and not calls,(errs,calls)
    def setcase(n):
        for k in ('goal','saved','begin','end'):loc('#'+k).fill(cases[n][k])
        click('form .primary')
        if loc('dialog').is_visible():click('#accept')
        check()
    def export():
        with t.expect_download() as res:click('#download')
        raw=res.value.path().read_bytes()
        assert raw.startswith(b'\xef\xbb\xbf')
        values=list(csv.reader(io.StringIO(raw.decode('utf-8-sig'))))
        for col in (1,2,3):assert sum(Decimal(r[col]) for r in values[1:-1])==Decimal(values[-1][col])
        return values
    assert '1,800.00' in text('#remain') and text('#percent')=='40%'
    check()
    if out and width in (390,1350):
        t.screenshot(path=str(out/f'首页{width}.png'),full_page=True)
    click('#gridView')
    assert loc('#days button').count()==12
    assert loc('#prev').is_disabled() and not loc('[data-date="2028-02-17"]').count()
    assert loc('[data-date="2028-02-29"]').evaluate("x=>Array.from(x.parentNode.children).indexOf(x)%7===1")
    click('[data-date="2028-02-29"]')
    click('#next')
    assert loc('#days button').count()==3
    click('[data-date="2028-03-01"]')
    assert '1,560.00' in text('#remain') and text('#percent')=='48%' and loc('#next').is_disabled()
    if width in (390,1350):
        assert export()[-1][1:]==['1800.00','240.00','1560.00','2/15 天']
    click('#prev')
    assert loc('[data-date="2028-02-29"]').get_attribute('aria-pressed')=='true'
    click('#leap');assert loc('dialog').is_visible()
    t.keyboard.press('Escape');loc('dialog').wait_for(state='hidden')
    assert '1,560.00' in text('#remain')
    click('#leap');click('#accept')
    day='[data-date="2028-02-27"]'
    assert loc('#days button').count()==3
    click(day);assert '66.66' in text('#remain') and '已存' in text(day)
    check()
    if width in (390,1350):
        assert export()==list(csv.reader(io.StringIO((root/'inputs/leap-first.csv').read_text('utf-8-sig'))))
        loc(day).focus();t.keyboard.press('Tab');t.keyboard.press('Shift+Tab')
        assert loc(day).evaluate("x=>x===document.activeElement && getComputedStyle(x).outlineStyle==='solid'")
        t.keyboard.press('Space')
        assert '100.00' in text('#remain')
        t.keyboard.press('Enter')
        assert '66.66' in text('#remain')
        for key,bad in [('goal',''),('goal','0.001'),('goal','1e3'),('goal','1000000'),('goal','-1'),('end','2028-02-26'),('end','2028-03-29'),('begin','')]:
            loc('#'+key).fill(bad)
            assert loc('#error').is_visible() and not loc('#result').is_visible() and loc('#download').is_disabled()
            click('#revert');assert '66.66' in text('#remain')
        loc('#saved').fill('20');click('form .primary');click('#cancel')
        assert '66.66' in text('#remain') and loc('#saved').input_value()=='0.00'
        for q in ('#reset','#clear'):
            click(q);click('#cancel')
            assert '66.66' in text('#remain')
        loc('#saved').fill('20');click('form .primary');click('#accept')
        assert '80.00' in text('#remain') and loc('#clear').is_disabled()
        click('#leap');click(day)
        loc('#saved').fill('20');click('form .primary');t.keyboard.press('Escape')
        assert '66.66' in text('#remain') and loc('#saved').input_value()=='0.00'
        click('#clear');click('#accept');assert '100.00' in text('#remain')
        setcase(2);assert '达成' in text('#caption') and text('#percent')=='100%'
        setcase(3);click('#listView');assert loc('#days button').count()==4
        assert export()[-1][1:4]==['0.02','0.00','0.02']
        click('[data-date="2028-01-30"]');click('[data-date="2028-01-31"]')
        assert text('#percent')=='100%' and '2 / 4' in text('#breakdown')
        setcase(7);click('#gridView');click('#next');assert loc('#days button').count()==28
        click('#next');assert loc('#days button').count()==2
        for i,case in enumerate(cases):
            setcase(i)
            data=export()
            expected=case['expectedCents']
            assert len(data)==len(expected)+2
            for idx,value in enumerate(expected):
                row=data[idx+1]
                assert row[0]==(date.fromisoformat(case['begin'])+timedelta(days=idx)).isoformat()
                assert Decimal(row[1])*100==value and row[1]==row[3] and row[2]=='0.00'
            assert f"{sum(expected)/100:,.2f}" in text('#remain')
            if i in (2,6):
                balance=text('#balance')
                assert text('#percent')=='100%'
                click('#days button >> nth=0')
                assert text('#balance')==balance
        print('PASS 8 exports, date sequence, totals, leap CSV, undo, keyboard, focus, invalidation and dialogs at',width)
        click('#reset');click('#gridView')
        for n in (18,19,22,23,24):click(f'[data-date="2028-02-{n}"]')
        if width==390:click('#listView')
        if out:t.screenshot(path=str(out/f'打卡{width}.png'),full_page=True)
        t.reload()
        assert '1,800.00' in text('#remain') and loc('#clear').is_disabled()
    setcase(4);click('#gridView');check()
    click('#days button');check()
    click('#listView');check()
    assert '999,999.99' in text('#balance')
    check()
    t.close();print('PASS',width,'px; page errors 0, remote requests 0',flush=True)
with sync_playwright() as w:
    b=w.chromium.launch()
    print('Chromium',b.version)
    for width in (1350,390,320,360,375,380,414,720,721,768,1011,1100,1161,1200,1440):run(b,width)
    b.close()

