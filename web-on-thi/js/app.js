/* Bộ điều khiển giao diện chính — Môi trường & Con người (HCMUT)
 * Render bằng DOM API và textContent.
 */
(function () {
  'use strict';

  var QUESTIONS = Array.isArray(window.MTCN_QUESTIONS) ? window.MTCN_QUESTIONS : [];
  var Storage = window.MTCNStorage;
  var Engine = window.MTCNEngine;
  var questionsById = new Map(QUESTIONS.map(function (q) { return [q.id, q]; }));

  var OPTION_LETTERS = ['A', 'B', 'C', 'D'];
  var CHAPTER_LABELS = {
    0: 'Ngoài slide / Luật PCCC',
    1: 'Chương 1',
    2: 'Chương 2',
    3: 'Chương 3',
    4: 'Chương 4',
    5: 'Chương 5'
  };

  var state = Storage.loadState();
  var activeView = 'practice'; // 'practice' | 'exam' | 'wrong'

  // Practice UI state
  var practiceCurrentId = QUESTIONS.length > 0 ? QUESTIONS[0].id : 1;
  var practiceOrder = QUESTIONS;

  // Exam UI state
  var selectedPreset = { count: 20, minutes: 15 };
  var examSession = null;
  /** @type {Record<number, number>} */
  var examSelections = {};
  var examCurrentIndex = 0;
  var examRemainingSec = 0;
  var examTimerId = null;
  var examResult = null;
  var examReviewFilter = 'all'; // 'all' | 'wrong'

  // Wrong Review UI state
  /** @type {number[]} */
  var wrongIds = [];
  var wrongCurrentIdx = 0;
  /** @type {Record<number, number>} */
  var wrongTempAnswers = {};

  // Modal callback
  var modalConfirmAction = null;

  // DOM Cache
  var els = {
    brandSub: document.getElementById('brand-sub'),
    tabs: Array.prototype.slice.call(document.querySelectorAll('.tab-btn')),
    views: {
      practice: document.getElementById('view-practice'),
      exam: document.getElementById('view-exam'),
      wrong: document.getElementById('view-wrong')
    },
    wrongBadge: document.getElementById('wrong-badge'),
    btnTheme: document.getElementById('btn-theme'),
    btnReset: document.getElementById('btn-reset'),

    // Practice
    statDone: document.getElementById('stat-done'),
    statCorrect: document.getElementById('stat-correct'),
    statWrong: document.getElementById('stat-wrong'),
    progressFill: document.getElementById('progress-fill'),
    progressPct: document.getElementById('progress-pct'),
    filterSearch: /** @type {HTMLInputElement} */ (document.getElementById('filter-search')),
    filterChapter: /** @type {HTMLSelectElement} */ (document.getElementById('filter-chapter')),
    filterOrigin: /** @type {HTMLSelectElement} */ (document.getElementById('filter-origin')),
    filterStatus: /** @type {HTMLSelectElement} */ (document.getElementById('filter-status')),
    btnShufflePractice: document.getElementById('btn-shuffle-practice'),
    practiceCount: document.getElementById('practice-count'),
    practiceCardHost: document.getElementById('practice-card-host'),
    practiceGrid: document.getElementById('practice-grid'),

    // Exam
    examSetup: document.getElementById('exam-setup'),
    examOrigin: /** @type {HTMLSelectElement} */ (document.getElementById('exam-origin')),
    examPoolInfo: document.getElementById('exam-pool-info'),
    examActive: document.getElementById('exam-active'),
    examResultWrap: document.getElementById('exam-result'),
    presetCards: Array.prototype.slice.call(document.querySelectorAll('.preset-card')),
    btnStartExam: document.getElementById('btn-start-exam'),
    examHistoryHost: document.getElementById('exam-history-host'),
    examTimer: document.getElementById('exam-timer'),
    examTimerText: document.getElementById('exam-timer-text'),
    examAnsweredText: document.getElementById('exam-answered-text'),
    btnExitExam: document.getElementById('btn-exit-exam'),
    btnSubmitExam: document.getElementById('btn-submit-exam'),
    examCardHost: document.getElementById('exam-card-host'),
    examGrid: document.getElementById('exam-grid'),
    examResultHost: document.getElementById('exam-result-host'),

    // Wrong
    wrongHost: document.getElementById('wrong-host'),
    wrongShortcuts: document.getElementById('wrong-shortcuts'),

    // Modal
    modal: document.getElementById('confirm-modal'),
    modalTitle: document.getElementById('modal-title'),
    modalDesc: document.getElementById('modal-desc'),
    modalCancel: document.getElementById('modal-cancel'),
    modalConfirm: document.getElementById('modal-confirm')
  };

  /* ---------- Safe DOM Helpers ---------- */

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var val = attrs[key];
        if (val === null || val === undefined || val === false) {
          return;
        }
        if (key === 'className') {
          node.className = val;
        } else if (key === 'text') {
          node.textContent = val;
        } else if (key === 'onClick' && typeof val === 'function') {
          node.addEventListener('click', val);
        } else if (key === 'disabled') {
          node.disabled = Boolean(val);
        } else {
          node.setAttribute(key, String(val));
        }
      });
    }
    if (Array.isArray(children)) {
      children.forEach(function (child) {
        if (child === null || child === undefined || child === false) {
          return;
        }
        if (typeof child === 'string' || typeof child === 'number') {
          node.appendChild(document.createTextNode(String(child)));
        } else {
          node.appendChild(child);
        }
      });
    }
    return node;
  }

  function svgIcon(name, size) {
    var ns = 'http://www.w3.org/2000/svg';
    var s = size || 16;
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(s));
    svg.setAttribute('height', String(s));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    var shapes = {
      check: [['polyline', { points: '20 6 9 17 4 12' }]],
      x: [
        ['line', { x1: '18', y1: '6', x2: '6', y2: '18' }],
        ['line', { x1: '6', y1: '6', x2: '18', y2: '18' }]
      ],
      alert: [
        ['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z' }],
        ['line', { x1: '12', y1: '9', x2: '12', y2: '13' }],
        ['line', { x1: '12', y1: '17', x2: '12.01', y2: '17' }]
      ],
      book: [
        ['path', { d: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20' }],
        ['path', { d: 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z' }]
      ],
      left: [['polyline', { points: '15 18 9 12 15 6' }]],
      right: [['polyline', { points: '9 18 15 12 9 6' }]],
      refresh: [
        ['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }],
        ['path', { d: 'M3 3v5h5' }]
      ],
      award: [
        ['circle', { cx: '12', cy: '8', r: '6' }],
        ['path', { d: 'M15.477 12.89 17 22l-5-3-5 3 1.523-9.11' }]
      ]
    };

    var list = shapes[name] || shapes.book;
    list.forEach(function (pair) {
      var node = document.createElementNS(ns, pair[0]);
      Object.keys(pair[1]).forEach(function (k) {
        node.setAttribute(k, pair[1][k]);
      });
      svg.appendChild(node);
    });
    return svg;
  }

  function buildQuestionChips(q) {
    var chips = [el('span', { className: 'chip', text: CHAPTER_LABELS[q.chapter] || 'Tổng hợp' })];
    if (q.origin === 'expanded') {
      var type = Array.from(els.filterOrigin.options).find(function (option) {
        return option.value === q.questionType;
      });
      chips.push(el('span', { className: 'chip chip-type', text: type ? type.textContent : 'Mở rộng' }));
      chips.push(el('button', {
        type: 'button',
        className: 'chip chip-link',
        title: 'Mở câu gốc #' + q.sourceId,
        text: 'Từ câu gốc #' + q.sourceId,
        onClick: function () { openOriginalQuestion(q.sourceId); }
      }));
    }
    if (q.updateNote) {
      chips.push(el('span', { className: 'chip chip-amber', text: 'Có cập nhật' }));
    }
    return el('div', { className: 'q-chips' }, chips);
  }

  // Chỉ cuộn lưới số, giữ nguyên vị trí trang khi chuyển câu bằng phím tắt.
  function showCurrentNumber(grid) {
    var current = grid.querySelector('.is-current');
    if (!current) return;
    var top = current.offsetTop - 4;
    var bottom = current.offsetTop + current.offsetHeight + 4;
    if (top < grid.scrollTop) {
      grid.scrollTop = top;
    } else if (bottom > grid.scrollTop + grid.clientHeight) {
      grid.scrollTop = bottom - grid.clientHeight;
    }
  }

  function revealQuestion() {
    var heading = els.views[activeView].querySelector('.quiz-card-header, .empty-state');
    if (heading) heading.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- Theme ---------- */

  function applyTheme(theme) {
    var isDark = theme === 'dark';
    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
      els.btnTheme.setAttribute('aria-label', 'Chuyển sang giao diện sáng');
    } else {
      document.documentElement.removeAttribute('data-theme');
      els.btnTheme.setAttribute('aria-label', 'Chuyển sang giao diện tối');
    }
  }

  function toggleTheme() {
    var next = state.theme === 'dark' ? 'light' : 'dark';
    state = Storage.setTheme(next);
    applyTheme(state.theme);
  }

  /* ---------- Modal ---------- */

  function openModal(title, desc, confirmLabel, onConfirm) {
    els.modalTitle.textContent = title;
    els.modalDesc.textContent = desc;
    els.modalConfirm.textContent = confirmLabel || 'Đồng ý';
    modalConfirmAction = onConfirm;
    els.modal.hidden = false;
    els.modalConfirm.focus();
  }

  function closeModal() {
    els.modal.hidden = true;
    modalConfirmAction = null;
  }

  /* ---------- View Switching ---------- */

  function stopExamTimer() {
    if (examTimerId !== null) {
      window.clearInterval(examTimerId);
      examTimerId = null;
    }
  }

  function performSwitchView(nextView) {
    activeView = nextView;
    els.tabs.forEach(function (tab) {
      var isActive = tab.getAttribute('data-view') === nextView;
      tab.classList.toggle('is-active', isActive);
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    Object.keys(els.views).forEach(function (k) {
      els.views[k].hidden = k !== nextView;
    });

    if (nextView === 'practice') {
      renderPractice();
    } else if (nextView === 'exam') {
      renderExamView();
    } else if (nextView === 'wrong') {
      renderWrongView();
    }
  }

  function requestSwitchView(nextView) {
    if (nextView === activeView) {
      return;
    }
    if (activeView === 'exam' && examSession && !examResult) {
      openModal(
        'Rời khỏi bài thi đang làm?',
        'Tiến độ bài thi thử hiện tại sẽ bị hủy và đồng hồ sẽ dừng lại.',
        'Rời bài thi',
        function () {
          stopExamTimer();
          examSession = null;
          examSelections = {};
          examResult = null;
          performSwitchView(nextView);
        }
      );
      return;
    }
    performSwitchView(nextView);
  }

  function updateWrongBadge() {
    // Giữ tiến độ của ID ngoài ngân hàng trong storage, chỉ hiển thị các câu có sẵn.
    wrongIds = state.wrongIds.filter(function (id) { return questionsById.has(id); });
    var count = wrongIds.length;
    els.wrongBadge.textContent = String(count);
    els.wrongBadge.classList.toggle('has-items', count > 0);
  }

  /* ---------- Shared Feedback Builder ---------- */

  function buildFeedbackBox(q, isCorrect, extraHeaderText) {
    var box = el('div', {
      className: 'feedback-box ' + (isCorrect ? 'is-correct' : 'is-wrong')
    });

    var status = el('div', { className: 'feedback-status' }, [
      svgIcon(isCorrect ? 'check' : 'x', 18),
      el('span', {
        text: extraHeaderText || (isCorrect ? 'Chính xác' : 'Chưa đúng — xem giải thích bên dưới')
      })
    ]);
    box.appendChild(status);

    box.appendChild(el('p', { className: 'feedback-text', text: q.explanation }));
    box.appendChild(el('div', { className: 'feedback-source' }, [
      svgIcon('book', 14),
      el('span', { text: 'Nguồn: ' + q.source })
    ]));

    if (q.updateNote) {
      box.appendChild(buildUpdateNote(q.updateNote));
    }
    return box;
  }

  function buildUpdateNote(text) {
    return el('div', { className: 'update-note', role: 'note' }, [
      el('div', { className: 'update-note-title' }, [
        svgIcon('alert', 14),
        el('span', { text: 'Kiến thức cập nhật' })
      ]),
      el('p', { className: 'update-note-text', text: text })
    ]);
  }

  /* ---------- VIEW 1: PRACTICE ---------- */

  function matchesPracticeChapter(q) {
    return els.filterChapter.value === 'all' || String(q.chapter) === els.filterChapter.value;
  }

  function matchesPracticeStatus(q) {
    var ans = state.practiceAnswers[String(q.id)];
    switch (els.filterStatus.value) {
      case 'unanswered': return !ans;
      case 'correct': return Boolean(ans && ans.isCorrect);
      case 'wrong': return Boolean(ans && !ans.isCorrect);
      case 'updated': return Boolean(q.updateNote);
      default: return true;
    }
  }

  function getFilteredPracticeQuestions() {
    var pool = Engine.filterQuestionsByOrigin(practiceOrder, els.filterOrigin.value);
    var filtered = pool.filter(function (q) {
      return matchesPracticeChapter(q) && matchesPracticeStatus(q);
    });
    return Engine.searchQuestions(filtered, els.filterSearch.value);
  }

  function refreshPracticeFilters() {
    // Lọc trên một thứ tự cố định để việc trả lời không trộn lại các câu còn lại.
    var shuffle = els.btnShufflePractice.getAttribute('aria-pressed') === 'true';
    practiceOrder = shuffle ? Engine.shuffleArray(QUESTIONS) : QUESTIONS;
    if (shuffle) practiceCurrentId = null;
    renderPractice();
  }

  function openOriginalQuestion(id) {
    var original = questionsById.get(id);
    if (!original) return;
    if (!matchesPracticeChapter(original)) els.filterChapter.value = 'all';
    if (!matchesPracticeStatus(original)) els.filterStatus.value = 'all';
    if (!Engine.filterQuestionsByOrigin([original], els.filterOrigin.value).length) {
      els.filterOrigin.value = 'all';
    }
    if (!Engine.searchQuestions([original], els.filterSearch.value).length) {
      els.filterSearch.value = '';
    }
    practiceCurrentId = id;
    performSwitchView('practice');
    els.practiceCardHost.querySelector('h2').focus({ preventScroll: true });
    revealQuestion();
  }

  function renderPracticeStats() {
    var keys = Object.keys(state.practiceAnswers).filter(function (key) {
      return questionsById.has(Number(key));
    });
    var done = keys.length;
    var correct = 0;
    keys.forEach(function (k) {
      if (state.practiceAnswers[k].isCorrect) {
        correct += 1;
      }
    });
    var wrong = done - correct;
    var pct = QUESTIONS.length > 0 ? Math.round((done / QUESTIONS.length) * 100) : 0;

    els.statDone.textContent = done + '/' + QUESTIONS.length;
    els.statCorrect.textContent = String(correct);
    els.statWrong.textContent = String(wrong);
    els.progressFill.style.width = pct + '%';
    els.progressPct.textContent = pct + '%';
  }

  function selectPracticeOption(question, optionIndex) {
    if (state.practiceAnswers[String(question.id)]) {
      return;
    }
    var isCorrect = optionIndex === question.correctIndex;
    state = Storage.recordPracticeAnswer(question.id, optionIndex, isCorrect);
    updateWrongBadge();
    renderPractice();
  }

  function retryPracticeQuestion(questionId) {
    var copy = Storage.loadState();
    delete copy.practiceAnswers[String(questionId)];
    state = Storage.saveState(copy);
    renderPractice();
  }

  function renderPractice() {
    renderPracticeStats();
    updateWrongBadge();

    var list = getFilteredPracticeQuestions();
    els.practiceCount.textContent = '(' + list.length + ')';
    clearNode(els.practiceGrid);
    clearNode(els.practiceCardHost);

    if (list.length === 0) {
      els.practiceCardHost.appendChild(
        el('div', { className: 'empty-state' }, [
          el('div', { className: 'empty-icon' }, [svgIcon('book', 24)]),
          el('h2', { text: 'Không có câu hỏi khớp bộ lọc' }),
          el('p', { text: 'Hãy thử từ khóa khác hoặc thay đổi bộ lọc để tiếp tục luyện tập.' }),
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            text: 'Xóa bộ lọc',
            onClick: function () {
              els.filterChapter.value = 'all';
              els.filterOrigin.value = 'all';
              els.filterStatus.value = 'all';
              els.filterSearch.value = '';
              refreshPracticeFilters();
            }
          })
        ])
      );
      return;
    }

    var currentIdx = list.findIndex(function (q) { return q.id === practiceCurrentId; });
    if (currentIdx === -1) {
      currentIdx = 0;
      practiceCurrentId = list[0].id;
    }
    var q = list[currentIdx];
    var ans = state.practiceAnswers[String(q.id)];

    // Card
    var card = el('article', { className: 'quiz-card' });
    card.appendChild(
      el('div', { className: 'quiz-card-header' }, [
        el('span', { className: 'q-number', text: 'Câu ' + q.id + ' / ' + QUESTIONS.length }),
        buildQuestionChips(q)
      ])
    );

    card.appendChild(el('h2', { className: 'q-text', tabindex: '-1', text: q.question }));

    var optionsList = el('div', { className: 'options-list', role: 'group', 'aria-label': 'Các phương án trả lời' });
    q.options.forEach(function (optText, idx) {
      var cls = 'option-btn';
      if (ans) {
        if (idx === q.correctIndex) {
          cls += ' is-correct';
        } else if (idx === ans.selected && !ans.isCorrect) {
          cls += ' is-wrong';
        }
      }
      var btn = el('button', {
        type: 'button',
        className: cls,
        disabled: Boolean(ans),
        onClick: function () { selectPracticeOption(q, idx); }
      }, [
        el('span', { className: 'option-key', text: OPTION_LETTERS[idx] }),
        el('span', { className: 'option-label', text: optText })
      ]);
      optionsList.appendChild(btn);
    });
    card.appendChild(optionsList);

    if (ans) {
      card.appendChild(buildFeedbackBox(q, ans.isCorrect));
    }

    var footerLeft = el('div', { className: 'nav-pair' }, [
      el('button', {
        type: 'button',
        className: 'btn btn-outline',
        disabled: currentIdx === 0,
        onClick: function () {
          practiceCurrentId = list[currentIdx - 1].id;
          renderPractice();
          revealQuestion();
        }
      }, [svgIcon('left', 16), el('span', { text: 'Câu trước' })]),
      el('button', {
        type: 'button',
        className: 'btn btn-primary',
        disabled: currentIdx >= list.length - 1,
        onClick: function () {
          practiceCurrentId = list[currentIdx + 1].id;
          renderPractice();
          revealQuestion();
        }
      }, [el('span', { text: 'Câu sau' }), svgIcon('right', 16)])
    ]);

    var footer = el('div', { className: 'quiz-card-footer' }, [footerLeft]);
    if (ans) {
      footer.appendChild(
        el('button', {
          type: 'button',
          className: 'btn btn-ghost',
          onClick: function () { retryPracticeQuestion(q.id); }
        }, [svgIcon('refresh', 15), el('span', { text: 'Làm lại câu này' })])
      );
    }
    card.appendChild(footer);
    els.practiceCardHost.appendChild(card);

    // Grid
    list.forEach(function (item) {
      var itemAns = state.practiceAnswers[String(item.id)];
      var cls = 'grid-num';
      if (item.id === q.id) {
        cls += ' is-current';
      }
      if (itemAns) {
        cls += itemAns.isCorrect ? ' is-correct' : ' is-wrong';
      }
      els.practiceGrid.appendChild(
        el('button', {
          type: 'button',
          className: cls,
          text: String(item.id),
          'aria-label': 'Câu ' + item.id,
          'aria-current': item.id === q.id ? 'true' : null,
          onClick: function () {
            practiceCurrentId = item.id;
            renderPractice();
            revealQuestion();
          }
        })
      );
    });
    showCurrentNumber(els.practiceGrid);
  }

  /* ---------- VIEW 2: EXAM ---------- */

  function formatDateShort(iso) {
    try {
      var d = new Date(iso);
      var pad = function (n) { return String(n).padStart(2, '0'); };
      return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    } catch (e) {
      return iso;
    }
  }

  function updateExamPoolInfo() {
    var origin = els.examOrigin.value;
    var count = Engine.filterQuestionsByOrigin(QUESTIONS, origin).length;
    var description = origin === 'original' ? 'gốc' : 'mở rộng';
    if (origin === 'all') {
      description = 'khả dụng (' + originalCount + ' gốc + ' + (count - originalCount) + ' mở rộng)';
    }
    els.examPoolInfo.textContent = 'Đang chọn: ' + count + ' câu ' + description;
  }

  function renderExamView() {
    var isRunning = Boolean(examSession && !examResult);
    var hasResult = Boolean(examResult);

    els.examSetup.hidden = isRunning || hasResult;
    els.examActive.hidden = !isRunning;
    els.examResultWrap.hidden = !hasResult;

    if (isRunning) {
      renderExamActive();
    } else if (hasResult) {
      renderExamResult();
    } else {
      updateExamPoolInfo();
      renderExamHistory();
    }
  }

  function renderExamHistory() {
    clearNode(els.examHistoryHost);
    if (!state.examHistory.length) {
      els.examHistoryHost.appendChild(
        el('p', {
          className: 'section-desc',
          text: 'Chưa có lượt thi thử nào được lưu.'
        })
      );
      return;
    }

    var tbody = el('tbody');
    state.examHistory.forEach(function (rec) {
      var scoreCls = 'score-badge ' + (rec.score10 >= 5 ? 'is-pass' : 'is-fail');
      tbody.appendChild(
        el('tr', null, [
          el('td', { text: formatDateShort(rec.date) }),
          el('td', { text: rec.correct + '/' + rec.total }),
          el('td', null, [el('span', { className: scoreCls, text: rec.score10.toFixed(1) + ' / 10' })]),
          el('td', { text: Engine.formatTime(rec.durationSec) })
        ])
      );
    });

    var table = el('table', { className: 'history-table' }, [
      el('thead', null, [
        el('tr', null, [
          el('th', { text: 'Thời gian' }),
          el('th', { text: 'Số câu đúng' }),
          el('th', { text: 'Điểm' }),
          el('th', { text: 'Thời lượng' })
        ])
      ]),
      tbody
    ]);
    els.examHistoryHost.appendChild(el('div', { className: 'history-table-wrap' }, [table]));
  }

  function updateExamTimerUI() {
    els.examTimerText.textContent = Engine.formatTime(examRemainingSec);
    els.examTimer.classList.toggle('is-urgent', examRemainingSec <= 120);
  }

  function startExam() {
    var examOrigin = els.examOrigin.value;
    var pool = Engine.filterQuestionsByOrigin(QUESTIONS, examOrigin);
    if (!pool.length) {
      els.examOrigin.setCustomValidity('Nguồn đã chọn chưa có câu hỏi. Hãy chọn nguồn khác.');
      els.examOrigin.reportValidity();
      return;
    }
    stopExamTimer();
    examSession = Engine.createExamSession(pool, selectedPreset.count, selectedPreset.minutes);
    examSelections = {};
    examCurrentIndex = 0;
    examResult = null;
    examReviewFilter = 'all';
    examRemainingSec = examSession.durationSeconds;

    updateExamTimerUI();
    examTimerId = window.setInterval(function () {
      examRemainingSec -= 1;
      updateExamTimerUI();
      if (examRemainingSec <= 0) {
        finishExam();
      }
    }, 1000);

    renderExamView();
  }

  function finishExam() {
    if (!examSession) {
      return;
    }
    stopExamTimer();
    var elapsed = Math.max(0, examSession.durationSeconds - Math.max(0, examRemainingSec));
    examResult = Engine.gradeExamSession(examSession, examSelections, elapsed);

    state = Storage.addExamResult({
      date: new Date().toISOString(),
      total: examResult.total,
      correct: examResult.correct,
      score10: examResult.score10,
      durationSec: examResult.elapsedSeconds
    });
    if (examResult.wrongQuestionIds.length > 0) {
      state = Storage.addWrongIds(examResult.wrongQuestionIds);
    }
    updateWrongBadge();
    renderExamView();
  }

  function confirmSubmitExam() {
    if (!examSession) {
      return;
    }
    var answered = Object.keys(examSelections).length;
    var left = examSession.total - answered;
    if (left > 0) {
      openModal(
        'Nộp bài khi còn câu trống?',
        'Bạn còn ' + left + ' câu chưa chọn đáp án. Các câu bỏ trống sẽ bị tính là sai và thêm vào mục Ôn câu sai.',
        'Vẫn nộp bài',
        finishExam
      );
    } else {
      finishExam();
    }
  }

  function renderExamActive() {
    var answeredCount = Object.keys(examSelections).length;
    els.examAnsweredText.textContent = 'Đã chọn: ' + answeredCount + '/' + examSession.total;
    updateExamTimerUI();

    var item = examSession.items[examCurrentIndex];
    var q = item.question;
    var picked = examSelections[examCurrentIndex];

    clearNode(els.examCardHost);
    var card = el('article', { className: 'quiz-card' });
    card.appendChild(
      el('div', { className: 'quiz-card-header' }, [
        el('span', { className: 'q-number', text: 'Câu ' + (examCurrentIndex + 1) + ' / ' + examSession.total }),
        el('div', { className: 'q-chips' }, [
          el('span', { className: 'chip', text: 'Mã câu #' + q.id })
        ])
      ])
    );
    card.appendChild(el('h2', { className: 'q-text', text: q.question }));

    var opts = el('div', { className: 'options-list', role: 'group', 'aria-label': 'Chọn đáp án bài thi' });
    item.displayOptions.forEach(function (optText, idx) {
      var cls = 'option-btn' + (picked === idx ? ' is-selected' : '');
      opts.appendChild(
        el('button', {
          type: 'button',
          className: cls,
          onClick: function () {
            examSelections[examCurrentIndex] = idx;
            renderExamActive();
          }
        }, [
          el('span', { className: 'option-key', text: OPTION_LETTERS[idx] }),
          el('span', { className: 'option-label', text: optText })
        ])
      );
    });
    card.appendChild(opts);

    var footer = el('div', { className: 'quiz-card-footer' }, [
      el('div', { className: 'nav-pair' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-outline',
          disabled: examCurrentIndex === 0,
          onClick: function () {
            examCurrentIndex -= 1;
            renderExamActive();
            revealQuestion();
          }
        }, [svgIcon('left', 16), el('span', { text: 'Câu trước' })]),
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          disabled: examCurrentIndex >= examSession.total - 1,
          onClick: function () {
            examCurrentIndex += 1;
            renderExamActive();
            revealQuestion();
          }
        }, [el('span', { text: 'Câu sau' }), svgIcon('right', 16)])
      ])
    ]);
    card.appendChild(footer);
    els.examCardHost.appendChild(card);

    clearNode(els.examGrid);
    examSession.items.forEach(function (_, idx) {
      var cls = 'grid-num';
      if (idx === examCurrentIndex) {
        cls += ' is-current';
      }
      if (examSelections[idx] !== undefined) {
        cls += ' is-picked';
      }
      els.examGrid.appendChild(
        el('button', {
          type: 'button',
          className: cls,
          text: String(idx + 1),
          'aria-label': 'Câu thi ' + (idx + 1),
          'aria-current': idx === examCurrentIndex ? 'true' : null,
          onClick: function () {
            examCurrentIndex = idx;
            renderExamActive();
            revealQuestion();
          }
        })
      );
    });
    showCurrentNumber(els.examGrid);
  }

  function renderExamResult() {
    clearNode(els.examResultHost);
    var res = examResult;
    var pass = res.score10 >= 5;

    var actions = [
      el('button', {
        type: 'button',
        className: 'btn btn-primary',
        text: 'Thi đề mới',
        onClick: function () {
          examSession = null;
          examResult = null;
          examSelections = {};
          renderExamView();
        }
      })
    ];
    if (res.wrongQuestionIds.length > 0) {
      actions.unshift(
        el('button', {
          type: 'button',
          className: 'btn btn-outline',
          text: 'Ôn ngay các câu sai (' + res.wrongQuestionIds.length + ')',
          onClick: function () {
            wrongCurrentIdx = 0;
            wrongTempAnswers = {};
            performSwitchView('wrong');
          }
        })
      );
    }

    var summary = el('div', { className: 'result-summary' }, [
      el('div', { className: 'empty-icon' }, [svgIcon('award', 26)]),
      el('h2', { className: 'section-heading', text: 'Kết quả Thi thử' }),
      el('div', { className: 'result-score ' + (pass ? 'is-pass' : 'is-fail'), text: res.score10.toFixed(1) + ' / 10' }),
      el('p', {
        className: 'section-desc',
        text: pass ? 'Đạt yêu cầu! Hãy xem lại các câu sai và hộp Kiến thức cập nhật bên dưới.' : 'Cần ôn thêm các câu sai để nắm chắc kiến thức bài giảng.'
      }),
      el('div', { className: 'result-stats' }, [
        el('div', { className: 'result-stat-box' }, [el('strong', { text: String(res.correct) }), el('span', { text: 'Câu đúng' })]),
        el('div', { className: 'result-stat-box' }, [el('strong', { text: String(res.wrong) }), el('span', { text: 'Câu sai' })]),
        el('div', { className: 'result-stat-box' }, [el('strong', { text: String(res.unanswered) }), el('span', { text: 'Bỏ trống' })]),
        el('div', { className: 'result-stat-box' }, [el('strong', { text: Engine.formatTime(res.elapsedSeconds) }), el('span', { text: 'Thời gian làm' })])
      ]),
      el('div', { className: 'result-actions' }, actions)
    ]);
    els.examResultHost.appendChild(summary);

    var toolbar = el('div', { className: 'review-toolbar' }, [
      el('h3', { className: 'panel-title', text: 'Xem lại chi tiết bài làm' }),
      el('div', { className: 'nav-pair' }, [
        el('button', {
          type: 'button',
          className: 'btn ' + (examReviewFilter === 'all' ? 'btn-primary' : 'btn-outline'),
          text: 'Tất cả (' + res.total + ')',
          onClick: function () {
            examReviewFilter = 'all';
            renderExamResult();
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn ' + (examReviewFilter === 'wrong' ? 'btn-primary' : 'btn-outline'),
          text: 'Chỉ câu sai (' + res.wrong + ')',
          onClick: function () {
            examReviewFilter = 'wrong';
            renderExamResult();
          }
        })
      ])
    ]);
    els.examResultHost.appendChild(toolbar);

    var listWrap = el('div', { className: 'review-list' });
    var filtered = res.details.filter(function (d) {
      return examReviewFilter === 'all' || !d.isCorrect;
    });

    if (filtered.length === 0) {
      listWrap.appendChild(el('p', { className: 'section-desc', text: 'Bạn không có câu sai nào trong lượt thi này.' }));
    } else {
      filtered.forEach(function (d) {
        var userTxt = d.isUnanswered
          ? 'Bỏ trống'
          : OPTION_LETTERS[d.selectedDisplayIndex] + '. ' + d.displayOptions[d.selectedDisplayIndex];
        var correctTxt = OPTION_LETTERS[d.correctDisplayIndex] + '. ' + d.displayOptions[d.correctDisplayIndex];

        var item = el('article', { className: 'review-item ' + (d.isCorrect ? 'is-correct' : 'is-wrong') }, [
          el('div', { className: 'review-meta' }, [
            el('span', { className: 'review-status', text: 'Câu ' + (d.index + 1) + ' (Mã #' + d.question.id + ') · ' + (d.isCorrect ? 'Đúng' : (d.isUnanswered ? 'Bỏ trống' : 'Sai')) }),
            el('span', { className: 'chip', text: d.question.source }),
            buildQuestionChips(d.question)
          ]),
          el('h4', { className: 'review-question', text: d.question.question }),
          el('p', { className: 'review-answer-line', text: 'Bạn chọn: ' + userTxt }),
          el('p', { className: 'review-answer-line', text: 'Đáp án đúng: ' + correctTxt }),
          el('p', { className: 'feedback-text', text: d.question.explanation })
        ]);
        if (d.question.updateNote) {
          item.appendChild(buildUpdateNote(d.question.updateNote));
        }
        listWrap.appendChild(item);
      });
    }
    els.examResultHost.appendChild(listWrap);
  }

  /* ---------- VIEW 3: WRONG REVIEW ---------- */

  function renderWrongView() {
    updateWrongBadge();
    clearNode(els.wrongHost);

    var ids = wrongIds;
    els.wrongShortcuts.hidden = ids.length === 0;
    if (ids.length === 0) {
      els.wrongHost.appendChild(
        el('div', { className: 'empty-state' }, [
          el('div', { className: 'empty-icon' }, [svgIcon('check', 26)]),
          el('h2', { text: 'Không còn câu sai cần ôn' }),
          el('p', { text: 'Mọi câu trả lời sai trong Luyện tập hoặc Thi thử sẽ tự động xuất hiện ở đây để bạn ôn tập lại.' }),
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            text: 'Quay về Luyện tập',
            onClick: function () { performSwitchView('practice'); }
          })
        ])
      );
      return;
    }

    if (wrongCurrentIdx >= ids.length) {
      wrongCurrentIdx = ids.length - 1;
    }
    if (wrongCurrentIdx < 0) {
      wrongCurrentIdx = 0;
    }

    var q = questionsById.get(ids[wrongCurrentIdx]);
    if (!q) {
      return;
    }
    var picked = wrongTempAnswers[q.id];
    var hasPicked = picked !== undefined;
    var isCorrect = hasPicked && picked === q.correctIndex;

    var headerBar = el('div', { className: 'wrong-header-bar' }, [
      el('div', null, [
        el('h2', { className: 'section-heading', text: 'Ôn lại câu sai' }),
        el('p', { className: 'section-desc', text: 'Đang ôn câu ' + (wrongCurrentIdx + 1) + ' / ' + ids.length + ' câu trong danh sách cần nhớ lại.' })
      ]),
      el('button', {
        type: 'button',
        className: 'btn btn-outline',
        text: 'Quay về Luyện tập',
        onClick: function () { performSwitchView('practice'); }
      })
    ]);
    els.wrongHost.appendChild(headerBar);

    var layout = el('div', { className: 'practice-layout' });
    var colLeft = el('div', { className: 'question-col' });
    var card = el('article', { className: 'quiz-card' });

    card.appendChild(
      el('div', { className: 'quiz-card-header' }, [
        el('span', { className: 'q-number', text: 'Câu #' + q.id }),
        buildQuestionChips(q)
      ])
    );
    card.appendChild(el('h3', { className: 'q-text', text: q.question }));

    var opts = el('div', { className: 'options-list', role: 'group', 'aria-label': 'Chọn đáp án ôn câu sai' });
    q.options.forEach(function (optText, idx) {
      var cls = 'option-btn';
      if (hasPicked) {
        if (idx === q.correctIndex) {
          cls += ' is-correct';
        } else if (idx === picked && !isCorrect) {
          cls += ' is-wrong';
        }
      }
      opts.appendChild(
        el('button', {
          type: 'button',
          className: cls,
          disabled: hasPicked,
          onClick: function () {
            wrongTempAnswers[q.id] = idx;
            renderWrongView();
          }
        }, [
          el('span', { className: 'option-key', text: OPTION_LETTERS[idx] }),
          el('span', { className: 'option-label', text: optText })
        ])
      );
    });
    card.appendChild(opts);

    if (hasPicked) {
      card.appendChild(buildFeedbackBox(q, isCorrect));
    }

    var rightActions = [];
    if (hasPicked && isCorrect) {
      rightActions.push(
        el('button', {
          type: 'button',
          className: 'btn btn-success',
          'aria-keyshortcuts': 'Enter',
          onClick: function () {
            delete wrongTempAnswers[q.id];
            state = Storage.removeWrongId(q.id);
            renderWrongView();
            revealQuestion();
          }
        }, [svgIcon('check', 16), el('span', { text: 'Đã thuộc — Gỡ khỏi danh sách' })])
      );
    } else if (hasPicked && !isCorrect) {
      rightActions.push(
        el('button', {
          type: 'button',
          className: 'btn btn-ghost',
          onClick: function () {
            delete wrongTempAnswers[q.id];
            renderWrongView();
          }
        }, [svgIcon('refresh', 15), el('span', { text: 'Thử lại' })])
      );
    }

    var footer = el('div', { className: 'quiz-card-footer' }, [
      el('div', { className: 'nav-pair' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-outline',
          disabled: wrongCurrentIdx === 0,
          onClick: function () {
            wrongCurrentIdx -= 1;
            renderWrongView();
            revealQuestion();
          }
        }, [svgIcon('left', 16), el('span', { text: 'Câu trước' })]),
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          disabled: wrongCurrentIdx >= ids.length - 1,
          onClick: function () {
            wrongCurrentIdx += 1;
            renderWrongView();
            revealQuestion();
          }
        }, [el('span', { text: 'Câu sau' }), svgIcon('right', 16)])
      ]),
      el('div', { className: 'nav-pair' }, rightActions)
    ]);
    card.appendChild(footer);
    colLeft.appendChild(card);

    var side = el('aside', { className: 'sidebar-col', 'aria-label': 'Danh sách câu sai' });
    var grid = el('div', { className: 'question-grid' });
    ids.forEach(function (id, idx) {
      var cls = 'grid-num' + (idx === wrongCurrentIdx ? ' is-current' : '');
      var tmp = wrongTempAnswers[id];
      var targetQ = questionsById.get(id);
      if (tmp !== undefined && targetQ) {
        cls += tmp === targetQ.correctIndex ? ' is-correct' : ' is-wrong';
      }
      grid.appendChild(
        el('button', {
          type: 'button',
          className: cls,
          text: String(id),
          'aria-label': 'Ôn câu ' + id,
          'aria-current': idx === wrongCurrentIdx ? 'true' : null,
          onClick: function () {
            wrongCurrentIdx = idx;
            renderWrongView();
            revealQuestion();
          }
        })
      );
    });
    side.appendChild(el('div', { className: 'panel-card' }, [
      el('h3', { className: 'panel-title', text: 'Danh sách câu sai (' + ids.length + ')' }),
      grid
    ]));

    layout.appendChild(colLeft);
    layout.appendChild(side);
    els.wrongHost.appendChild(layout);
    showCurrentNumber(grid);
  }

  /* ---------- Events & Keyboard Shortcuts ---------- */

  function bindEvents() {
    els.tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        requestSwitchView(tab.getAttribute('data-view'));
      });
    });

    els.btnTheme.addEventListener('click', toggleTheme);

    els.btnReset.addEventListener('click', function () {
      openModal(
        'Đặt lại toàn bộ tiến độ?',
        'Tất cả đáp án Luyện tập, danh sách Ôn câu sai và lịch sử Thi thử sẽ bị xóa (giữ nguyên chế độ Sáng/Tối).',
        'Đặt lại',
        function () {
          stopExamTimer();
          examSession = null;
          examSelections = {};
          examResult = null;
          wrongTempAnswers = {};
          wrongCurrentIdx = 0;
          state = Storage.resetProgress();
          updateWrongBadge();
          performSwitchView('practice');
        }
      );
    });

    els.filterSearch.addEventListener('input', refreshPracticeFilters);
    [els.filterChapter, els.filterOrigin, els.filterStatus].forEach(function (filter) {
      filter.addEventListener('change', refreshPracticeFilters);
    });
    els.btnShufflePractice.addEventListener('click', function () {
      var pressed = els.btnShufflePractice.getAttribute('aria-pressed') === 'true';
      els.btnShufflePractice.setAttribute('aria-pressed', String(!pressed));
      refreshPracticeFilters();
    });

    els.examOrigin.addEventListener('change', function () {
      els.examOrigin.setCustomValidity('');
      updateExamPoolInfo();
    });

    els.presetCards.forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedPreset = {
          count: Number(btn.getAttribute('data-count')),
          minutes: Number(btn.getAttribute('data-minutes'))
        };
        els.presetCards.forEach(function (c) {
          var sel = c === btn;
          c.classList.toggle('is-selected', sel);
          c.setAttribute('aria-checked', sel ? 'true' : 'false');
        });
      });
    });

    els.btnStartExam.addEventListener('click', startExam);
    els.btnSubmitExam.addEventListener('click', confirmSubmitExam);
    els.btnExitExam.addEventListener('click', function () {
      openModal(
        'Thoát bài thi hiện tại?',
        'Bài làm chưa nộp sẽ không được lưu vào lịch sử thi thử.',
        'Thoát thi',
        function () {
          stopExamTimer();
          examSession = null;
          examSelections = {};
          examResult = null;
          renderExamView();
        }
      );
    });

    els.modalCancel.addEventListener('click', closeModal);
    els.modalConfirm.addEventListener('click', function () {
      var fn = modalConfirmAction;
      closeModal();
      if (typeof fn === 'function') {
        fn();
      }
    });
    els.modal.addEventListener('click', function (e) {
      if (e.target === els.modal) {
        closeModal();
      }
    });

    document.addEventListener('keydown', handleKeydown);
  }

  function handleKeydown(e) {
    if (!els.modal.hidden) {
      if (e.key === 'Escape') {
        closeModal();
      }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }
    var tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return;
    }

    var key = e.key.toLowerCase();
    var optIdx = -1;
    if (key === '1' || key === 'a') optIdx = 0;
    else if (key === '2' || key === 'b') optIdx = 1;
    else if (key === '3' || key === 'c') optIdx = 2;
    else if (key === '4' || key === 'd') optIdx = 3;

    if (activeView === 'practice') {
      var pList = getFilteredPracticeQuestions();
      var pIdx = pList.findIndex(function (q) { return q.id === practiceCurrentId; });
      if (pIdx === -1) return;
      if (optIdx !== -1) {
        selectPracticeOption(pList[pIdx], optIdx);
      } else if (e.key === 'ArrowLeft' && pIdx > 0) {
        practiceCurrentId = pList[pIdx - 1].id;
        renderPractice();
      } else if (e.key === 'ArrowRight' && pIdx < pList.length - 1) {
        practiceCurrentId = pList[pIdx + 1].id;
        renderPractice();
      }
    } else if (activeView === 'exam' && examSession && !examResult) {
      if (optIdx !== -1) {
        examSelections[examCurrentIndex] = optIdx;
        renderExamActive();
      } else if (e.key === 'ArrowLeft' && examCurrentIndex > 0) {
        examCurrentIndex -= 1;
        renderExamActive();
      } else if (e.key === 'ArrowRight' && examCurrentIndex < examSession.total - 1) {
        examCurrentIndex += 1;
        renderExamActive();
      }
    } else if (activeView === 'wrong' && wrongIds.length > 0) {
      var wId = wrongIds[wrongCurrentIdx];
      if (optIdx !== -1 && wrongTempAnswers[wId] === undefined) {
        wrongTempAnswers[wId] = optIdx;
        renderWrongView();
        var learned = els.wrongHost.querySelector('button[aria-keyshortcuts="Enter"]');
        if (learned instanceof HTMLButtonElement) learned.focus();
      } else if (e.key === 'Enter' && !e.repeat && tag !== 'BUTTON' && tag !== 'A') {
        var remove = els.wrongHost.querySelector('button[aria-keyshortcuts="Enter"]');
        if (remove instanceof HTMLButtonElement) {
          e.preventDefault();
          remove.click();
        }
      } else if (e.key === 'ArrowLeft' && wrongCurrentIdx > 0) {
        wrongCurrentIdx -= 1;
        renderWrongView();
      } else if (e.key === 'ArrowRight' && wrongCurrentIdx < wrongIds.length - 1) {
        wrongCurrentIdx += 1;
        renderWrongView();
      }
    }
  }

  /* ---------- Init ---------- */

  var originalCount = Engine.filterQuestionsByOrigin(QUESTIONS, 'original').length;
  els.brandSub.textContent = 'HCMUT · Ngân hàng ' + QUESTIONS.length + ' câu (' +
    originalCount + ' gốc + ' + (QUESTIONS.length - originalCount) + ' mở rộng)';
  applyTheme(state.theme);
  updateWrongBadge();
  bindEvents();
  renderPractice();
})();
