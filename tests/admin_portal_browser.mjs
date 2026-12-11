import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.DENTOMIC_PLAYWRIGHT);
const origin='http://127.0.0.1:4189';
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.DENTOMIC_EDGE,headless:true,chromiumSandbox:true,
    args:['--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  for(const width of [1280,390]) {
    const child=spawn(process.execPath,['inputs/application/admin-portal/preview.mjs','--fictional-local','--port','4189'],{stdio:['ignore','pipe','pipe'],windowsHide:true});
    let context;
    try {
      await Promise.race([
        once(child.stdout,'data').then(([data])=>assert.match(String(data),/127\.0\.0\.1:4189/)),
        once(child,'exit').then(([code])=>assert.fail('Preview exited before readiness: '+code)),
      ]);
      context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'});
      await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      const page=await context.newPage();
      await page.goto(origin);
      assert.equal(await page.evaluate(async()=> (await fetch('/api/admin/accounts')).status),401);
      await page.getByRole('button',{name:'Start preview session'}).click();
      await page.getByText('Registered clinicians').waitFor();
      await page.getByRole('button',{name:'Accounts',exact:true}).click();
      await page.getByText('Morgan Ellis').waitFor();
      const morgan=page.getByRole('row').filter({hasText:'Morgan Ellis'});
      page.once('dialog',dialog=>dialog.accept());
      await morgan.getByRole('button',{name:'Suspend',exact:true}).click();
      await morgan.getByText('Suspended',{exact:true}).waitFor();
      page.once('dialog',dialog=>dialog.accept());
      await morgan.getByRole('button',{name:'Reactivate',exact:true}).click();
      await morgan.getByText('Active',{exact:true}).waitFor();

      await page.getByLabel('Search').fill('therapist');
      await page.getByRole('button',{name:'Apply'}).click();
      await page.getByText('Jamie Reed').waitFor();
      assert.equal(await page.getByText('Morgan Ellis').count(),0);
      page.once('dialog',dialog=>dialog.accept());
      await page.getByRole('button',{name:'Queue review'}).click();
      await page.getByRole('status').getByText('Review requested.',{exact:false}).waitFor();
      await page.getByRole('button',{name:'Audit history'}).click();
      await page.getByText('account-002',{exact:true}).first().waitFor();
      await page.getByRole('button',{name:'Action centre',exact:true}).click();
      await page.getByText('Review unusual administrator sign-in').waitFor();
      page.once('dialog',dialog=>dialog.accept());
      await page.getByRole('row').filter({hasText:'Review unusual administrator sign-in'}).getByRole('button',{name:'Escalate'}).click();
      await page.getByText('Local result: escalated').waitFor();
      await page.getByRole('button',{name:'Notifications',exact:true}).click();
      await page.getByText('Review unusual administrator sign-in').waitFor();
      await page.getByRole('button',{name:'Automations',exact:true}).click();
      const health=page.getByRole('row').filter({hasText:'Service health'});
      await health.waitFor();
      page.once('dialog',dialog=>dialog.accept());
      await health.getByRole('button',{name:'Run local check'}).click();
      await page.getByText('Local result: verified fixture').waitFor();
      await page.getByRole('button',{name:'Compliance calendar',exact:true}).click();
      await page.getByText('overdue',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Accounts',exact:true}).click();
      const fixtureClinician=page.getByRole('row').filter({hasText:'Morgan Ellis'});
      await fixtureClinician.waitFor();
      page.once('dialog',dialog=>dialog.accept());
      await fixtureClinician.getByRole('button',{name:'Issue Professional day pass'}).click();
      await page.getByText('Local result: fictional Professional day pass issued').waitFor();
      await page.getByRole('button',{name:'Professional day passes'}).click();
      const activePass=page.getByRole('row').filter({has:page.getByRole('cell',{name:'active',exact:true})});
      await activePass.waitFor();
      page.once('dialog',dialog=>dialog.accept());
      await activePass.getByRole('button',{name:'Revoke day pass'}).click();
      await page.getByRole('cell',{name:'revoked',exact:true}).waitFor();
      await page.getByRole('row').filter({hasText:'pass-fixture-01'}).getByText('expired',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Usage accounting'}).click();
      await page.getByLabel('Search').fill('account-002');
      await page.getByRole('button',{name:'Apply'}).click();
      const usage=page.getByRole('row').filter({hasText:'account-002-2026-12-05'});
      await usage.waitFor();
      assert.equal(await usage.getByRole('cell',{name:'—',exact:true}).count(),2);
      await page.getByRole('button',{name:'Sign out'}).click();
      await page.getByRole('button',{name:'Start preview session'}).waitFor();
      assert.equal(await page.evaluate(async()=> (await fetch('/api/admin/accounts')).status),401);
      console.log(`PASS ${width}px: loopback authentication, protected account search, confirmed review, audit, revocation`);
    } finally {
      if(context)await context.close();
      if(child.exitCode===null && child.signalCode===null) {
        const exited=once(child,'exit');
        child.kill();
        await exited;
      }
    }
  }
} finally {
  if(browser)await browser.close();

}




