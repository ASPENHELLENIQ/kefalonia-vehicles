import os
import asyncio, json, datetime, shutil, os
from playwright.async_api import async_playwright
# serve the real site folder (with config.js) from file://; the mock defines window.supabase before scripts run
URL = 'file:///home/claude/site/index.html'
errors = []
def valid_afm():
    for n in range(100000000, 100001000):
        a = str(n); s = sum(int(a[i]) * (2 ** (8 - i)) for i in range(8))
        if (s % 11) % 10 == int(a[8]): return a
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
    afm = valid_afm()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='el-GR')
        await ctx.add_init_script(path='/home/claude/test/sbmock.js')
        page = await ctx.new_page()
        page.on('console', lambda m: errors.append(f'{m.type}: {m.text}') if m.type == 'error' and 'ERR_TUNNEL' not in m.text else None)
        page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        await page.goto(URL); await page.wait_for_timeout(900)
        print('mode banner hidden:', await page.locator('#modeBanner').is_hidden())
        await page.screenshot(path='/home/claude/test/s1-home.png', full_page=True)
        d2 = (datetime.date.today() + datetime.timedelta(days=2)).isoformat()
        lab = await page.locator(f'.chip[data-date="{d2}"] .f').inner_text(); print('chip', lab); assert '6 θέσεις' in lab
        await page.click(f'.chip[data-date="{d2}"]'); await page.click('[data-action=countInc]'); await page.click('[data-action=next]'); await page.wait_for_timeout(200)
        await page.fill('#f_form_trader_name', 'Έμπορος Δοκιμής'); await page.fill('#f_form_trader_afm', afm); await page.fill('#f_form_trader_email', 'a@b.gr'); await page.fill('#f_form_trader_phone', '6971234567')
        await page.click('[data-action=next]'); await page.wait_for_timeout(200)
        for i in range(2):
            for k, v in {'plate': f'ΚΕΖ 100{i}', 'transporterCode': 'T1', 'driverName': 'Οδηγός', 'driverPhone': '6981234567', 'slaughterhouseCode': 'S1', 'farmerName': 'Κτην.', 'farmCode': 'EL1', 'sheepGoats': '10', 'lambsKids': '5', 'depDate': d2}.items():
                await page.fill(f'#f_form_vehicles_{i}_{k}', v)
            await page.dispatch_event(f'#f_form_vehicles_{i}_depDate', 'change')
            if i == 0:
                await page.check(f'#f_form_vehicles_{i}_trailer'); await page.fill(f'#f_form_vehicles_{i}_trailerPlate', 'ρυμ 777')
            await pick_ferry(page, i, 'arr', force_other=(i == 1)); await pick_ferry(page, i, 'dep')
        # step 3 without declarations → errors
        await page.click('[data-action=next]'); await page.wait_for_timeout(300)
        n_err = await page.locator('.upload.invalid').count(); print('declaration errors shown', n_err); assert n_err == 2
        # photo instead of PDF → refused client-side
        await page.set_input_files('#decl_0 input[type=file]', os.path.join(os.path.dirname(os.path.abspath(__file__)),'fx-dilosi.jpg')); await page.wait_for_timeout(400)
        assert await page.locator('#decl_0 .file-row').count() == 0, 'jpg should be refused'
        # bad declaration → gov.gr check fails, next blocked
        await page.set_input_files('#decl_0 input[type=file]', os.path.join(os.path.dirname(os.path.abspath(__file__)),'yd-bad.pdf')); await page.wait_for_timeout(700)
        vt = await page.locator('#decl_0 .verify').inner_text(); print('bad check:', vt[:80]); assert 'Δεν έγινε δεκτή' in vt and 'δεν βρέθηκε στο gov.gr' in vt
        await page.click('[data-action=next]'); await page.wait_for_timeout(300)
        assert await page.locator('#decl_0.invalid').count() == 1 and 'Βήμα 3' in await page.locator('.wiz-prog .cap').inner_text(), 'bad declaration must block'
        await page.click('#decl_0 [data-action=fileClear]'); await page.wait_for_timeout(200)
        await page.set_input_files('#decl_0 input[type=file]', os.path.join(os.path.dirname(os.path.abspath(__file__)),'yd-ok.pdf')); await page.wait_for_timeout(700)
        vt = await page.locator('#decl_0 .verify').inner_text(); print('ok check:', vt[:60]); assert 'Επαληθεύτηκε στο gov.gr' in vt
        await page.set_input_files('#decl_1 input[type=file]', os.path.join(os.path.dirname(os.path.abspath(__file__)),'yd-partial.pdf')); await page.wait_for_timeout(700)
        vt = await page.locator('#decl_1 .verify').inner_text(); assert 'παρατηρήσεις' in vt and 'αριθμός κυκλοφορίας' in vt
        rows = await page.locator('.upload .file-row').count(); print('attached rows', rows); assert rows == 2
        await page.click('#decl_0 ~ * [data-action=declText], [data-action=declText]') if False else None
        await page.screenshot(path='/home/claude/test/s2-step3.png', full_page=True)
        await page.click('[data-action=next]'); await page.wait_for_timeout(300)
        assert await page.locator('#sigCanvas').count() == 1, 'no signature canvas'
        # submit without signature → error
        await page.check('input[data-bind="form.consent"]'); await page.click('[data-action=submit]'); await page.wait_for_timeout(300)
        assert await page.locator('#sigBox.invalid').count() == 1, 'signature error not shown'
        await sign(page)
        # signature only → stamp error
        await page.click('[data-action=submit]'); await page.wait_for_timeout(300)
        assert await page.locator('#sigBox.invalid').count() == 1 and 'Σφραγίδα ✗' in await page.locator('.stabs').inner_text(), 'stamp must be mandatory'
        await page.click('[data-action=sigTab][data-tab=stamp]'); await page.wait_for_timeout(200)
        await page.set_input_files('#stampPane input[type=file]', os.path.join(os.path.dirname(os.path.abspath(__file__)),'fx-sfragida.png')); await page.wait_for_timeout(600)
        assert await page.locator('#stampPane .stamp-img').count() == 1, 'stamp preview missing'
        await page.screenshot(path='/home/claude/test/s2b-step4.png', full_page=True)
        if not await page.is_checked('input[data-bind="form.consent"]'): await page.check('input[data-bind="form.consent"]')
        await page.click('[data-action=submit]'); await page.wait_for_timeout(2500)
        assert await page.locator('.panel-confirm').count() == 1, 'no confirm panel'
        print('stored files', await page.evaluate('()=>[...window.__STORE.keys()]'))
        assert await page.evaluate('()=>window.__STORE.size') == 4
        calls = await page.evaluate('()=>window.__fnCalls.map(c=>c.name+":"+(c.body&&c.body.action||"form"))'); print('function calls', calls)
        assert 'verify-request:submit' in calls and calls.count('verify-request:form') == 3
        succ = await page.locator('#wizard').inner_text(); assert 'Επαληθεύτηκε στο gov.gr' in succ, 'success page lacks verification'
        code = await page.locator('.panel-confirm .code').inner_text(); print('CODE', code)
        txt = await page.evaluate("()=>document.querySelector('#wizard').textContent"); assert 'Υποβλήθηκε' in txt
        print('notify calls:', await page.evaluate('()=>window.__fnCalls'))
        await page.screenshot(path='/home/claude/test/s3-success.png', full_page=True)
        # server-side state
        row = await page.evaluate('()=>window.__DB.requests[0]'); print('server row status', row['status'], 'totals', row['totals'], 'stages reset', row['vehicles'][0]['stages']['arrival'])
        print('files', row['files'], 'decl', row['vehicles'][0]['declaration'])
        assert row['files']['signature']['path'].endswith('/ypografi.png') and row['files']['stamp']['path'].endswith('/sfragida.jpg')
        assert row['vehicles'][0]['declaration']['path'].endswith('oxima-1-ypeythyni-dilosi.pdf') and row['vehicles'][1]['declaration']['path'].endswith('oxima-2-ypeythyni-dilosi.pdf')
        assert row['vehicles'][0]['declaration']['verify']['status'] == 'verified' and row['vehicles'][1]['declaration']['verify']['status'] == 'partial' and row['vehicles'][0]['declaration']['govCode'].startswith('TEST')
        assert 'data' not in row['files']['signature'] and 'data' not in row['vehicles'][0]['declaration']
        # status lookup via rpc
        await page.click('[data-action=goStatus]'); await page.wait_for_timeout(500)
        assert await page.locator('.vcard').count() == 2, 'status lookup failed'
        await page.screenshot(path='/home/claude/test/s4-status.png', full_page=True)
        # wrong afm
        await page.fill('#sq_afm', '100000004'); await page.click('#lookupBtn'); await page.wait_for_timeout(300)
        assert await page.locator('.vcard').count() == 0; print('wrong afm → not found OK')
        await page.fill('#sq_afm', afm); await page.click('#lookupBtn'); await page.wait_for_timeout(300)
        # capacity now 4 free
        await page.click('[data-action=nav][data-view=new]'); await page.wait_for_timeout(300)
        lab = await page.locator(f'.chip[data-date="{d2}"] .f').inner_text(); print('chip after', lab); assert '4 θέσεις' in lab
        # admin login (email)
        await page.click('[data-action=nav][data-view=admin]'); await page.wait_for_timeout(200)
        assert 'Email' in await page.locator('label[for=li_u]').inner_text()
        await page.fill('#li_u', 'aagelaris@aspen.gr'); await page.fill('#li_p', 'wrong'); await page.click('#loginBtn'); await page.wait_for_timeout(400)
        assert await page.locator('.notice.bad').count() == 1; print('wrong password rejected OK')
        await page.fill('#li_p', 'test-password-1'); await page.click('#loginBtn'); await page.wait_for_timeout(800)
        assert await page.locator('.rail').count() == 1, 'login failed'
        await page.screenshot(path='/home/claude/test/s5-overview.png', full_page=True)
        await page.click('[data-action=adminTab][data-tab=requests]'); await page.wait_for_timeout(300)
        assert await page.locator('.req').count() == 1
        await page.click('.req'); await page.wait_for_timeout(300)
        assert await page.locator('[data-action=sendMail]').count() == 1
        await page.click('[data-action=approve]'); await page.wait_for_timeout(500)
        pill = await page.evaluate("()=>document.querySelector('.sheet .tag').textContent"); print('after approve:', pill); assert 'Εγκρίθηκε' in pill
        await page.click('.sheet [data-action=stage][data-idx="0"][data-stage="arrival"]'); await page.wait_for_timeout(300)
        await page.fill('#st_ref', 'Β-2001'); await page.click('[data-action=stageSave]'); await page.wait_for_timeout(500)
        assert await page.locator('.sheet .stg.done').count() == 1
        await page.click('[data-action=sendMail]'); await page.wait_for_timeout(600)
        t = await page.locator('#toast').inner_text(); print('sendMail toast:', t)
        # attachments in modal: signed links + signature/stamp images
        links = await page.locator('.sheet .vline a[href^="blob:"]').count(); imgs = await page.locator('.sheet img.sig-img, .sheet img.stamp-img').count(); print('modal attachment links', links, 'images', imgs)
        assert links == 2 and imgs == 2, 'attachments not shown in modal'
        assert await page.locator('.sheet [data-action=printReq]').count() == 1
        assert await page.locator('.sheet .verify').count() == 2, 'verification boxes missing in modal'
        await page.click('.sheet [data-action=recheck]'); await page.wait_for_timeout(800)
        assert await page.evaluate('()=>window.__rechecks') == 1
        pre = await page.locator('.sheet pre').inner_text(); assert 'ΣΥΝΗΜΜΕΝΑ (4)' in pre, pre[-300:]
        await page.screenshot(path='/home/claude/test/s6-modal.png', full_page=True)
        await page.click('[data-action=closeModal]'); await page.wait_for_timeout(200)
        # capacity: set day d2 closed
        await page.click('[data-action=adminTab][data-tab=capacity]'); await page.wait_for_timeout(300)
        btn = page.locator(f'[data-action=editDay][data-date="{d2}"]')
        if await btn.count() == 0: await page.click('[data-action=acalNext]'); await page.wait_for_timeout(200)
        await page.click(f'[data-action=editDay][data-date="{d2}"]'); await page.wait_for_timeout(300)
        await page.fill('#de_cap', '9'); await page.click('[data-action=daySave]'); await page.wait_for_timeout(600)
        cell = await page.locator(f'[data-action=editDay][data-date="{d2}"] .st').inner_text(); print('cap cell', cell); assert '/9' in cell
        # settings + admin add via function
        await page.click('[data-action=adminTab][data-tab=settings]'); await page.wait_for_timeout(300)
        await page.fill('#f_admin_settingsDraft_protocolEmail', 'protokollo@example.gr'); await page.click('[data-action=saveSettings]'); await page.wait_for_timeout(500)
        srv = await page.evaluate('()=>window.__DB.settings[0].data.protocolEmail'); print('settings saved server-side:', srv); assert srv == 'protokollo@example.gr'
        await page.fill('#ad_u', 'new@aspen.gr'); await page.fill('#ad_n', 'Νέος Διαχειριστής'); await page.fill('#ad_p', 'pass12345'); await page.click('[data-action=adminAdd]'); await page.wait_for_timeout(700)
        n_adm = await page.locator('.set-sec .route').count(); n_f = await page.locator('.set-sec .ferry').count(); print('admin rows', n_adm, 'ferry rows', n_f); assert n_f >= 19
        assert await page.evaluate('()=>window.__DB.admin_profiles.length') == 2
        await page.screenshot(path='/home/claude/test/s7-settings.png', full_page=True)
        # demo data in supabase mode (admin insert)
        await page.click('[data-action=demoAdd]'); await page.wait_for_timeout(2500)
        print('requests server-side:', await page.evaluate('()=>window.__DB.requests.length'))
        # csv export via <a download>
        await page.click('[data-action=adminTab][data-tab=requests]'); await page.wait_for_timeout(300)
        async with page.expect_download() as dl:
            await page.click('[data-action=exportCsv]')
        d = await dl.value; txt = open(await d.path(), encoding='utf-8-sig').read(); print('csv lines', len(txt.splitlines()))
        # delete the submitted request → its 4 files are removed from storage too
        await page.click(f'[data-action=openReq][data-code="{code}"]'); await page.wait_for_timeout(500)
        await page.click('.sheet [data-action=deleteReq]'); await page.wait_for_timeout(300); await page.click('[data-action=confirmYes]'); await page.wait_for_timeout(600)
        left = await page.evaluate('()=>window.__STORE.size'); print('files left after delete', left); assert left == 0
        assert await page.evaluate(f'()=>window.__DB.requests.some(r=>r.code==="{code}")') is False
        # logout → login screen
        await page.click('[data-action=logout]'); await page.wait_for_timeout(300)
        assert await page.locator('#loginForm').count() == 1
        # desktop shots
        ctx2 = await b.new_context(viewport={'width': 1280, 'height': 900}, locale='el-GR'); await ctx2.add_init_script(path='/home/claude/test/sbmock.js')
        p2 = await ctx2.new_page(); p2.on('pageerror', lambda e: errors.append('pageerror2: ' + str(e)))
        await p2.goto(URL); await p2.wait_for_timeout(800); await p2.screenshot(path='/home/claude/test/s8-desk-home.png', full_page=True)
        await p2.click('[data-action=nav][data-view=admin]'); await p2.fill('#li_u', 'aagelaris@aspen.gr'); await p2.fill('#li_p', 'test-password-1'); await p2.click('#loginBtn'); await p2.wait_for_timeout(800)
        await p2.click('[data-action=adminTab][data-tab=settings]'); await p2.wait_for_timeout(200); await p2.click('[data-action=demoAdd]'); await p2.wait_for_timeout(2500)
        await p2.click('[data-action=adminTab][data-tab=overview]'); await p2.wait_for_timeout(400); await p2.screenshot(path='/home/claude/test/s9-desk-overview.png', full_page=True)
        await p2.click('[data-action=adminTab][data-tab=requests]'); await p2.wait_for_timeout(300); await p2.screenshot(path='/home/claude/test/s10-desk-requests.png', full_page=True)
        await p2.click('[data-action=adminTab][data-tab=capacity]'); await p2.wait_for_timeout(300); await p2.screenshot(path='/home/claude/test/s11-desk-capacity.png', full_page=True)
        await b.close()
    print('ERRORS:', json.dumps(errors, ensure_ascii=False) if errors else 'none')
asyncio.run(main())
