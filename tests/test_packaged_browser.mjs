// Local browser integration. Every network request is fulfilled or aborted in-process.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { makeHandler } from '../inputs/application/t/lambda/data/index.mjs';
import { authed, env, makeDdb, makeS3 } from '../inputs/application/t/tests/helpers.mjs';

import {exerciseProactiveDocuments} from './pa_browser_scenario.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DENTOMIC_PLAYWRIGHT);
const origin = 'http://127.0.0.1:4187';
const marketing = 'https://dentomic.co.uk';
const root = path.resolve(process.argv[2]);
const preview = process.argv.includes('--preview');
const stagingCopy = process.argv.includes('--staging-copy');
const jwt = `fictional.${Buffer.from(JSON.stringify({ sub: 'fictional-A', email: 'clinician@example.invalid', email_verified: true, exp: 2100000000 })).toString('base64url')}.fictional`;
const browser = await chromium.launch({ executablePath: process.env.DENTOMIC_EDGE, headless: !preview, chromiumSandbox: true,
  args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] });
try {
  for (const width of preview ? [1280] : [1280, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
    const handler = makeHandler({ db: makeDdb([]), s3: makeS3([]), env: env() });
    let requests = 0;
    let registrations = 0;
    let savedProfile;
    const missing = new Set();
    await context.addInitScript(() => sessionStorage.setItem('dn_rt', 'fictional-local-refresh'));
    const serveFixture = async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.hostname === 'parp1j3mp5.execute-api.eu-west-2.amazonaws.com') {
        if (request.method() === 'OPTIONS') return route.fulfill({status:204,headers:{
          'access-control-allow-origin':marketing,'access-control-allow-methods':'POST','access-control-allow-headers':'content-type',
        }});
        assert.equal(request.method(), 'POST');
        assert.deepEqual(request.postDataJSON(), {email:'waitlist@example.invalid',source:'dentomic.co.uk'});
        registrations++;
        return route.fulfill({json:{ok:true,duplicate:registrations > 1},headers:{'access-control-allow-origin':marketing}});
      }
      if (![origin,marketing].includes(url.origin)) return route.abort();
      if (url.pathname === '/js/aws-config.js') {
        return route.fulfill({contentType: 'text/javascript', body: `window.DENTOMIC_AWS={authDomain:'${origin}',apiUrl:'${origin}',aiUrl:'${origin}/fixture-ai',clientId:'fictional'};`});
      }
      if (url.pathname === '/oauth2/token') {
        return route.fulfill({json: { access_token: jwt, id_token: jwt }});
      }
      const match = url.pathname.match(/^\/data\/([a-z]+)(?:\/([a-z0-9-]+))?$/);
      if (match) {
        if (request.headers().authorization !== `Bearer ${jwt}`) return route.fulfill({status: 401, json: {}});
        const method = request.method();
        ++requests;
        const result = await handler(authed('fictional-A', {
          routeKey: method + ' /data/{col}' + (match[2] ? '/{id}' : ''),
          pathParameters: { col: match[1], id: match[2] }, body: request.postData(),
        }));
        if (method === 'PUT' && match[2] === 'settings' && result.statusCode === 200) {
          savedProfile = request.postDataJSON().data.profile;
        }
        return route.fulfill({status: result.statusCode, contentType: 'application/json', body: result.body});
      }
      if (url.pathname === '/fixture-ai') {
        const { prompt } = request.postDataJSON();
        const packets = prompt === 'Fictional unavailable' ? [{t: 'error', code: 'model_unavailable'}]
          : prompt === 'Fictional complete' ? [{t: 'done', text: 'Fictional completed draft'}]
            : [{t: 'delta', text: 'Fictional partial draft'}];
        return route.fulfill({contentType: 'application/x-ndjson',
          body: packets.map(packet => JSON.stringify(packet) + '\n').join('')});
      }
      const asset = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
      if (!asset.startsWith(root + path.sep)) return route.abort();
      try {
        const body = await readFile(asset);
        const contentType = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
          '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' }[path.extname(asset)];
        return route.fulfill({body, contentType});
      } catch {
        if (['script', 'stylesheet'].includes(request.resourceType())) missing.add(url.pathname);
        return route.fulfill({status: 404, body: ''});
      }
    };
    await context.route('**/*', serveFixture);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.name));
    await page.goto(origin, {waitUntil: 'load', timeout: 20000});
    await page.locator('#checkNote').waitFor({state: 'attached'});
    if (preview) {
      console.log('Offline Dentomic preview. Use fictional content only. Close the browser window to exit.');
      await page.waitForEvent('close', {timeout:0});
      break;
    }
    const observations = await page.evaluate(async () => {
      await window.dentomicAuth.ready();
      const token = await window.DENTOMIC_API.getToken();
      async function request(method, url, content) {
        const response = await fetch(url, {method, headers: {authorization: 'Bearer ' + token,
          'content-type': 'application/json'}, body: content ? JSON.stringify(content) : undefined});
        return {status: response.status, data: await response.json()};
      }
      const id = 'fictional-review-note';
      const put = await request('PUT', '/data/user/' + id, {data: {text: 'Fictional review note'}});
      const list = await request('GET', '/data/user');
      const erase = await request('DELETE', '/data/user/' + id);
      const after = await request('GET', '/data/user');
      const PDF = await loadJsPdf();
      const pdf = new PDF();
      pdf.text('Fictional review note', 15, 15);
      const sample = await window.claude.use('sample');
      const complete = await sample('Fictional complete');
      const errorCode = async prompt => {
        try { await sample(prompt); return 'unexpected_success'; } catch (error) { return error.code; }
      };
      return {put: put.status, before: list.data.docs?.some(d => d.id === id),
              erase: erase.status, after: after.data.docs?.some(d => d.id === id),
              pdf: pdf.output().startsWith('%PDF'), complete: complete.text,
              incomplete: await errorCode('Fictional incomplete'),
              unavailable: await errorCode('Fictional unavailable'),
              checkout: await window.claude.use('account')};
    });
    assert.deepEqual(observations, {put: 200, before: true, erase: 200, after: false, pdf: true,
      complete: 'Fictional completed draft', incomplete: 'incomplete_output',
      unavailable: 'model_unavailable', checkout: null});
    const waitForProfile = (predicate) => new Promise((resolve, reject) => {
      const deadline = Date.now() + 5000;
      const interval = setInterval(() => {
        if (savedProfile && predicate(savedProfile)) { clearInterval(interval); resolve(); }
        else if (Date.now() > deadline) { clearInterval(interval); reject(new Error('Profile write did not arrive')); }
      }, 50);
    });
    await page.evaluate(() => openSignup());
    await page.locator('#suNext').click();
    await page.locator('#suStatus').getByText('Add your name.').waitFor();
    await page.locator('#suName').fill('Fictional Clinician');
    await page.locator('#suRole').selectOption('dentist');
    await page.locator('#suNext').click();
    await page.locator('#suStatus').getByText('Enter your GDC number', { exact: false }).waitFor();
    await page.locator('#suGdc').fill('123456');
    await page.locator('#suNext').click();
    await page.locator('#suPractice').waitFor();
    await page.locator('#suNext').click();
    await page.locator('#suScope').waitFor();
    const checkedAreas = page.locator('#suScope input[type=checkbox]:checked');
    for (let left = await checkedAreas.count(); left > 0; left--) await checkedAreas.first().uncheck();
    await page.locator('#suNext').click();
    await page.locator('#suNext').click();
    const termsPrompt = stagingCopy ? 'Confirm the fictional-data preview terms' : 'Please accept the terms';
    await page.locator('#suStatus').getByText(termsPrompt, { exact: false }).waitFor();
    await page.locator('#suAgree').check();
    await page.locator('#suNext').click();
    await waitForProfile(p => p.onboarded && p.email === 'clinician@example.invalid');
    for (const key of ['practice', 'practiceAddress', 'practicePhone', 'qualifications', 'referralContacts']) {
      assert.equal(savedProfile[key], '');
    }
    await page.evaluate(() => hideHome());
    await page.locator('#profileCompletionEdit').click();
    await page.evaluate(() => closeProfile());
    await page.locator('#profileCompletionDismiss').click();
    await waitForProfile(p => p.profileReminderDismissed === true);
    assert.equal(await page.locator('#profileCompletion').evaluate(el => el.hidden), true);
    await page.evaluate(() => openProfile());
    await page.locator('#prQualifications').fill('Fictional qualification');
    await page.locator('#prPractice').fill('Example Practice');
    await page.locator('#prPracticeAddress').fill('1 Example Road');
    await page.locator('#prPracticePhone').fill('01632 960000');
    await page.locator('#prPracticeEmail').fill('practice@example.invalid');
    await page.locator('#prPracticeWeb').fill('example.invalid');
    await page.locator('#prReferralContacts').fill('Fictional Referral Clinic\nFictional Orthodontic Clinic');
    await page.locator('#prReferralDefaults').fill('Endodontics | Fictional Referral Clinic\nOrthodontics | Fictional Orthodontic Clinic');
    await page.locator('#prLogo').setInputFiles({name:'fictional.png',mimeType:'image/png',buffer:Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAMAAAADCAIAAADZSiLoAAAAEElEQVR4nGMwCGiAIAYsLACETgkBlpiYgwAAAABJRU5ErkJggg==','base64')});
    await page.locator('#prLogoBox img').waitFor();
    await page.locator('#prSave').click();
    await waitForProfile(p => p.referralContacts.includes('Fictional Orthodontic Clinic'));
    assert.equal(savedProfile.letterAddress, 'Example Practice\n1 Example Road');
    assert.equal(savedProfile.qualifications, 'Fictional qualification');
    assert.match(savedProfile.logo, /^data:image\/png;base64,/);
    await page.evaluate(() => openProfile());
    await page.locator('#prPracticeAdd').click();
    await page.locator('#prPractice').fill('Second Practice');
    await page.locator('#prSave').click();
    await waitForProfile(p => p.practice === 'Second Practice');
    assert.equal(savedProfile.otherPractices[0].practice, 'Example Practice');
    assert.equal(savedProfile.logo, '');
    await page.evaluate(() => openProfile());
    await page.locator('#prPracticeProfiles').selectOption('0');
    await page.locator('#prPracticeSwitch').click();
    await waitForProfile(p => p.practice === 'Example Practice');
    assert.match(savedProfile.logo, /^data:image\/png;base64,/);
    await page.locator('#prSave').click();
    const timings = await exerciseProactiveDocuments(page);
    console.log(`Simulated PA timing ${width}px: drafting ${timings.draftingMs}ms, two PDFs ${timings.pdfMs}ms`);
    const referral = await page.evaluate(async () => {
      note = { anticipate: [{ type: 'referral', quote: 'I recommend referring you to an endodontist', draft: 'Fictional draft' }] };
      try {
        window.dnAnticipateRefresh();
        const card = document.querySelector('#anticipateDocs .dn-draft');
        const select = card.querySelector('select');
        const suggestion = select.value;
        const draft = card.querySelector('textarea');
        const before = draft.value;
        card.querySelector('button').click();
        const after = draft.value;
        const ambiguous = preferredReferralContact('Endodontics or orthodontics', profile);
        const negated = preferredReferralContact('Do not refer to Fictional Referral Clinic', profile);
        const unrelated = preferredReferralContact('I recommend a referral', profile);
        const ortho = preferredReferralContact('I recommend referring you to an orthodontist', profile);
        let pdf = '';
        const save = downloads.save;
        downloads.save = async payload => {
          pdf = (await payload.data.text()).slice(0, 4) + ':' + (await payload.data.text()).includes('/Subtype /Image');
        };
        try {
          [...card.querySelectorAll('button')].find(button => button.textContent === 'Save draft PDF').click();
          for (let i = 0; !pdf && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 30));
        } finally { downloads.save = save; }
        return { before, after, suggestion, ambiguous, negated, unrelated, ortho, pdf };
      } finally { note = null; window.dnAnticipateRefresh(); }
    });
    assert.deepEqual(referral, {before: 'Fictional draft', after: 'To: Fictional Referral Clinic\n\nFictional draft',
      suggestion: 'Fictional Referral Clinic', ambiguous: '', negated: '', unrelated: '', ortho: 'Fictional Orthodontic Clinic', pdf: '%PDF:true'});
    await page.evaluate(() => {
      const template = {id:'exam_recall',name:'Recall'};
      const lensResult = window.dentomicValidateLens(template, 'The patient completed the history form earlier.', {
        mode:'conversation', criteria:{medical:{status:'met',quote:'The patient completed the history form earlier.',reviewer:'patient'}},
      });
      note = {template:template.id, rateResult:lensResult};
      window.rateRefresh();
      document.querySelector('#rateHead').click();
    });
    await page.getByText('Overall assessment withheld', {exact:true}).waitFor();
    await page.locator('#ratePanel').getByText('Active medical history review is unverified', {exact:false}).waitFor();
    await page.locator('#ratePanel summary').getByText('Criterion marks', {exact:false}).click();
    await page.locator('#ratePanel').getByText('Medical history and patient safety', {exact:true}).waitFor();
    await page.locator('#ratePanel summary').getByText('Consultation criteria', {exact:false}).click();
    assert.equal(await page.evaluate(() => window.DENTOMIC_LENS_CATALOG.items.length), 123);
    await page.locator('#ratePanel').getByText('Draft observations for clinical review', {exact:false}).waitFor();

    await page.locator('#rateClose').click();
    await page.evaluate(() => {
      const template = {id:'exam_recall',name:'Recall'};
      const quote = 'We discussed the symptoms and the options for monitoring';
      const categories = ['coverage','reasoning','planning','explaining','listening','questions','rapport','close'];
      const criteria = Object.fromEntries(categories.map(id => [id, {status:'met',quote}]));
      note = {template:template.id, rateResult:window.dentomicValidateLens(template, quote, {mode:'conversation',criteria})};
      window.rateRefresh();
      document.querySelector('#rateHead').click();
    });
    await page.locator('#ratePanel').getByText('Qualified score based on observable evidence', {exact:false}).waitFor();
    assert.equal(await page.locator('#ratePanel .rt-num b').textContent(), '100');
    await page.locator('#ratePanel summary').getByText('Criterion marks', {exact:false}).click();
    await page.locator('#lensCorrection select[name=planning]').selectOption('0.5');
    await page.getByRole('button', {name:'Recalculate reflection score'}).click();
    assert.equal(await page.locator('#ratePanel .rt-num b').textContent(), '92');
    assert.equal(await page.evaluate(() => note.rateResult.scores.planning), 15);
    await page.getByText('Clinician-adjusted reflection.', {exact:false}).waitFor();
    await page.locator('#rateClose').click();
    await page.evaluate(() => { note = null; });
    await page.evaluate(() => openProfile());
    await page.locator('#prPracticeProfiles').selectOption('0');
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#prPracticeDelete').click();
    await waitForProfile(p => p.otherPractices.length === 0);
    await page.evaluate(() => closeProfile());

    // A separate browser context has no profile local storage from the first device.
    const secondDevice = await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
    try {
      await secondDevice.addInitScript(() => sessionStorage.setItem('dn_rt','fictional-local-refresh'));
      await secondDevice.route('**/*',serveFixture);
      const devicePage = await secondDevice.newPage();
      await devicePage.goto(origin, {waitUntil:'load'});
      await devicePage.waitForFunction(() => profile.practice === 'Example Practice' && !!profile.logo);
      assert.equal(await devicePage.evaluate(() => profile.otherPractices.length),0);
    } finally { await secondDevice.close(); }
    assert.ok(requests >= 7);
    assert.equal(await page.locator('[data-dentomic-waitlist]').count(), 0);
    if (stagingCopy) {
      const landing = page.locator('#homeLanding');
      assert.equal(await landing.getByText('Staging preview for fictional consultations', {exact: true}).count(), 1);
      assert.equal(await landing.getByText('Not a medical device.', {exact: true}).count(), 0);
      assert.equal(await landing.locator('[data-lp="trial"]').count(), 0);
      assert.equal(await landing.locator('.st-scn-b').isVisible(), false);
      assert.equal(await page.locator('#recStop').textContent(), 'Stop recording');
      assert.match(await page.locator('#prLettersHint').textContent(), /Use fictional examples only/);
      await page.evaluate(() => window.openPricing());
      await page.locator('#lpPlans').getByText('Essential: £29.99 a month including VAT.', {exact: true}).waitFor();
      await page.locator('#lpPlans').getByText('Professional: £54.99 a month including VAT.', {exact: true}).waitFor();
      assert.equal(await page.locator('#lpPlans button').count(), 0);
      await page.locator('#lpPriceClose').click();
      for (const name of ['privacy', 'dpa', 'terms', 'cookies']) {
        const content = await page.evaluate(async (file) => (await fetch(file)).text(), `/${name}.html`);
        assert.match(content, /<meta name="robots" content="noindex,nofollow">/);
        assert.match(content, /Use only synthetic data and fictional test accounts/);
      }
    }
    const marketingPage = await context.newPage();
    await marketingPage.goto(marketing, {waitUntil:'load'});
    const email = marketingPage.locator('#dentomic-waitlist-email');
    const join = marketingPage.locator('#waitlist button[type=submit]');
    await email.fill('invalid');
    await join.click();
    assert.equal(registrations,0);
    for (let i = 0; i < 2; i++) {
      await email.fill('waitlist@example.invalid');
      await join.click();
      await marketingPage.locator('[data-waitlist-status]').getByText('You’re on the list.', {exact:false}).waitFor();
    }
    assert.equal(registrations,2);
    await marketingPage.close();
    assert.deepEqual([...missing], []);
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px: mocked sign-in, browser save/list/delete, PDF export, AI stream outcomes, checkout disabled, optional registration and profile editing`);
    await context.close();
  }
} finally {
  await browser.close();
}
