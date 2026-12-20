// Password gate for selected project pages.
//
// Vercel runs this file (Routing Middleware) before serving any path listed in
// `config.matcher` below. Visitors without a valid cookie get a password form.
// The password lives in the Vercel environment variable PORTFOLIO_PASSWORD,
// never in this repo.
//
// To protect another page, add its paths to `config.matcher`.
// Changing PORTFOLIO_PASSWORD in Vercel signs everyone out.

export const config = {
  matcher: [
    '/projects/mara',
    '/projects/mara.html',
    '/projects/mara/:path*',
    '/projects/pistachio',
    '/projects/pistachio.html',
    '/projects/pistachio/:path*',
  ],
};

const COOKIE = 'portfolio_access';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

async function tokenFor(password) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('portfolio-access-v1'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

function page(message, status) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Protected project — Tanner Moehle</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
         background: #FAFAF8; color: #1a1a1a; }
  @media (prefers-color-scheme: dark) { body { background: #0D0D0C; color: #f2f2f0; } }
  main { width: min(360px, 90vw); }
  h1 { font-size: 1.5rem; font-weight: 500; letter-spacing: -0.015em; margin: 0 0 .5rem; }
  p { margin: 0 0 1.5rem; opacity: .7; line-height: 1.5; }
  .error { color: #FF4400; opacity: 1; }
  label { display: block; font-size: .8rem; margin-bottom: .4rem; opacity: .7; }
  input { width: 100%; box-sizing: border-box; padding: .7rem .8rem; font-size: 1rem;
          border: 1px solid #ccc; border-radius: 6px; background: transparent; color: inherit; }
  button { margin-top: 1rem; width: 100%; padding: .75rem; font-size: 1rem; border: 0;
           border-radius: 6px; background: #FF4400; color: #fff; cursor: pointer; }
  a { color: inherit; }
</style>
</head>
<body>
<main>
  <h1>This project is password protected</h1>
  <p class="${message ? 'error' : ''}">${message || 'Enter the password you received to view this case study.'}</p>
  <form method="post">
    <label for="pw">Password</label>
    <input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
    <button type="submit">View project</button>
  </form>
  <p style="margin-top:1.5rem"><a href="/">Back to portfolio</a></p>
</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex',
    },
  });
}

export default async function middleware(request) {
  const password = process.env.PORTFOLIO_PASSWORD;
  if (!password) {
    // Fail closed if the variable is not set.
    return page('This page is not available right now.', 503);
  }
  const expected = await tokenFor(password);

  if (request.method === 'POST') {
    const form = await request.formData().catch(() => null);
    const given = form ? String(form.get('password') || '') : '';
    const givenToken = await tokenFor(given || ' ');
    if (!safeEqual(givenToken, expected)) {
      return page('That password is not right. Try again.', 401);
    }
    const url = new URL(request.url);
    return new Response(null, {
      status: 303,
      headers: {
        location: url.pathname,
        'set-cookie': `${COOKIE}=${expected}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
        'cache-control': 'no-store',
      },
    });
  }

  if (safeEqual(readCookie(request, COOKIE), expected)) {
    return; // valid cookie: serve the page as normal
  }
  return page('', 401);
}
