import os
import asyncio, json, datetime
from playwright.async_api import async_playwright
URL='file:///home/claude/test/app-local/index.html'
errors=[]
async def pick_ferry(page, i, side, force_other=False):
    sel = f'#f_form_vehicles_{i}_{side}FerryId'
    vals = await page.eval_on_selector_all(f'{sel} option', 'os=>os.map(o=>o.value)')
    real = [v for v in vals if v not in ('', 'other')]
    if real and not force_other:
        await page.select_option(sel, real[0]); return real[0]
    await page.select_option(sel, 'other')
    await page.fill(f'#f_form_vehicles_{i}_{side}Route', 'Κυλλήνη → Πόρος (χειροκίνητα)')
    await page.fill(f'#f_form_vehicles_{i}_{side}Time', '08:00' if side == 'arr' else '18:00')
    return 'other'

async def sign(page):
    sb = page.locator('#sigBox'); await sb.scroll_into_view_if_needed(); await page.wait_for_timeout(200)
    box = await page.locator('#sigCanvas').bounding_box()
    x0, y0 = box['x'] + 40, box['y'] + box['height'] / 2
    await page.mouse.move(x0, y0); await page.mouse.down()
    for i in range(1, 14):
        await page.mouse.move(x0 + i * 14, y0 + (12 if i % 2 else -12), steps=2)
    await page.mouse.up(); await page.wait_for_timeout(150)

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        ctx=await b.new_context(viewport={'width':1100,'height':900},locale='el-GR')
        await ctx.add_init_script(path='/home/claude/test/dbshim.js')
        page=await ctx.new_page()
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' and 'ERR_TUNNEL' not in m.text else None)
        page.on('pageerror',lambda e: errors.append('pageerror: '+str(e)))
        await page.goto(URL); await page.wait_for_timeout(900)
        banner=await page.locator('#modeBanner').is_hidden()
        print('banner hidden (db mode):',banner)
        # admin setup
        await page.click('[data-action=nav][data-view=admin]'); await page.wait_for_timeout(300)
        await page.fill('#su_u','admin'); await page.fill('#su_n','Δοκιμή'); await page.fill('#su_p','dokimi1234'); await page.fill('#su_p2','dokimi1234')
        await page.click('[data-action=setupAdmin]'); await page.wait_for_timeout(600)
        print('rail:',await page.locator('.rail').count())
        # set capacity via bulk
        await page.click('[data-action=adminTab][data-tab=capacity]'); await page.wait_for_timeout(300)
        d0=datetime.date.today(); frm=(d0+datetime.timedelta(days=1)).isoformat(); to=(d0+datetime.timedelta(days=5)).isoformat()
        await page.fill('#bk_from',frm); await page.fill('#bk_to',to); await page.fill('#bk_cap','3')
        await page.click('[data-action=bulkApply]'); await page.wait_for_timeout(300)
        await page.click('[data-action=confirmYes]'); await page.wait_for_timeout(1200)
        store=await page.evaluate('()=>Object.keys(window.__store)')
        print('store keys after bulk:',store)
        await page.click('[data-action=logout]')
        # trader submits 2 vehicles on frm (cap 3)
        await page.click('[data-action=nav][data-view=new]'); await page.wait_for_timeout(300)
        d2=(d0+datetime.timedelta(days=2)).isoformat()
        lab=await page.locator(f'.chip[data-date="{d2}"] .f').inner_text(); print('chip label',lab)
        await page.click(f'.chip[data-date="{d2}"]'); await page.click('[data-action=countInc]'); await page.click('[data-action=next]'); await page.wait_for_timeout(200)
        await page.fill('#f_form_trader_name','Έμπορος Α'); await page.fill('#f_form_trader_afm','100000003'); await page.fill('#f_form_trader_email','a@b.gr'); await page.fill('#f_form_trader_phone','6971234567')
        await page.click('[data-action=next]'); await page.wait_for_timeout(200)
        for i in range(2):
            for k,v in {'plate':'ΚΕΖ 1111','transporterCode':'T1','driverName':'Οδηγός','driverPhone':'6981234567','slaughterhouseCode':'S1','farmerName':'Κτην.','farmCode':'EL1','sheepGoats':'10','lambsKids':'5','depDate':d2}.items():
                await page.fill(f'#f_form_vehicles_{i}_{k}',v)
            await page.dispatch_event(f'#f_form_vehicles_{i}_depDate', 'change')
            await pick_ferry(page, i, 'arr'); await pick_ferry(page, i, 'dep')
            await page.set_input_files(f'#decl_{i} input[type=file]', os.path.join(os.path.dirname(os.path.abspath(__file__)),'yd-ok.pdf') if i == 0 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'yd-ok2.pdf')); await page.wait_for_timeout(400)
        await page.click('[data-action=next]'); await page.wait_for_timeout(200)
        await sign(page)
        await page.click('[data-action=sigTab][data-tab=stamp]'); await page.set_input_files('#stampPane input[type=file]', os.path.join(os.path.dirname(os.path.abspath(__file__)),'fx-sfragida.png')); await page.wait_for_timeout(500)
        await page.check('input[data-bind="form.consent"]'); await page.click('[data-action=submit]'); await page.wait_for_timeout(1500)
        print('success:',await page.locator('.panel-confirm').count(),'acquires:',await page.evaluate('()=>window.__acquires'))
        await page.click('[data-action=newRequest]'); await page.wait_for_timeout(300)
        lab=await page.locator(f'.chip[data-date="{d2}"] .f').inner_text(); print('chip label after:',lab)
        assert '1 θέση' in lab, lab
        # hot snapshot roundtrip
        hot=await page.evaluate('()=>JSON.stringify(window.__hot()).length'); print('hot snapshot bytes',hot)
        # csv via downloads capability
        await page.click('[data-action=nav][data-view=admin]'); await page.wait_for_timeout(300)
        await page.fill('#li_u','admin'); await page.fill('#li_p','dokimi1234'); await page.click('#loginBtn'); await page.wait_for_timeout(700)
        await page.click('[data-action=adminTab][data-tab=requests]'); await page.wait_for_timeout(300)
        await page.click('[data-action=exportCsv]'); await page.wait_for_timeout(700)
        print('saved:',await page.evaluate('()=>window.__saved'))
        keys=await page.evaluate('()=>Object.keys(window.__store)'); print('store keys:',keys)
        req=await page.evaluate('()=>Object.entries(window.__store).filter(([k])=>k.startsWith("requests/"))[0][1]')
        print('request status',req['status'],'vehicles',len(req['vehicles']),'totals',req['totals'])
        print('db-mode files: signature data', str(req['files']['signature']['data'])[:30], 'decl', req['vehicles'][0]['declaration']['name'], len(req['vehicles'][0]['declaration']['data']))
        assert req['files']['signature']['data'].startswith('data:image/png') and req['vehicles'][0]['declaration']['data'].startswith('data:application/pdf')
        await b.close()
    print('ERRORS:',errors or 'none')
asyncio.run(main())
