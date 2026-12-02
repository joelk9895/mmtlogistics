import { NextResponse } from 'next/server';
import { getSession } from './session';
import {
  ADMIN_DISPATCHER_ROLES,
  hasValidServiceApiToken,
  isRoleAuthorized,
  type UserRoleName,
} from './auth-policy';

export async function authenticate(
  request: Request,
  allowedRoles: readonly UserRoleName[] = ADMIN_DISPATCHER_ROLES
): Promise<NextResponse | null> {
  if (hasValidServiceApiToken(request)) {
    return null;
  }

  const session = await getSession(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!isRoleAuthorized(session.role, allowedRoles)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  return null;
}
