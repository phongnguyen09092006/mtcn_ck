/* Lõi xử lý trắc nghiệm thuần hàm (không đụng DOM) */
(function (global) {
  'use strict';

  function shuffleArray(items, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var copy = items.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function filterQuestionsByOrigin(questions, originFilter) {
    if (!originFilter || originFilter === 'all') {
      return questions.slice();
    }
    return questions.filter(function (q) {
      if (originFilter === 'original' || originFilter === 'expanded') {
        var origin = q.origin || (q.id <= 80 ? 'original' : 'expanded');
        return origin === originFilter;
      }
      return q.questionType === originFilter;
    });
  }

  function normalizeSearchText(text) {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  }

  function searchQuestions(questions, query) {
    var trimmed = String(query == null ? '' : query).trim();
    if (!trimmed) return questions.slice();

    if (/^#[0-9]+$/.test(trimmed)) {
      var id = Number(trimmed.slice(1));
      return questions.filter(function (q) {
        return q.id === id || q.sourceId === id;
      });
    }

    var keyword = normalizeSearchText(trimmed);
    function matches(text) {
      return typeof text === 'string' && normalizeSearchText(text).includes(keyword);
    }
    return questions.filter(function (q) {
      return String(q.id) === trimmed || String(q.sourceId) === trimmed ||
        matches(q.question) || q.options.some(matches) || matches(q.explanation) ||
        matches(q.source) || matches(q.updateNote);
    });
  }

  function createExamSession(questions, count, durationMinutes, rng) {
    var pickedCount = Math.min(Math.max(1, Number(count) || 20), questions.length);
    var selected = shuffleArray(questions, rng).slice(0, pickedCount);

    var items = selected.map(function (q) {
      // optionMap[displayIndex] = originalIndex
      var optionMap = shuffleArray([0, 1, 2, 3], rng);
      var displayOptions = optionMap.map(function (origIdx) {
        return q.options[origIdx];
      });
      var correctDisplayIndex = optionMap.indexOf(q.correctIndex);
      return {
        question: q,
        optionMap: optionMap,
        displayOptions: displayOptions,
        correctDisplayIndex: correctDisplayIndex
      };
    });

    return {
      id: 'exam_' + Date.now(),
      createdAt: new Date().toISOString(),
      total: items.length,
      durationSeconds: Math.max(60, Math.round((Number(durationMinutes) || 15) * 60)),
      items: items
    };
  }

  function gradeExamSession(session, userSelections, elapsedSeconds) {
    var selections = userSelections || {};
    var correct = 0;
    var wrong = 0;
    var unanswered = 0;
    var wrongQuestionIds = [];
    var details = [];

    session.items.forEach(function (item, index) {
      var rawPick = selections[index];
      var hasPick = Number.isInteger(rawPick) && rawPick >= 0 && rawPick <= 3;
      var isCorrect = hasPick && rawPick === item.correctDisplayIndex;

      if (!hasPick) {
        unanswered += 1;
        wrong += 1;
        wrongQuestionIds.push(item.question.id);
      } else if (isCorrect) {
        correct += 1;
      } else {
        wrong += 1;
        wrongQuestionIds.push(item.question.id);
      }

      details.push({
        index: index,
        question: item.question,
        displayOptions: item.displayOptions,
        selectedDisplayIndex: hasPick ? rawPick : null,
        selectedOriginalIndex: hasPick ? item.optionMap[rawPick] : null,
        correctDisplayIndex: item.correctDisplayIndex,
        isCorrect: isCorrect,
        isUnanswered: !hasPick
      });
    });

    var total = session.total || session.items.length || 1;
    var score10 = Math.round((correct / total) * 100) / 10;

    return {
      correct: correct,
      wrong: wrong,
      unanswered: unanswered,
      total: total,
      score10: score10,
      elapsedSeconds: Math.max(0, Math.round(Number(elapsedSeconds) || 0)),
      wrongQuestionIds: wrongQuestionIds,
      details: details
    };
  }

  function formatTime(seconds) {
    var safe = Math.max(0, Math.floor(Number(seconds) || 0));
    var mins = Math.floor(safe / 60);
    var secs = safe % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  global.MTCNEngine = {
    shuffleArray: shuffleArray,
    filterQuestionsByOrigin: filterQuestionsByOrigin,
    searchQuestions: searchQuestions,
    createExamSession: createExamSession,
    gradeExamSession: gradeExamSession,
    formatTime: formatTime
  };
})(window);
