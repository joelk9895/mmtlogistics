import { NextResponse } from 'next/server';
import { getSession } from './session';

export const authState = {
  allowUnauthenticated: false,
};

export async function authenticate(request: Request): Promise<NextResponse | null> {
  if (authState.allowUnauthenticated) {
    return null;
  }
  const session = await getSession(request);
  if (session) {
    return null;
  }
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}
