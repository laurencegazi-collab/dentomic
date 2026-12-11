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

if (typeof document !== 'undefined') {
  document.querySelectorAll('form[data-dentomic-waitlist]').forEach(form => wireWaitlist(form));
}
