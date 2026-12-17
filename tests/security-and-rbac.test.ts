import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  generateTrackingCode,
  generateTrackingSecret,
  hashTrackingSecret,
  isSafeHttpUrl,
  resolveSafeStoragePath,
  sanitizeFilename,
  verifyTrackingSecret,
} from '../src/lib/security.ts';

test('Tracking codes & cryptographic secret hashing', () => {
  const code = generateTrackingCode();
  assert.match(code, /^AGORA-[A-Z2-9]{6}$/);

  const secret = generateTrackingSecret();
  assert.ok(secret.length >= 16);

  const hash = hashTrackingSecret(secret);
  assert.notEqual(hash, secret);
  assert.equal(verifyTrackingSecret(secret, hash), true);
  assert.equal(verifyTrackingSecret('wrong-secret', hash), false);
  assert.equal(verifyTrackingSecret('', hash), false);
  assert.equal(verifyTrackingSecret(secret, null), false);
});

test('Safe storage path confinement prevents directory traversal', () => {
  const baseDir = '/app/applet/uploads';
  const safePath = resolveSafeStoragePath(baseDir, 'uuid_document.pdf');
  assert.equal(safePath, path.resolve(baseDir, 'uuid_document.pdf'));

  // Traversal sequences stripped to basename inside baseDir
  const attemptedTraversal = resolveSafeStoragePath(baseDir, '../../etc/passwd');
  assert.ok(attemptedTraversal.startsWith(path.resolve(baseDir) + path.sep));
  assert.equal(path.basename(attemptedTraversal), 'passwd');
});

test('Filename sanitization strips unsafe characters', () => {
  assert.equal(sanitizeFilename('../../my report (1).pdf'), 'my_report__1_.pdf');
});

test('URL validation blocks javascript: and data: schemes', () => {
  assert.equal(isSafeHttpUrl('https://42.fr/doc.pdf'), true);
  assert.equal(isSafeHttpUrl('http://localhost:3000/file'), true);
  assert.equal(isSafeHttpUrl('/api/attachments/1'), true);
  assert.equal(isSafeHttpUrl('//evil.example/payload'), false);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
});

test('RBAC & protected endpoint permission checks', async () => {
  process.env['NODE_ENV'] = 'test';
  const { app } = await import('../server.ts');

  const server = app.listen(0);
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 3000;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Health endpoint is public
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);

    // Admin overview rejects unauthenticated callers
    const adminRes = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(adminRes.status, 401);

    // Student space rejects unauthenticated callers
    const studentRes = await fetch(`${baseUrl}/api/student/me`);
    assert.equal(studentRes.status, 401);

    // Poll voting rejects unauthenticated callers
    const voteRes = await fetch(`${baseUrl}/api/polls/1/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ optionIds: [1] }),
    });
    assert.equal(voteRes.status, 401);

    // Admin delegate endpoints reject unauthenticated callers
    const createDelRes = await fetch(`${baseUrl}/api/admin/delegates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Test' }),
    });
    assert.equal(createDelRes.status, 401);

    const updateDelRes = await fetch(`${baseUrl}/api/admin/delegates/1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Test' }),
    });
    assert.equal(updateDelRes.status, 401);

    const deleteDelRes = await fetch(`${baseUrl}/api/admin/delegates/1`, {
      method: 'DELETE',
    });
    assert.equal(deleteDelRes.status, 401);

    // Role invite management rejects unauthenticated callers
    const createInviteRes = await fetch(`${baseUrl}/api/admin/role-invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', role: 'delegate' }),
    });
    assert.equal(createInviteRes.status, 401);

    const deleteInviteRes = await fetch(`${baseUrl}/api/admin/role-invites/1`, {
      method: 'DELETE',
    });
    assert.equal(deleteInviteRes.status, 401);

    // News deletion rejects unauthenticated callers
    const deleteNewsRes = await fetch(`${baseUrl}/api/admin/news/1`, {
      method: 'DELETE',
    });
    assert.equal(deleteNewsRes.status, 401);

    // Internal direct messaging rejects unauthenticated callers
    const getDmRes = await fetch(`${baseUrl}/api/direct-messages`);
    assert.equal(getDmRes.status, 401);

    const postDmRes = await fetch(`${baseUrl}/api/direct-messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipientUserId: 1, subject: 'Hi', body: 'Hello' }),
    });
    assert.equal(postDmRes.status, 401);

    const markReadDmRes = await fetch(`${baseUrl}/api/direct-messages/mark-read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ counterpartUserId: 1 }),
    });
    assert.equal(markReadDmRes.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
