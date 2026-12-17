import { NextResponse, type NextRequest } from 'next/server';

// Until an exact-host Access policy and its audience are verified, the
// server origin is only for loopback checks. Never trust forwarded identity.
export function proxy(request: NextRequest) {
  if (process.env.MILEPOST_PRIVATE !== '1') return NextResponse.next();
  const host = request.headers.get('host') ?? '';
  const deny = () =>
    new NextResponse('Private demo', {
      status: 403,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    });
  if (!/^127\.0\.0\.1:(18337|3000)$/.test(host)) return deny();
  if (request.headers.has('cf-ray') || request.headers.has('cf-connecting-ip')) return deny();
  if (!['GET', 'HEAD'].includes(request.method)) {
    if (
      request.method !== 'POST' ||
      request.headers.get('origin') !== 'http://' + host ||
      request.headers.get('content-type')?.split(';')[0] !== 'application/json'
    )
      return deny();
  }
  const response = NextResponse.next();
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'no-referrer');
  if (request.nextUrl.pathname.startsWith('/api/'))
    response.headers.set('Cache-Control', 'no-store');
  return response;
}
