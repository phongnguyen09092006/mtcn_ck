/**
 * Unit tests for storage.js and quiz-engine.js (MTCN Quiz Expansion).
 * Run: node --test web-on-thi/tests/test_logic.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, '..');

function loadBrowserContext({ blockStorage = false, initialRaw = null } = {}) {
  const store = new Map();
  if (initialRaw !== null) {
    store.set('mtcn_quiz_state_v1', initialRaw);
  }
  const localStorage = blockStorage
    ? {
        getItem() { throw new Error('Blocked'); },
        setItem() { throw new Error('Blocked'); },
        removeItem() { throw new Error('Blocked'); }
      }
    : {
        getItem(k) { return store.has(k) ? store.get(k) : null; },
        setItem(k, v) { store.set(k, String(v)); },
        removeItem(k) { store.delete(k); }
      };

  const sandbox = {
    localStorage,
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    Number,
    String,
    Boolean
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  for (const rel of ['js/questions.js', 'js/storage.js', 'js/quiz-engine.js']) {
    const code = fs.readFileSync(path.join(WEB_DIR, rel), 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  }
  return { sandbox, store };
}

const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

test('MTCNStorage persists practiceAnswers and wrongIds for id > 80', () => {
  const { sandbox } = loadBrowserContext();
  const { MTCNStorage } = sandbox;

  MTCNStorage.recordPracticeAnswer(1, 0, true);
  MTCNStorage.recordPracticeAnswer(155, 2, false);
  MTCNStorage.addWrongIds([99, 180, 155]);

  const reloaded = plain(MTCNStorage.loadState());
  assert.deepEqual(reloaded.practiceAnswers['1'], { selected: 0, isCorrect: true });
  assert.deepEqual(reloaded.practiceAnswers['155'], { selected: 2, isCorrect: false });
  assert.deepEqual(reloaded.wrongIds, [99, 155, 180]);

  MTCNStorage.removeWrongId(155);
  assert.deepEqual(plain(MTCNStorage.loadState()).wrongIds, [99, 180]);
});

test('MTCNStorage stays backward-compatible with v1 progress and corrupted JSON', () => {
  const legacyV1 = JSON.stringify({
    version: 1,
    theme: 'dark',
    practiceAnswers: { '45': { selected: 1, isCorrect: false } },
    wrongIds: [45],
    examHistory: []
  });
  const ctx1 = loadBrowserContext({ initialRaw: legacyV1 });
  const loaded = plain(ctx1.sandbox.MTCNStorage.loadState());
  assert.equal(loaded.theme, 'dark');
  assert.deepEqual(loaded.wrongIds, [45]);

  const ctx2 = loadBrowserContext({ initialRaw: '{broken json' });
  const fallback = plain(ctx2.sandbox.MTCNStorage.loadState());
  assert.equal(fallback.theme, 'light');
  assert.deepEqual(fallback.wrongIds, []);
});

test('MTCNStorage falls back to RAM cleanly when localStorage throws', () => {
  const { sandbox } = loadBrowserContext({ blockStorage: true });
  const { MTCNStorage } = sandbox;

  MTCNStorage.recordPracticeAnswer(120, 3, false);
  const state = plain(MTCNStorage.loadState());
  assert.deepEqual(state.practiceAnswers['120'], { selected: 3, isCorrect: false });
  assert.deepEqual(state.wrongIds, [120]);
});

test('MTCNEngine.filterQuestionsByOrigin filters all, original, expanded, and questionType', () => {
  const { sandbox } = loadBrowserContext();
  const { MTCNEngine, MTCN_QUESTIONS } = sandbox;

  assert.equal(typeof MTCNEngine.filterQuestionsByOrigin, 'function', 'MTCNEngine.filterQuestionsByOrigin must be exported');

  const all = MTCNEngine.filterQuestionsByOrigin(MTCN_QUESTIONS, 'all');
  const orig = MTCNEngine.filterQuestionsByOrigin(MTCN_QUESTIONS, 'original');
  const exp = MTCNEngine.filterQuestionsByOrigin(MTCN_QUESTIONS, 'expanded');
  const detail = MTCNEngine.filterQuestionsByOrigin(MTCN_QUESTIONS, 'detail');
  const negative = MTCNEngine.filterQuestionsByOrigin(MTCN_QUESTIONS, 'negative');
  const scenario = MTCNEngine.filterQuestionsByOrigin(MTCN_QUESTIONS, 'scenario');
  const compareOrder = MTCNEngine.filterQuestionsByOrigin(MTCN_QUESTIONS, 'compare_order');

  assert.equal(all.length, MTCN_QUESTIONS.length);
  assert.equal(orig.length, 80);
  assert.ok(exp.length >= 100, `Expected >=100 expanded questions, got ${exp.length}`);
  assert.equal(orig.length + exp.length, all.length);
  assert.equal(detail.length + negative.length + scenario.length + compareOrder.length, exp.length);
});

test('MTCNEngine.createExamSession & gradeExamSession work accurately with expanded pool', () => {
  const { sandbox } = loadBrowserContext();
  const { MTCNEngine, MTCN_QUESTIONS } = sandbox;

  const expPool = MTCNEngine.filterQuestionsByOrigin(MTCN_QUESTIONS, 'expanded');
  const session = MTCNEngine.createExamSession(expPool, 40, 30, () => 0.42);
  assert.equal(session.total, 40);
  assert.equal(session.durationSeconds, 1800);

  // Answer first 20 correctly via correctDisplayIndex, next 10 wrongly, leave 10 unanswered
  const selections = {};
  for (let i = 0; i < 20; i++) {
    selections[i] = session.items[i].correctDisplayIndex;
  }
  for (let i = 20; i < 30; i++) {
    selections[i] = (session.items[i].correctDisplayIndex + 1) % 4;
  }

  const grade = MTCNEngine.gradeExamSession(session, selections, 500);
  assert.equal(grade.correct, 20);
  assert.equal(grade.wrong, 20);
  assert.equal(grade.unanswered, 10);
  assert.equal(grade.score10, 5.0);
  assert.equal(grade.wrongQuestionIds.length, 20);
  assert.ok(grade.wrongQuestionIds.every((id) => id > 80));
});

test('MTCNEngine.searchQuestions supports accent-insensitive text and #id/sourceId lookup', () => {
  const { sandbox } = loadBrowserContext();
  const { MTCNEngine, MTCN_QUESTIONS } = sandbox;

  assert.equal(typeof MTCNEngine.searchQuestions, 'function', 'MTCNEngine.searchQuestions must be exported');

  assert.equal(MTCNEngine.searchQuestions(MTCN_QUESTIONS, '').length, MTCN_QUESTIONS.length);
  assert.equal(MTCNEngine.searchQuestions(MTCN_QUESTIONS, '   ').length, MTCN_QUESTIONS.length);

  const ozone = MTCNEngine.searchQuestions(MTCN_QUESTIONS, 'tang ozone');
  assert.ok(ozone.length >= 2, `Expected >=2 matches for 'tang ozone', got ${ozone.length}`);

  const pccc = MTCNEngine.searchQuestions(MTCN_QUESTIONS, 'PHONG CHAY');
  assert.ok(pccc.length >= 2, `Expected >=2 matches for 'PHONG CHAY', got ${pccc.length}`);

  const byHash = MTCNEngine.searchQuestions(MTCN_QUESTIONS, '#38');
  assert.ok(byHash.some((q) => q.id === 38), 'Expected #38 to include original Q38');
  assert.ok(byHash.some((q) => q.id > 80 && q.sourceId === 38), 'Expected #38 to include expanded questions from sourceId 38');

  const byId = MTCNEngine.searchQuestions(MTCN_QUESTIONS, '150');
  assert.ok(byId.some((q) => q.id === 150), 'Expected numeric query 150 to include Q150');

  const none = MTCNEngine.searchQuestions(MTCN_QUESTIONS, 'khong-ton-tai-xyz-999');
  assert.equal(none.length, 0);
});
