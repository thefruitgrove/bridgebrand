import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});
try {
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:900}});
  await page.goto('http://localhost:8765/index.html',{waitUntil:'domcontentloaded'});
  await page.locator('[data-discovery-list] article').first().waitFor();
  assert.equal(await page.locator('[data-discovery-list] article').count(),4);
  assert.ok(await page.locator('.discovery-weekly').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  const cards=page.locator('.discovery-weekly .discovery-item');
  assert.equal(await cards.count(),4);
  for(const card of await cards.all()) assert.equal(await card.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(237, 244, 251)');
  await page.goto('http://localhost:8765/discovery/');
  assert.equal(await page.locator('.discovery-grid article').count(),4);
  async function checkMasthead(){
    const masthead=page.locator('.discovery-masthead');
    assert.equal(await masthead.locator('.v2-brand').getAttribute('href'),'/');
    assert.ok(await masthead.getByText('REPUTATION INTELLIGENCE',{exact:true}).isVisible());
    assert.ok(await masthead.getByText('REPUTATION IS A SIGNAL.',{exact:true}).isVisible());
    assert.ok(await masthead.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    assert.ok(await page.locator('h1').isVisible());
  }
  await checkMasthead();
  for(const domain of ['cpr','gov','uni','ent']){
    await page.goto('http://localhost:8765/discovery/2026-w53-'+domain+'.html');
    await checkMasthead();
    assert.equal(await page.locator('tbody tr').count(),3);
    assert.equal(await page.locator('.discovery-radar svg').count(),1);
    assert.ok(await page.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  }
  await page.goto('http://localhost:8765/intelligence.html?field=CPR#trioBeta',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelectorAll('#trioPick1 option').length>3);
  assert.equal(await page.locator('[data-discovery-list] article').count(),4);
  await page.close();
 }
}finally{await browser.close();}
