const test = require('node:test');
const assert = require('node:assert/strict');

function resolveRunnerFn(mod) {
  if (typeof mod === 'function') return mod;
  if (mod && typeof mod.runAgent === 'function') return mod.runAgent;
  if (mod && typeof mod.runAcademicAgent === 'function') return mod.runAcademicAgent;
  if (mod && typeof mod.runAgentLoop === 'function') return mod.runAgentLoop;
  if (mod && typeof mod.run === 'function') return mod.run;

  const keys = mod && typeof mod === 'object' ? Object.keys(mod).join(', ') : typeof mod;
  throw new Error(`Could not resolve runner function from agentRunner exports: [${keys}]`);
}

function loadAgentRunnerWithMocks({
  createCompletion,
  executeTool,
  getToolsForRole = () => []
}) {
  const runnerPath = require.resolve('../../src/ai/agentRunner');
  const groqPath = require.resolve('../../src/ai/groqService');
  const toolsPath = require.resolve('../../src/ai/academicTools');

  delete require.cache[runnerPath];

  require.cache[groqPath] = {
    id: groqPath,
    filename: groqPath,
    loaded: true,
    exports: {
      getGroqModel: () => 'openai/gpt-oss-120b',
      createCompletion,
      chatCompletion: createCompletion,
      createChatCompletion: createCompletion,
      getGroqClient: () => ({
        chat: {
          completions: {
            create: createCompletion
          }
        }
      })
    }
  };

  require.cache[toolsPath] = {
    id: toolsPath,
    filename: toolsPath,
    loaded: true,
    exports: {
      getToolsForRole,
      executeTool,
      runAcademicTool: executeTool
    }
  };

  const loaded = require('../../src/ai/agentRunner');
  return resolveRunnerFn(loaded);
}

test('runs tool call then returns final reply', async () => {
  let calls = 0;
  const runAgent = loadAgentRunnerWithMocks({
    createCompletion: async () => {
      calls += 1;
      if (calls === 1) {
        return {
          choices: [{
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [{
                id: 'call_1',
                type: 'function',
                function: {
                  name: 'get_my_enrolled_courses',
                  arguments: '{}'
                }
              }]
            }
          }],
          usage: { prompt_tokens: 50, completion_tokens: 15 }
        };
      }
      return {
        choices: [{ message: { role: 'assistant', content: 'لديك 4 مواد مسجلة.' } }],
        usage: { prompt_tokens: 90, completion_tokens: 20 }
      };
    },
    executeTool: async (name, args, ctx) => {
      assert.equal(name, 'get_my_enrolled_courses');
      assert.equal(ctx.userId, 'stu-1');
      return { courses: ['IT-CS-C01'] };
    }
  });

  const result = await runAgent({
    message: 'ما موادي؟',
    history: [],
    role: 'student',
    userId: 'stu-1'
  });

  assert.equal(result.reply, 'لديك 4 مواد مسجلة.');
  assert.equal(calls, 2);
});

test('handles invalid JSON in tool arguments without crashing', async () => {
  let calls = 0;
  const runAgent = loadAgentRunnerWithMocks({
    createCompletion: async () => {
      calls += 1;
      if (calls === 1) {
        return {
          choices: [{
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [{
                id: 'call_bad',
                type: 'function',
                function: { name: 'get_my_attendance_summary', arguments: '{broken' }
              }]
            }
          }]
        };
      }
      return { choices: [{ message: { role: 'assistant', content: 'تعذر قراءة المعطيات.' } }] };
    },
    executeTool: async () => {
      throw new Error('executeTool should not run on invalid JSON');
    }
  });

  const result = await runAgent({
    message: 'حضوري',
    history: [],
    role: 'student',
    userId: 'stu-1'
  });

  assert.ok(typeof result.reply === 'string' && result.reply.length > 0);
});

test('propagates timeout/abort error cleanly', async () => {
  const runAgent = loadAgentRunnerWithMocks({
    createCompletion: async () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    },
    executeTool: async () => ({})
  });

  await assert.rejects(
    () => runAgent({ message: 'اختبار', history: [], role: 'student', userId: 'stu-1' }),
    (err) => err.name === 'AbortError' || err.status === 504
  );
});

test('handles empty assistant content gracefully', async () => {
  const runAgent = loadAgentRunnerWithMocks({
    createCompletion: async () => ({
      choices: [{ message: { role: 'assistant', content: '' } }],
      usage: {
        prompt_tokens: 40,
        completion_tokens: 12,
        completion_tokens_details: { reasoning_tokens: 12 }
      }
    }),
    executeTool: async () => ({})
  });

  const result = await runAgent({
    message: 'ملخص',
    history: [],
    role: 'student',
    userId: 'stu-1'
  });

  assert.ok(result && typeof result.reply === 'string');
});