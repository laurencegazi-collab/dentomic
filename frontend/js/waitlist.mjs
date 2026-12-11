const ENDPOINT = 'https://parp1j3mp5.execute-api.eu-west-2.amazonaws.com/';
const MARKETING_ORIGINS = new Set(['https://dentomic.co.uk', 'https://www.dentomic.co.uk']);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function joinWaitlist(email, page, { fetcher = fetch, signal } = {}) {
  if (!MARKETING_ORIGINS.has(page.origin)) return 'inactive';
  const address = email.trim().toLowerCase();
  if (address.length > 254 || !EMAIL.test(address)) return 'invalid';
  try {
    const response = await fetcher(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      body: JSON.stringify({ email: address, source: page.hostname }),
      signal,
    });
    if (response.status === 429) return 'limited';
    if (!response.ok || (await response.json()).ok !== true) return 'failed';
    return 'accepted';
  } catch {
    return 'failed';
  }
}

export function wireWaitlist(form, page = location) {
  const button = form.querySelector('button[type=submit]');
  const input = form.querySelector('input[type=email]');
  const status = form.querySelector('[data-waitlist-status]');
  if (!button || !input || !status) return;
  const enabled = MARKETING_ORIGINS.has(page.origin);
  button.disabled = !enabled;
  if (!enabled) status.textContent = 'The waiting list is available on the Dentomic marketing website.';
  let pending = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || !enabled) return;
    pending = true;
    button.disabled = true;
    status.textContent = 'Joining the waiting list…';
    const result = await joinWaitlist(input.value, page, { signal: AbortSignal.timeout(12000) });
    if (result === 'accepted') form.reset();
    if (result === 'invalid') input.focus();
    status.textContent = {
      accepted: 'You’re on the list. We’ll email you when early access opens.',
      invalid: 'Enter a valid email address.',
      limited: 'Too many requests. Please try again later.',
      failed: 'We couldn’t confirm your request. Please try again or contact hello@dentomic.co.uk.',
    }[result];
    pending = false;
    button.disabled = false;
  });
}

export function mountMarketingWaitlist(root, page = location) {
  if (!MARKETING_ORIGINS.has(page.origin) || root.querySelector('[data-dentomic-waitlist]')) return false;
  const hero = root.querySelector('#homeLanding .hp-cta-lg');
  if (!hero) return false;
  hero.insertAdjacentHTML('afterend', `<form id="waitlist" class="signup" data-dentomic-waitlist>
  <label for="dentomic-waitlist-email">Email address</label>
  <input id="dentomic-waitlist-email" name="email" type="email" inputmode="email"
         autocomplete="email" maxlength="254" required
         aria-describedby="dentomic-waitlist-privacy dentomic-waitlist-status">
  <button class="btn btn-primary" type="submit" disabled>Join the waiting list</button>
  <p id="dentomic-waitlist-privacy">
    We use your email address to manage the waiting list and contact you about Dentomic’s launch.
    Please do not include patient information. Read our
    <a href="https://app.dentomic.co.uk/privacy.html">privacy notice</a>.
    To leave the list, contact <a href="mailto:hello@dentomic.co.uk">hello@dentomic.co.uk</a>.
  </p>
  <p id="dentomic-waitlist-status" class="signup-note" role="status" aria-live="polite" data-waitlist-status></p>
  <noscript><p>To join the waiting list, contact <a href="mailto:hello@dentomic.co.uk">hello@dentomic.co.uk</a>.</p></noscript>
</form>`);
  const form = root.querySelector('[data-dentomic-waitlist]');
  hero.remove();
  wireWaitlist(form, page);
  for (const action of root.querySelectorAll('[data-lp="trial"]')) {
    action.removeAttribute('data-lp');
    action.textContent = 'Join the waiting list';
    action.addEventListener('click', () => {
      form.scrollIntoView({block:'center'});
      form.elements.email.focus({preventScroll:true});
    });
  }
  return true;
}

if (typeof document !== 'undefined') {
  const forms = document.querySelectorAll('form[data-dentomic-waitlist]');
  if (forms.length) forms.forEach(form => wireWaitlist(form));
  else mountMarketingWaitlist(document);
}
