import os
import asyncio, json, sys, datetime
from playwright.async_api import async_playwright

URL = 'file:///home/claude/test/app-local/index.html'
errors = []

def valid_afm():
    # find a valid Greek AFM for test data
    for n in range(100000000, 100001000):
        a = str(n)
        s = sum(int(a[i]) * (2 ** (8 - i)) for i in range(8))
        if (s % 11) % 10 == int(a[8]):
            return a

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
    print('test AFM', afm)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='el-GR')
        page = await ctx.new_page()
        page.on('console', lambda m: errors.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
        page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        await page.goto(URL)
        await page.wait_for_timeout(600)
        await page.screenshot(path='/home/claude/test/m1-home.png', full_page=True)

        # --- admin first: create admin, set capacity, so the calendar shows availability
        await page.click('[data-action=nav][data-view=admin]')
        await page.wait_for_timeout(200)
        await page.fill('#su_u', 'admin')
        await page.fill('#su_n', 'Αντώνης Αγγελάρης')
        await page.fill('#su_p', 'dokimi1234')
        await page.fill('#su_p2', 'dokimi1234')
        await page.click('[data-action=setupAdmin]')
        await page.wait_for_timeout(800)
        assert await page.locator('.rail').count() == 1, 'admin rail not shown after setup'
        await page.screenshot(path='/home/claude/test/m2-admin-overview.png', full_page=True)
        # settings: protocol email
        await page.click('[data-action=adminTab][data-tab=settings]')
        await page.wait_for_timeout(200)
        await page.fill('#f_admin_settingsDraft_protocolEmail', 'protokollo@example.gr')
        await page.click('[data-action=saveSettings]')
        await page.wait_for_timeout(400)
        # demo data
        await page.click('[data-action=demoAdd]')
        await page.wait_for_timeout(2500)
        await page.screenshot(path='/home/claude/test/m3-settings.png', full_page=True)
        # capacity tab
        await page.click('[data-action=adminTab][data-tab=capacity]')
        await page.wait_for_timeout(300)
        await page.screenshot(path='/home/claude/test/m4-capacity.png', full_page=True)
        # edit a day: day after tomorrow
        d2 = (datetime.date.today() + datetime.timedelta(days=2)).isoformat()
        day_btn = page.locator(f'[data-action=editDay][data-date="{d2}"]')
        if await day_btn.count() == 0:
            await page.click('[data-action=acalNext]')
            await page.wait_for_timeout(200)
        await page.click(f'[data-action=editDay][data-date="{d2}"]')
        await page.wait_for_timeout(300)
        await page.fill('#de_cap', '9')
        await page.fill('#de_note', 'Δοκιμή')
        await page.screenshot(path='/home/claude/test/m5-dayeditor.png', full_page=False)
        await page.click('[data-action=daySave]')
        await page.wait_for_timeout(400)
        txt = await page.locator(f'[data-action=editDay][data-date="{d2}"] .st').inner_text()
        print('day cell after edit:', txt)
        assert '/9' in txt, 'capacity not applied'
        # logout
        await page.click('[data-action=logout]')
        await page.wait_for_timeout(200)

        # --- trader flow
        await page.click('[data-action=nav][data-view=new]')
        await page.wait_for_timeout(300)
        await page.screenshot(path='/home/claude/test/m6-step1.png', full_page=True)
        # pick date d2 from strip
        await page.click(f'.chip[data-date="{d2}"]')
        await page.wait_for_timeout(200)
        await page.click('[data-action=countInc]')
        await page.wait_for_timeout(100)
        cnt = await page.locator('#cnt').inner_text()
        print('count', cnt)
        await page.click('[data-action=next]')
        await page.wait_for_timeout(200)
        # step2 validation: click next with empty → errors
        await page.fill('#f_form_trader_name', '')
        await page.click('[data-action=next]')
        await page.wait_for_timeout(200)
        n_err = await page.locator('#wizard .err').count()
        print('step2 errors shown:', n_err)
        assert n_err >= 3
        await page.fill('#f_form_trader_name', 'Δοκιμαστική Εμπορία Ζώων ΙΚΕ')
        await page.fill('#f_form_trader_afm', afm)
        await page.fill('#f_form_trader_email', 'test@example.gr')
        await page.fill('#f_form_trader_phone', '6971234567')
        await page.screenshot(path='/home/claude/test/m7-step2.png', full_page=True)
        await page.click('[data-action=next]')
        await page.wait_for_timeout(300)
        assert await page.locator('.veh').count() == 2, 'expected 2 vehicle cards'
        for i in range(2):
            await page.fill(f'#f_form_vehicles_{i}_plate', f'ΚΕΖ 12{i}4')
            await page.fill(f'#f_form_vehicles_{i}_transporterCode', 'EL123456')
            await page.fill(f'#f_form_vehicles_{i}_driverName', 'Νίκος Δοκιμής')
            await page.fill(f'#f_form_vehicles_{i}_driverPhone', '6981234567')
            await page.fill(f'#f_form_vehicles_{i}_slaughterhouseCode', 'S-123')
            await page.fill(f'#f_form_vehicles_{i}_farmerName', 'Γιώργος Κτηνοτρόφος')
            await page.fill(f'#f_form_vehicles_{i}_farmCode', 'EL1234567')
            await page.fill(f'#f_form_vehicles_{i}_sheepGoats', '120')
            await page.fill(f'#f_form_vehicles_{i}_lambsKids', '30')
            if i == 0:
                await page.check(f'#f_form_vehicles_{i}_trailer')
                assert not await page.locator('#trl_0').is_hidden(), 'trailer field hidden'
                await page.fill(f'#f_form_vehicles_{i}_trailerPlate', 'ΡΥΜ 555')
            a = await pick_ferry(page, i, 'arr', force_other=(i == 1))
            await page.fill(f'#f_form_vehicles_{i}_depDate', d2)
            await page.dispatch_event(f'#f_form_vehicles_{i}_depDate', 'change')
            d = await pick_ferry(page, i, 'dep')
            print('vehicle', i, 'ferries', a, d)
            await page.set_input_files(f'#decl_{i} input[type=file]', os.path.join(os.path.dirname(os.path.abspath(__file__)),'fx-dilosi.pdf') if i == 0 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'fx-dilosi.jpg')); await page.wait_for_timeout(500)
        assert await page.locator('#arrman_1').is_visible() and await page.locator('#arrman_0').is_hidden(), 'manual ferry block visibility wrong'
        tot = await page.locator('#tot_0').inner_text()
        tall = await page.locator('#totAll').inner_text()
        print('vehicle total', tot, 'all', tall)
        assert tot == '150' and tall == '300'
        await page.screenshot(path='/home/claude/test/m8-step3.png', full_page=True)
        await page.click('[data-action=next]')
        await page.wait_for_timeout(300)
        await page.screenshot(path='/home/claude/test/m9-step4.png', full_page=True)
        rev = await page.locator('.rev').inner_text()
        assert 'Ρυμουλκούμενο ΡΥΜ 555' in rev, 'trailer missing in review'
        assert 'χειροκίνητα' in rev and '→' in rev, 'ferry labels missing in review'
        print('review ok (trailer + ferries)')
        await sign(page)
        await page.click('[data-action=sigTab][data-tab=stamp]'); await page.set_input_files('#stampPane input[type=file]', os.path.join(os.path.dirname(os.path.abspath(__file__)),'fx-sfragida.png')); await page.wait_for_timeout(500)
        # submit without consent → error
        await page.click('[data-action=submit]')
        await page.wait_for_timeout(300)
        assert await page.locator('.panel-confirm').count() == 0
        await page.check('input[data-bind="form.consent"]')
        await page.click('[data-action=submit]')
        await page.wait_for_timeout(800)
        assert await page.locator('.panel-confirm').count() == 1, 'no success screen'
        code = await page.locator('.panel-confirm .code').inner_text()
        print('CODE', code)
        await page.screenshot(path='/home/claude/test/m10-success.png', full_page=True)
        # status lookup
        await page.click('[data-action=goStatus]')
        await page.wait_for_timeout(400)
        await page.screenshot(path='/home/claude/test/m11-status.png', full_page=True)
        assert await page.locator('.vcard').count() == 2

        # --- admin: approve, stage
        await page.click('[data-action=nav][data-view=admin]')
        await page.wait_for_timeout(200)
        await page.fill('#li_u', 'admin')
        await page.fill('#li_p', 'dokimi1234')
        await page.click('#loginBtn')
        await page.wait_for_timeout(800)
        assert await page.locator('.rail').count() == 1, 'login failed'
        await page.click('[data-action=adminTab][data-tab=requests]')
        await page.wait_for_timeout(300)
        await page.screenshot(path='/home/claude/test/m12-requests.png', full_page=True)
        await page.fill('#rq_q', code)
        await page.wait_for_timeout(500)
        n = await page.locator('.req').count()
        print('filtered requests', n)
        assert n == 1
        await page.click('.req')
        await page.wait_for_timeout(300)
        await page.screenshot(path='/home/claude/test/m13-modal.png', full_page=False)
        await page.click('[data-action=approve]')
        await page.wait_for_timeout(400)
        pill = await page.evaluate("()=>document.querySelector('.sheet .tag').textContent")
        print('status after approve:', pill)
        assert 'Εγκρίθηκε' in pill
        # stage arrival for vehicle 0
        await page.click('.sheet [data-action=stage][data-idx="0"][data-stage="arrival"]')
        await page.wait_for_timeout(300)
        await page.fill('#st_ref', 'Β-1001')
        await page.click('[data-action=stageSave]')
        await page.wait_for_timeout(400)
        done = await page.locator('.sheet .stg.done').count()
        print('stages done', done)
        assert done == 1
        await page.click('[data-action=markSent]')
        await page.wait_for_timeout(300)
        await page.screenshot(path='/home/claude/test/m14-modal-after.png', full_page=True)
        await page.click('[data-action=closeModal]')
        await page.wait_for_timeout(200)
        # export csv (local mode uses <a download>)
        async with page.expect_download() as dl:
            await page.click('[data-action=exportCsv]')
        d = await dl.value
        path = await d.path()
        txt = open(path, encoding='utf-8-sig').read()
        print('csv lines', len(txt.splitlines()), txt.splitlines()[0][:80])
        # overview
        await page.click('[data-action=adminTab][data-tab=overview]')
        await page.wait_for_timeout(300)
        await page.screenshot(path='/home/claude/test/m15-overview.png', full_page=True)

        # reload persists? (local mode)
        await page.reload()
        await page.wait_for_timeout(600)
        await page.click('[data-action=nav][data-view=status]')
        await page.fill('#sq_code', code)
        await page.fill('#sq_afm', afm)
        await page.click('#lookupBtn')
        await page.wait_for_timeout(300)
        assert await page.locator('.vcard').count() == 2, 'persist failed'
        print('persisted OK')

        # --- desktop screenshots
        ctx2 = await b.new_context(viewport={'width': 1280, 'height': 900}, locale='el-GR')
        page2 = await ctx2.new_page()
        page2.on('pageerror', lambda e: errors.append(f'pageerror2: {e}'))
        await page2.goto(URL)
        await page2.wait_for_timeout(500)
        await page2.screenshot(path='/home/claude/test/d1-home.png', full_page=True)
        await page2.click('[data-action=nav][data-view=admin]')
        await page2.wait_for_timeout(200)
        await page2.fill('#su_u', 'admin'); await page2.fill('#su_n', 'Δοκιμή'); await page2.fill('#su_p', 'dokimi1234'); await page2.fill('#su_p2', 'dokimi1234')
        await page2.click('[data-action=setupAdmin]')
        await page2.wait_for_timeout(600)
        await page2.click('[data-action=adminTab][data-tab=settings]')
        await page2.wait_for_timeout(200)
        await page2.click('[data-action=demoAdd]')
        await page2.wait_for_timeout(2500)
        await page2.click('[data-action=adminTab][data-tab=overview]')
        await page2.wait_for_timeout(300)
        await page2.screenshot(path='/home/claude/test/d2-overview.png', full_page=True)
        await page2.click('[data-action=adminTab][data-tab=requests]')
        await page2.wait_for_timeout(300)
        await page2.screenshot(path='/home/claude/test/d3-requests.png', full_page=True)
        await page2.click('[data-action=adminTab][data-tab=capacity]')
        await page2.wait_for_timeout(300)
        await page2.screenshot(path='/home/claude/test/d4-capacity.png', full_page=True)
        await b.close()
    print('ERRORS:', json.dumps(errors, ensure_ascii=False, indent=1) if errors else 'none')

asyncio.run(main())
