export type UserRoleName = 'ADMIN' | 'DISPATCHER' | 'DRIVER' | 'CUSTOMER';

export const ADMIN_DISPATCHER_ROLES: readonly UserRoleName[] = ['ADMIN', 'DISPATCHER'];
export const OPERATIONAL_ROLES: readonly UserRoleName[] = ['ADMIN', 'DISPATCHER', 'DRIVER'];

const DEV_FALLBACK_API_TOKEN = 'secret_token_123';

export function resolveConfiguredApiToken(): string | null {
  const configuredToken = process.env.API_SECRET_TOKEN?.trim();
  if (configuredToken) {
    return configuredToken;
  }

  if (process.env.NODE_ENV !== 'production') {
    return DEV_FALLBACK_API_TOKEN;
  }

  return null;
}

export function extractBearerToken(request: Request): string | null {
  const authorizationHeader =
    request.headers.get('authorization') || request.headers.get('Authorization');

  if (!authorizationHeader?.startsWith('Bearer ')) {
    return null;
  }

  const token = authorizationHeader.slice(7).trim();
  return token || null;
}

export function hasValidServiceApiToken(request: Request): boolean {
  const configuredToken = resolveConfiguredApiToken();
  if (!configuredToken) {
    return false;
  }

  const bearerToken = extractBearerToken(request);
  if (bearerToken && bearerToken === configuredToken) {
    return true;
  }

  const apiKey = request.headers.get('X-API-Key')?.trim();
  return Boolean(apiKey && apiKey === configuredToken);
}

export function isRoleAuthorized(
  role: string | undefined | null,
  allowedRoles: readonly UserRoleName[]
): boolean {
  if (!role) {
    return false;
  }

  return allowedRoles.includes(role as UserRoleName);
}

export function getRequiredRolesForApiPath(
  pathname: string,
  method: string
): readonly UserRoleName[] | null {
  if (pathname === '/api/auth/login' || pathname === '/api/auth/logout') {
    return null;
  }

  const normalizedMethod = method.toUpperCase();

  if (pathname === '/api/driver/location' && normalizedMethod === 'GET') {
    return ADMIN_DISPATCHER_ROLES;
  }

  if (pathname.startsWith('/api/driver/') || pathname === '/api/driver') {
    return OPERATIONAL_ROLES;
  }

  if (pathname === '/api/upload' || pathname === '/api/upload/presign' || pathname === '/api/storage') {
    return OPERATIONAL_ROLES;
  }

  return ADMIN_DISPATCHER_ROLES;
}
