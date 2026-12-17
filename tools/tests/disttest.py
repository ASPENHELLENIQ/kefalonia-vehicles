import asyncio
from playwright.async_api import async_playwright
errors=[]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        ctx=await b.new_context(viewport={'width':1280,'height':900},locale='el-GR'); await ctx.add_init_script(path='/home/claude/test/sbmock.js')
        page=await ctx.new_page(); page.on('pageerror',lambda e: errors.append(str(e))); page.on('console',lambda m: errors.append(m.text) if m.type=='error' and 'ERR_' not in m.text else None)
        await page.goto('file:///home/claude/site/dist/index.html'); await page.wait_for_timeout(900)
        print('banner hidden', await page.locator('#modeBanner').is_hidden(), 'chips', await page.locator('.chip').count(), 'cal days', await page.locator('.cal-day').count())
        await page.click('[data-action=nav][data-view=admin]'); await page.fill('#li_u','aagelaris@aspen.gr'); await page.fill('#li_p','test-password-1'); await page.click('#loginBtn'); await page.wait_for_timeout(700)
        print('rail', await page.locator('.rail').count())
        await page.screenshot(path='/home/claude/test/dist-desk.png')
        await b.close()
    print('ERRORS', errors or 'none')
asyncio.run(main())
