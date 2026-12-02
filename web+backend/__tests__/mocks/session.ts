export const sessionState = {
  currentSession: null as any,
  createdPayloads: [] as any[],
  deletedCount: 0,
};

export async function encrypt(payload: any) {
  return `mock-jwt.${Buffer.from(JSON.stringify(payload)).toString('base64')}`;
}

export async function decrypt(_token: string) {
  return sessionState.currentSession;
}

export async function createSession(payload: any) {
  sessionState.createdPayloads.push(payload);
}

export async function getSession(_request?: Request) {
  return sessionState.currentSession;
}

export async function deleteSession() {
  sessionState.deletedCount += 1;
}
