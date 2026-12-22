/* Lớp lưu trữ an toàn cho Môi trường & Con người (HCMUT)
 * Bọc try/catch toàn bộ localStorage, tự fallback sang bộ nhớ RAM nếu bị chặn hoặc JSON lỗi.
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'mtcn_quiz_state_v1';
  var SCHEMA_VERSION = 1;
  var MAX_HISTORY = 20;
  var memoryFallback = null;

  function createDefaultState() {
    return {
      version: SCHEMA_VERSION,
      theme: 'light',
      practiceAnswers: {},
      wrongIds: [],
      examHistory: []
    };
  }

  function isPlainObject(val) {
    return val !== null && typeof val === 'object' && !Array.isArray(val);
  }

  function normalizeState(raw) {
    if (!isPlainObject(raw) || raw.version !== SCHEMA_VERSION) {
      return createDefaultState();
    }

    var state = createDefaultState();
    state.theme = raw.theme === 'dark' ? 'dark' : 'light';

    if (isPlainObject(raw.practiceAnswers)) {
      Object.keys(raw.practiceAnswers).forEach(function (k) {
        var id = Number(k);
        var entry = raw.practiceAnswers[k];
        if (
          Number.isInteger(id) &&
          id >= 1 &&
          isPlainObject(entry) &&
          Number.isInteger(entry.selected) &&
          entry.selected >= 0 &&
          entry.selected <= 3 &&
          typeof entry.isCorrect === 'boolean'
        ) {
          state.practiceAnswers[String(id)] = {
            selected: entry.selected,
            isCorrect: entry.isCorrect
          };
        }
      });
    }

    if (Array.isArray(raw.wrongIds)) {
      var seen = {};
      raw.wrongIds.forEach(function (item) {
        var id = Number(item);
        if (Number.isInteger(id) && id >= 1 && !seen[id]) {
          seen[id] = true;
          state.wrongIds.push(id);
        }
      });
      state.wrongIds.sort(function (a, b) { return a - b; });
    }

    if (Array.isArray(raw.examHistory)) {
      state.examHistory = raw.examHistory
        .filter(function (rec) {
          return (
            isPlainObject(rec) &&
            typeof rec.date === 'string' &&
            typeof rec.total === 'number' &&
            rec.total > 0 &&
            typeof rec.correct === 'number' &&
            rec.correct >= 0 &&
            typeof rec.score10 === 'number' &&
            typeof rec.durationSec === 'number'
          );
        })
        .slice(0, MAX_HISTORY);
    }

    return state;
  }

  function loadState() {
    if (memoryFallback) {
      return normalizeState(memoryFallback);
    }
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return createDefaultState();
      }
      return normalizeState(JSON.parse(raw));
    } catch (e) {
      return createDefaultState();
    }
  }

  function saveState(state) {
    var clean = normalizeState(state);
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      memoryFallback = null;
    } catch (e) {
      // Fallback sang RAM nếu trình duyệt chặn localStorage (ví dụ chế độ ẩn danh hoặc file:// nghiêm ngặt)
      memoryFallback = JSON.parse(JSON.stringify(clean));
    }
    return clean;
  }

  function recordPracticeAnswer(id, selected, isCorrect) {
    var state = loadState();
    state.practiceAnswers[String(id)] = {
      selected: selected,
      isCorrect: Boolean(isCorrect)
    };
    if (!isCorrect) {
      if (state.wrongIds.indexOf(id) === -1) {
        state.wrongIds.push(id);
        state.wrongIds.sort(function (a, b) { return a - b; });
      }
    }
    return saveState(state);
  }

  function addWrongIds(ids) {
    if (!Array.isArray(ids) || ids.length === 0) {
      return loadState();
    }
    var state = loadState();
    var changed = false;
    ids.forEach(function (id) {
      if (Number.isInteger(id) && id >= 1 && state.wrongIds.indexOf(id) === -1) {
        state.wrongIds.push(id);
        changed = true;
      }
    });
    if (changed) {
      state.wrongIds.sort(function (a, b) { return a - b; });
      return saveState(state);
    }
    return state;
  }

  function removeWrongId(id) {
    var state = loadState();
    var next = state.wrongIds.filter(function (x) { return x !== id; });
    if (next.length !== state.wrongIds.length) {
      state.wrongIds = next;
      return saveState(state);
    }
    return state;
  }

  function addExamResult(result) {
    var state = loadState();
    var entry = {
      date: result.date || new Date().toISOString(),
      total: result.total,
      correct: result.correct,
      score10: result.score10,
      durationSec: result.durationSec
    };
    state.examHistory.unshift(entry);
    if (state.examHistory.length > MAX_HISTORY) {
      state.examHistory = state.examHistory.slice(0, MAX_HISTORY);
    }
    return saveState(state);
  }

  function setTheme(theme) {
    var state = loadState();
    state.theme = theme === 'dark' ? 'dark' : 'light';
    return saveState(state);
  }

  function resetProgress() {
    var current = loadState();
    var next = createDefaultState();
    next.theme = current.theme;
    return saveState(next);
  }

  global.MTCNStorage = {
    STORAGE_KEY: STORAGE_KEY,
    loadState: loadState,
    saveState: saveState,
    recordPracticeAnswer: recordPracticeAnswer,
    addWrongIds: addWrongIds,
    removeWrongId: removeWrongId,
    addExamResult: addExamResult,
    setTheme: setTheme,
    resetProgress: resetProgress
  };
})(window);
