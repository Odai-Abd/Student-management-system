const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

// استبدل هذا باستيراد Express app أو router الخاص بالوكيل بعد حقن mock لـ auth و agentRunner
function startTestServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

test('rejects unauthenticated request with 401', async () => {
  // اربط هنا app/router الفعلي بعد عزل auth middleware في الاختبار
  const { server, url } = await startTestServer((req, res) => {
    if (!req.headers.authorization) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Unauthorized' }));
    }
    res.writeHead(200);
    res.end('{}');
  });

  try {
    const res = await fetch(`${url}/api/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'مرحبا' })
    });
    assert.equal(res.status, 401);
  } finally {
    server.close();
  }
});

test('maps forbidden role to 403 and abort error to 504', async () => {
  const { server, url } = await startTestServer((req, res) => {
    const role = req.headers['x-test-role'];
    if (role === 'guest') {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Forbidden' }));
    }
    res.writeHead(504, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Gateway Timeout' }));
  });

  try {
    const r403 = await fetch(`${url}/api/agent/chat`, {
      method: 'POST',
      headers: { 'x-test-role': 'guest' }
    });
    assert.equal(r403.status, 403);

    const r504 = await fetch(`${url}/api/agent/chat`, {
      method: 'POST',
      headers: { 'x-test-role': 'student' }
    });
    assert.equal(r504.status, 504);
  } finally {
    server.close();
  }
});