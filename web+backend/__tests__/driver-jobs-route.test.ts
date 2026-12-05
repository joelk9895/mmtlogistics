import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { createJiti } = require('jiti');
const jiti = createJiti(import.meta.url, {
  alias: {
    '@/lib/prisma': path.join(webRoot, '__tests__/mocks/prisma.ts'),
    '@/lib/session': path.join(webRoot, '__tests__/mocks/session.ts'),
    '@': webRoot,
  },
});

const { prismaState } = jiti(path.join(webRoot, '__tests__/mocks/prisma.ts')) as typeof import('./mocks/prisma');
const { sessionState } = jiti(path.join(webRoot, '__tests__/mocks/session.ts')) as typeof import('./mocks/session');
const driverJobRoute = jiti(path.join(webRoot, 'app/api/driver/jobs/[id]/route.ts')) as typeof import('@/app/api/driver/jobs/[id]/route');

describe('API /api/driver/jobs/[id] PATCH', () => {
  beforeEach(() => {
    sessionState.currentSession = null;
    prismaState.userFindUnique = async () => null;
    prismaState.orderFindUnique = async () => null;
    prismaState.orderUpdate = async (args) => ({ id: args?.where?.id || 'ord-1', ...args?.data });
  });

  it('rejects unauthenticated requests with 401 and unauthorized roles with 403', async () => {
    const unauthRes = await driverJobRoute.PATCH(
      new Request('http://localhost:3000/api/driver/jobs/ord-1', {
        method: 'PATCH',
        body: JSON.stringify({ receiverSignature: 'sig' }),
      }),
      { params: Promise.resolve({ id: 'ord-1' }) }
    );
    assert.equal(unauthRes.status, 401);

    sessionState.currentSession = {
      userId: 'cust-1',
      role: 'CUSTOMER',
      email: 'cust@example.com',
    };
    const custRes = await driverJobRoute.PATCH(
      new Request('http://localhost:3000/api/driver/jobs/ord-1', {
        method: 'PATCH',
        body: JSON.stringify({ receiverSignature: 'sig' }),
      }),
      { params: Promise.resolve({ id: 'ord-1' }) }
    );
    assert.equal(custRes.status, 403);
  });

  it('resolves driverId from user record when missing from token and persists direct signatures', async () => {
    sessionState.currentSession = {
      userId: 'usr-drv-5',
      role: 'DRIVER',
      email: 'driver@mmt.sa',
    };
    prismaState.userFindUnique = async () => ({ driverId: 'drv-5' });
    prismaState.orderFindUnique = async () => ({
      id: 'ord-5',
      assignedDriverId: 'drv-5',
      status: 'IN_TRANSIT',
      actualPickup: new Date('2026-12-05T08:00:00Z'),
      actualDelivery: null,
      attachmentReferences: JSON.stringify([{ type: 'PICKUP', photoUrl: '/api/storage?key=p1.jpg' }]),
    });

    let updatedAttachmentReferences = '';
    prismaState.orderUpdate = async (args) => {
      updatedAttachmentReferences = String(args?.data?.attachmentReferences || '');
      return {
        id: 'ord-5',
        attachmentReferences: updatedAttachmentReferences,
      };
    };

    const res = await driverJobRoute.PATCH(
      new Request('http://localhost:3000/api/driver/jobs/ord-5', {
        method: 'PATCH',
        body: JSON.stringify({
          driverSignature: 'data:image/png;base64,DRV_SIG',
          receiverSignature: 'data:image/png;base64,RCV_SIG',
        }),
      }),
      { params: Promise.resolve({ id: 'ord-5' }) }
    );

    assert.equal(res.status, 200);
    const parsedAttachments = JSON.parse(updatedAttachmentReferences) as Array<Record<string, unknown>>;
    assert.equal(parsedAttachments.length, 2);
    assert.equal(parsedAttachments[0].photoUrl, '/api/storage?key=p1.jpg');
    assert.equal(parsedAttachments[1].driverSignatureUri, 'data:image/png;base64,DRV_SIG');
    assert.equal(parsedAttachments[1].signatureUri, 'data:image/png;base64,RCV_SIG');
  });

  it('forbids updating an order assigned to a different driver', async () => {
    sessionState.currentSession = {
      userId: 'usr-drv-1',
      role: 'DRIVER',
      email: 'driver@mmt.sa',
      driverId: 'drv-1',
    };
    prismaState.orderFindUnique = async () => ({
      id: 'ord-other',
      assignedDriverId: 'drv-999',
      attachmentReferences: null,
    });

    const res = await driverJobRoute.PATCH(
      new Request('http://localhost:3000/api/driver/jobs/ord-other', {
        method: 'PATCH',
        body: JSON.stringify({ receiverSignature: 'sig' }),
      }),
      { params: Promise.resolve({ id: 'ord-other' }) }
    );

    assert.equal(res.status, 403);
  });
});
