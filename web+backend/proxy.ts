import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { decrypt, refreshSessionFromRequest } from '@/lib/session';
import {
  ADMIN_DISPATCHER_ROLES,
  extractBearerToken,
  getRequiredRolesForApiPath,
  hasValidServiceApiToken,
  isRoleAuthorized,
} from '@/lib/auth-policy';

const CORS_ALLOW_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const CORS_ALLOW_HEADERS =
  'Content-Type, Authorization, X-Requested-With, Accept, Accept-Version, Origin';

function applyCorsHeaders(response: NextResponse): NextResponse {
  response.headers.set('Access-Control-Allow-Origin', '*');
  response.headers.set('Access-Control-Allow-Methods', CORS_ALLOW_METHODS);
  response.headers.set('Access-Control-Allow-Headers', CORS_ALLOW_HEADERS);
  return response;
}

async function handleApiProxy(request: NextRequest, pathname: string): Promise<NextResponse> {
  if (request.method === 'OPTIONS') {
    const preflightResponse = new NextResponse(null, { status: 204 });
    preflightResponse.headers.set('Access-Control-Max-Age', '86400');
    return applyCorsHeaders(preflightResponse);
  }

  const requiredRoles = getRequiredRolesForApiPath(pathname, request.method);
  if (!requiredRoles) {
    return applyCorsHeaders(NextResponse.next());
  }

  if (hasValidServiceApiToken(request)) {
    return applyCorsHeaders(NextResponse.next());
  }

  const bearerToken = extractBearerToken(request);
  const bearerSession = bearerToken ? await decrypt(bearerToken) : null;
  const refreshedCookie = bearerSession ? null : await refreshSessionFromRequest(request);
  const session = bearerSession ?? refreshedCookie?.session ?? null;

  if (!session) {
    return applyCorsHeaders(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }));
  }

  if (!isRoleAuthorized(session.role, requiredRoles)) {
    return applyCorsHeaders(NextResponse.json({ error: 'Forbidden' }, { status: 403 }));
  }

  return applyCorsHeaders(refreshedCookie?.response ?? NextResponse.next());
}

function redirectPathForRole(role: string): string {
  if (isRoleAuthorized(role, ADMIN_DISPATCHER_ROLES)) {
    return '/admin';
  }
  if (role === 'DRIVER') {
    return '/driver';
  }
  if (role === 'CUSTOMER') {
    return '/customer';
  }
  return '/login';
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  if (path.startsWith('/api/')) {
    return handleApiProxy(request, path);
  }

  const refreshed = await refreshSessionFromRequest(request);
  const isPublicRoute = path === '/login';
  const isAdminRoute = path.startsWith('/admin') || path === '/';
  const isDriverRoute = path.startsWith('/driver');
  const isCustomerRoute = path.startsWith('/customer');

  const session = refreshed?.session ?? null;
  const updatedResponse = refreshed?.response ?? null;

  if (!session && !isPublicRoute) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (session) {
    const role = session.role;

    if ((isPublicRoute && path === '/login') || path === '/') {
      return NextResponse.redirect(new URL(redirectPathForRole(role), request.url));
    }

    if (isAdminRoute && !isRoleAuthorized(role, ADMIN_DISPATCHER_ROLES)) {
      return NextResponse.redirect(new URL(redirectPathForRole(role), request.url));
    }

    if (isDriverRoute && role !== 'DRIVER') {
      return NextResponse.redirect(new URL(redirectPathForRole(role), request.url));
    }

    if (isCustomerRoute && role !== 'CUSTOMER') {
      return NextResponse.redirect(new URL(redirectPathForRole(role), request.url));
    }
  }

  return updatedResponse || NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|uploads/|favicon.ico).*)',
  ],
};
