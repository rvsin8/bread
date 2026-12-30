const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../routes/api/expenses.js'), 'utf8');
function loadRoute(result) {
  const handlers = {};
  const router = {
    get() {}, post() {},
    delete(route, handler) { handlers[route] = handler; }
  };
  let calledId;
  const model = {
    findByIdAndRemove(id) { calledId = id; return result(); }
  };
  const mod = { exports: {} };
  const mocks = {
    express: { Router: () => router },
    '../../models/Expense': model,
    mongoose: {}
  };
  vm.runInNewContext(source, {
    require(name) {
      assert.ok(Object.hasOwn(mocks, name), 'unexpected import: ' + name);
      return mocks[name];
    },
    module: mod
  });
  return { handler: handlers['/delete/:expenseId'], id: () => calledId };
}

for (const [label, result, expectedCode, expectedMessage] of [
  ['success', () => Promise.resolve({id:'demo'}), 200, 'Expenses successfully deleted'],
  ['absent', () => Promise.resolve(null), 404, 'Expenses not found'],
  ['model rejection', () => Promise.reject(new Error('private db failure')), 400, 'Could not delete expense']
]) {
  test(label + ': one response and no erroneous secondary save', async () => {
    const {handler, id} = loadRoute(result);
    const replies = [];
    let status = 200;
    const res = {
      status(code) { status = code; return this; },
      send(body) { replies.push({status, message:body.message}); return this; },
      json(body) { replies.push({status, message:body.message}); return this; }
    };
    handler({params:{expenseId:'synthetic-id'}}, res);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(id(), 'synthetic-id');
    assert.deepEqual(replies, [{status:expectedCode,message:expectedMessage}]);
  });
}
