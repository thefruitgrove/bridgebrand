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
  for(const domain of ['cpr','gov','uni','ent']){
    await page.goto('http://localhost:8765/discovery/2026-w53-'+domain+'.html');
    assert.equal(await page.locator('tbody tr').count(),3);
    assert.ok(await page.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  }
  await page.goto('http://localhost:8765/intelligence.html?field=CPR#trioBeta',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelectorAll('#trioPick1 option').length>3);
  const options=await page.locator('#trioPick1 option').evaluateAll(xs=>xs.map(x=>x.value).filter(Boolean).slice(0,3));
  for(let i=0;i<3;i++)await page.selectOption('#trioPick'+(i+1),options[i]);
  await page.locator('#trioRun').click();
  assert.ok(await page.locator('#discoveryAuth').isVisible());
  assert.match(await page.locator('#discoveryAuthStatus').textContent(),/이용권이 차감되지 않습니다/);
  await page.goto('http://localhost:8765/briefing.html?field=CPR&pick='+options[0]+'&compareA='+options[1]+'&compareB='+options[2]+'&trial=free');
  await page.locator('.briefing-cover-notice').waitFor();
  assert.match(await page.locator('.briefing-cover-notice').textContent(),/저장된 맞춤 분석/);
  await page.close();
 }
}finally{await browser.close();}
