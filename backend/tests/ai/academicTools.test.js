const test = require('node:test');
const assert = require('node:assert/strict');

const REAL_USER_ID = '11111111-1111-4111-8111-111111111111';
const FORGED_USER_ID = '22222222-2222-4222-8222-222222222222';

function tryMockModule(relPath, exportsObj) {
  try {
    const resolved = require.resolve(relPath);
    require.cache[resolved] = {
      id: resolved,
      filename: resolved,
      loaded: true,
      exports: exportsObj,
    };
    return true;
  } catch {
    return false;
  }
}

function loadToolsWithDbMock(queryImpl) {
  const toolsPath = require.resolve('../../src/ai/academicTools');
  delete require.cache[toolsPath];

  const poolMock = {
    query: queryImpl,
    connect: async () => ({
      query: queryImpl,
      release: () => {},
    }),
  };

  const dbCandidates = [
    '../../src/db',
    '../../src/db/pool',
    '../../src/config/db',
    '../../src/config/database',
    '../../src/database',
  ];

  for (const candidate of dbCandidates) {
    tryMockModule(candidate, {
      pool: poolMock,
      db: poolMock,
      query: queryImpl,
      default: poolMock,
    });
  }

  return require('../../src/ai/academicTools');
}

function isDeniedResult(value) {
  if (!value || typeof value !== 'object') return false;
  if (value.ok === false || value.denied === true || value.authorized === false) return true;
  if (value.error) return true;
  return /role|forbidden|denied|unauthorized|permission/i.test(JSON.stringify(value));
}

test('student cannot access admin-only tool definitions', () => {
  const toolsMod = loadToolsWithDbMock(async () => ({ rows: [] }));
  const studentTools = toolsMod
    .getToolsForRole('student')
    .map((t) => t.function?.name || t.name);

  assert.ok(!studentTools.includes('get_system_sections_overview'));
});

test('executeTool rejects unauthorized role and invalid JSON arguments', async () => {
  const toolsMod = loadToolsWithDbMock(async () => ({ rows: [] }));
  const ctx = { role: 'student', userId: REAL_USER_ID };

  let roleRejected = false;
  try {
    const res = await toolsMod.executeTool('get_system_sections_overview', '{}', ctx);
    roleRejected = isDeniedResult(res);
  } catch (err) {
    roleRejected = /role|forbidden|denied|unauthorized|permission/i.test(err?.message || '');
  }
  assert.ok(roleRejected, 'Expected unauthorized role call to be denied or throw');

  let invalidJsonHandled = false;
  try {
    const res = await toolsMod.executeTool('get_my_enrolled_courses', '{broken', ctx);
    invalidJsonHandled = isDeniedResult(res) || res === undefined;
  } catch {
    invalidJsonHandled = true;
  }
  assert.ok(invalidJsonHandled, 'Expected invalid JSON arguments to fail or return an error object');
});

test('executeTool scopes queries to ctx.userId rather than forged args', async () => {
  const seenCalls = [];
  const toolsMod = loadToolsWithDbMock(async (sql, params) => {
    seenCalls.push({ sql, params });
    return { rows: [] };
  });

  const res = await toolsMod.executeTool(
    'get_my_enrolled_courses',
    JSON.stringify({ userId: FORGED_USER_ID }),
    { role: 'student', userId: REAL_USER_ID }
  );

  const serialized = JSON.stringify(res ?? '');
  assert.ok(!serialized.includes(FORGED_USER_ID), 'Forged userId must not leak into tool output');

  for (const call of seenCalls) {
    if (Array.isArray(call.params)) {
      assert.ok(!call.params.includes(FORGED_USER_ID), 'Forged userId must not be passed to SQL query');
    }
  }
});