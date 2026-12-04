const endpointPath = '/api/push/subscriptions';
const installMessage = 'Install Cartofia first (Share, Add to Home Screen) to get notifications';
const offerLabel = 'Get a notification when friends invite you';
const unavailableMessage = 'Phone notifications are unavailable right now.';

function needsInstallation() {
  const isiOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return isiOS && navigator.standalone !== true && !matchMedia('(display-mode: standalone)').matches;
}

function supported() {
  return window.isSecureContext && 'serviceWorker' in navigator &&
    'PushManager' in window && 'Notification' in window;
}

async function request(method, body) {
  const headers = new Headers();
  try {
    const token = sessionStorage.getItem('oidc_access_token') || localStorage.getItem('oidc_access_token');
    if (token) headers.set('Authorization', 'Bearer ' + token);
  } catch (_) {}
  if (body) headers.set('Content-Type', 'application/json');
  const response = await fetch(endpointPath, {
    method, headers, credentials: 'include', cache: 'no-store',
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(unavailableMessage);
  return response;
}

function applicationKey(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), char => char.charCodeAt(0));
}

async function endpointHash(endpoint) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function setUp(button, status, { toast = false } = {}) {
  let registration;
  let config;
  let subscription;
  let enabled = false;
  let busy = false;

  function render() {
    button.textContent = enabled ? 'Turn off' : toast ? offerLabel : 'Turn on';
    button.hidden = !enabled && (!config?.public_key || Notification.permission === 'denied');
    button.disabled = busy;
    status.textContent = enabled ? 'On for this browser.' : !config?.public_key ? unavailableMessage
      : Notification.permission === 'denied' ? 'Allow notifications in your browser settings to turn this on.'
      : toast ? '' : 'Off for this browser.';
  }

  button.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    button.disabled = true;
    let failure = '';
    try {
      if (enabled) {
        await request('DELETE', { endpoint: subscription.endpoint });
        enabled = false;
        // Server removal already turned off delivery. A browser can revoke the
        // local subscription independently or decline to unsubscribe it.
        await subscription.unsubscribe().catch(() => {});
        subscription = await registration.pushManager.getSubscription();
      } else {
        const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
        if (permission !== 'granted') return;
        subscription ||= await registration.pushManager.subscribe({
          userVisibleOnly: true, applicationServerKey: applicationKey(config.public_key),
        });
        await request('POST', subscription.toJSON());
        enabled = true;
      }
    } catch (_) {
      failure = enabled ? 'Could not turn off phone notifications. Try again.' : 'Could not turn on phone notifications. Try again.';
    } finally {
      busy = false;
      render();
      if (failure) status.textContent = failure;
    }
  });

  return (async () => {
    try {
      const [response, worker] = await Promise.all([
        request('GET'), navigator.serviceWorker.register('/sw.js'),
      ]);
      config = await response.json();
      registration = worker.active ? worker : await navigator.serviceWorker.ready;
      subscription = await registration.pushManager.getSubscription();
      enabled = !!subscription && config.endpoint_hashes.includes(await endpointHash(subscription.endpoint));
      render();
      return enabled;
    } catch (_) {
      button.hidden = true;
      status.textContent = unavailableMessage;
      return false;
    }
  })();
}

export function mountAccount(container) {
  const button = container.querySelector('button');
  const status = container.querySelector('[role="status"]');
  if (needsInstallation()) status.textContent = installMessage;
  else if (!supported()) status.textContent = 'Phone notifications are unavailable in this browser.';
  else setUp(button, status);
}

export async function mountToast(container) {
  if (!container.isConnected) return false;
  if (needsInstallation()) {
    container.textContent = installMessage;
    container.hidden = false;
    return true;
  }
  if (!supported() || Notification.permission === 'denied') return false;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'notif-act';
  button.hidden = true;
  const status = document.createElement('span');
  status.className = 'notif-push-status';
  status.setAttribute('role', 'status');
  container.append(button, status);
  const enabled = await setUp(button, status, { toast: true });
  if (enabled || button.hidden || !container.isConnected) return false;
  container.hidden = false;
  return true;
}
