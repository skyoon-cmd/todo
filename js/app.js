/**
 * TodoApp — 화면 렌더링과 사용자 입력 처리.
 *
 *   TodoApp.create(rootElement, { storage, storageKey, autofocus })
 *
 * - storage를 생략하면 브라우저 localStorage를 쓰고, null을 넘기면 저장하지 않는다.
 * - 항목마다 id로 DOM 요소를 재사용하므로(keyed rendering) 다시 그려도
 *   포커스와 수정 중인 입력값이 유지된다.
 * - 사용자 입력은 항상 textContent로 넣는다. innerHTML에는 고정된 템플릿만 쓴다.
 */
(function (global) {
  'use strict';

  const Store = global.TodoStore;
  const MAX_TITLE_LENGTH = 200;

  const ICONS = {
    checkAll:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M1.5 12.5 6 17l9.5-9.5"/><path d="m10.5 15.5 1.5 1.5 9.5-9.5"/></svg>',
    edit:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 20l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z"/><path d="m13.5 7.5 3 3"/></svg>',
    remove:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  };

  const TEMPLATE = `
    <header class="app-header">
      <div>
        <h1 class="app-title">할 일</h1>
        <p class="app-date" data-ref="date"></p>
      </div>
      <div class="progress" data-ref="progress" hidden>
        <span class="progress-text" data-ref="progressText"></span>
        <div class="progress-track" aria-hidden="true"><div class="progress-bar" data-ref="progressBar"></div></div>
      </div>
    </header>
    <section class="card" aria-label="할 일 목록">
      <form class="new-todo-form" data-ref="form" autocomplete="off">
        <label class="toggle-all" title="모두 완료로 표시">
          <input type="checkbox" class="sr-only" data-ref="toggleAll" aria-label="모두 완료로 표시">
          ${ICONS.checkAll}
        </label>
        <input class="new-todo" data-ref="input" type="text" maxlength="${MAX_TITLE_LENGTH}"
          placeholder="할 일을 입력하세요" aria-label="새 할 일" autocomplete="off" enterkeyhint="done">
        <button type="submit" class="add-button">추가</button>
      </form>
      <p class="notice" data-ref="notice" role="status" hidden></p>
      <div class="bulk-actions" data-ref="bulk" hidden>
        <button type="button" class="bulk-button" data-ref="selectAll" title="모든 할 일을 완료로 표시">전체 선택</button>
        <button type="button" class="bulk-button" data-ref="deselectAll" title="모든 할 일의 완료 표시를 해제">전체 해제</button>
      </div>
      <ul class="todo-list" data-ref="list"></ul>
      <p class="empty" data-ref="empty" hidden></p>
      <footer class="footer" data-ref="footer" hidden>
        <span class="count" data-ref="count" aria-live="polite"></span>
        <nav class="filters" data-ref="filters" aria-label="필터">
          <a href="#/" data-filter="all">전체</a>
          <a href="#/active" data-filter="active">진행 중</a>
          <a href="#/completed" data-filter="completed">완료</a>
        </nav>
        <button type="button" class="clear-completed" data-ref="clear" hidden>완료 항목 삭제</button>
      </footer>
    </section>
    <p class="hint">더블클릭하거나 연필 아이콘을 눌러 수정 · Enter 저장 · Esc 취소</p>
  `;

  const ITEM_TEMPLATE = `
    <div class="view">
      <input class="toggle" type="checkbox">
      <span class="title"></span>
      <button type="button" class="icon-button edit-button" data-action="edit" title="수정">${ICONS.edit}</button>
      <button type="button" class="icon-button destroy" data-action="remove" title="삭제">${ICONS.remove}</button>
    </div>
  `;

  const FOCUS_TARGETS = {
    toggle: '.toggle',
    edit: '.edit-button',
    remove: '.destroy',
    editInput: '.edit-input',
  };

  const EMPTY_MESSAGES = {
    all: '할 일이 없어요. 위에서 새 할 일을 추가해 보세요.',
    active: '진행 중인 할 일이 없어요. 모두 끝냈네요!',
    completed: '아직 완료한 할 일이 없어요.',
  };

  const STORAGE_UNAVAILABLE = '이 브라우저에서는 저장소를 쓸 수 없어요. 새로고침하면 목록이 사라집니다.';
  const SAVE_FAILED = '변경 내용을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.';

  function getDefaultStorage() {
    try {
      const storage = global.localStorage;
      storage.getItem(Store.STORAGE_KEY); // 접근 자체가 막힌 환경(SecurityError 등) 확인
      return storage;
    } catch (error) {
      return null;
    }
  }

  function formatToday() {
    try {
      return new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date());
    } catch (error) {
      return '';
    }
  }

  function idOf(node) {
    return node.closest('[data-id]').dataset.id;
  }

  function create(root, options = {}) {
    if (!root) throw new Error('TodoApp.create: root 요소가 필요합니다.');

    const storage = 'storage' in options ? options.storage : getDefaultStorage();
    const storageKey = options.storageKey || Store.STORAGE_KEY;

    root.innerHTML = TEMPLATE;
    const els = {};
    for (const node of root.querySelectorAll('[data-ref]')) els[node.dataset.ref] = node;
    const filterLinks = Array.from(root.querySelectorAll('[data-filter]'));
    const itemEls = new Map(); // id → <li>

    const state = {
      todos: Store.load(storage, storageKey),
      filter: Store.parseFilter(global.location.hash),
      editingId: null,
    };
    let focusRequest = null; // 다음 렌더링 뒤에 포커스를 줄 대상: { id?, role }
    let rendering = false;
    let destroyed = false;

    // ---------- 상태 변경 ----------

    function setTodos(next) {
      state.todos = next;
      persist();
      render();
    }

    function persist() {
      if (!storage) return;
      if (Store.save(storage, state.todos, storageKey)) hideNotice();
      else showNotice(SAVE_FAILED);
    }

    function setFilter(filter) {
      const next = Store.FILTERS.includes(filter) ? filter : 'all';
      if (next === state.filter) return;
      flushEdit();
      state.filter = next;
      render();
    }

    function syncHash() {
      if (Store.parseFilter(global.location.hash) === state.filter) return;
      global.location.hash = state.filter === 'all' ? '#/' : `#/${state.filter}`;
    }

    function startEdit(id) {
      if (state.editingId === id) return;
      flushEdit();
      if (!state.todos.some((todo) => todo.id === id)) return;
      state.editingId = id;
      focusRequest = { id, role: 'editInput' };
      render();
    }

    function commitEdit(id, value, restoreFocus) {
      if (state.editingId !== id) return;
      state.editingId = null;
      if (restoreFocus) {
        focusRequest = value.trim() ? { id, role: 'edit' } : neighborFocus(id, 'toggle');
      }
      setTodos(Store.updateTitle(state.todos, id, value));
    }

    function cancelEdit(id) {
      if (state.editingId !== id) return;
      state.editingId = null;
      focusRequest = { id, role: 'edit' };
      render();
    }

    /** 다른 이유로 화면이 바뀌기 직전에, 수정 중이던 내용을 (다시 그리지 않고) 상태에 반영한다. */
    function flushEdit() {
      const id = state.editingId;
      if (id === null) return;
      state.editingId = null;
      const input = itemEls.get(id)?.querySelector('.edit-input');
      if (input) {
        state.todos = Store.updateTitle(state.todos, id, input.value);
        persist();
      }
    }

    /** 항목이 화면에서 사라질 때 포커스를 옮길 이웃 항목(없으면 입력창). */
    function neighborFocus(id, role) {
      const visible = Store.filterTodos(state.todos, state.filter);
      const index = visible.findIndex((todo) => todo.id === id);
      const neighbor = visible[index + 1] || visible[index - 1];
      return neighbor ? { id: neighbor.id, role } : { role: 'input' };
    }

    // ---------- 렌더링 ----------

    function render() {
      rendering = true;
      try {
        const { todos, filter } = state;
        const visible = Store.filterTodos(todos, filter);
        const total = todos.length;
        const active = Store.countActive(todos);
        const completed = total - active;

        renderList(visible);
        els.list.hidden = visible.length === 0;
        els.empty.hidden = visible.length > 0;
        els.empty.textContent = visible.length > 0 ? '' : EMPTY_MESSAGES[total === 0 ? 'all' : filter];

        els.form.classList.toggle('has-todos', total > 0);
        els.toggleAll.disabled = total === 0;
        els.toggleAll.checked = total > 0 && active === 0;

        els.bulk.hidden = total === 0;
        els.selectAll.disabled = active === 0;
        els.deselectAll.disabled = completed === 0;

        els.footer.hidden = total === 0;
        els.count.textContent = `남은 할 일 ${active}개`;
        els.clear.hidden = completed === 0;
        for (const link of filterLinks) {
          if (link.dataset.filter === filter) link.setAttribute('aria-current', 'page');
          else link.removeAttribute('aria-current');
        }

        els.progress.hidden = total === 0;
        els.progressText.textContent = `${completed} / ${total} 완료`;
        els.progressBar.style.width = total ? `${(completed / total) * 100}%` : '0%';
      } finally {
        rendering = false;
      }
      applyFocus();
    }

    function renderList(visible) {
      const visibleIds = new Set(visible.map((todo) => todo.id));
      for (const [id, li] of itemEls) {
        if (!visibleIds.has(id)) {
          li.remove();
          itemEls.delete(id);
        }
      }
      visible.forEach((todo, index) => {
        let li = itemEls.get(todo.id);
        if (!li) {
          li = document.createElement('li');
          li.className = 'todo-item';
          li.dataset.id = todo.id;
          li.innerHTML = ITEM_TEMPLATE;
          itemEls.set(todo.id, li);
        }
        updateItem(li, todo);
        // 순서가 다를 때만 옮긴다. 불필요하게 옮기면 포커스가 사라진다.
        const current = els.list.children[index];
        if (current !== li) els.list.insertBefore(li, current || null);
      });
    }

    function updateItem(li, todo) {
      const toggle = li.querySelector('.toggle');
      const title = li.querySelector('.title');

      li.classList.toggle('completed', todo.completed);
      toggle.checked = todo.completed;
      if (title.textContent !== todo.title) {
        title.textContent = todo.title;
        toggle.setAttribute('aria-label', todo.title);
        li.querySelector('.edit-button').setAttribute('aria-label', `"${todo.title}" 수정`);
        li.querySelector('.destroy').setAttribute('aria-label', `"${todo.title}" 삭제`);
      }

      const editing = state.editingId === todo.id;
      li.classList.toggle('editing', editing);
      const input = li.querySelector('.edit-input');
      if (editing && !input) {
        const field = document.createElement('input');
        field.type = 'text';
        field.className = 'edit-input';
        field.maxLength = MAX_TITLE_LENGTH;
        field.autocomplete = 'off';
        field.value = todo.title;
        field.setAttribute('aria-label', '할 일 수정');
        li.append(field);
      } else if (!editing && input) {
        input.remove();
      }
    }

    function applyFocus() {
      const request = focusRequest;
      focusRequest = null;
      if (!request) return;
      let target = null;
      if (request.id) {
        const li = itemEls.get(request.id);
        if (li && li.isConnected) target = li.querySelector(FOCUS_TARGETS[request.role]);
      }
      if (!target) target = els.input;
      target.focus();
      if (target.classList.contains('edit-input')) {
        const end = target.value.length;
        target.setSelectionRange(end, end);
      }
    }

    function showNotice(message) {
      els.notice.textContent = message;
      els.notice.hidden = false;
    }

    function hideNotice() {
      els.notice.hidden = true;
    }

    // ---------- 이벤트 ----------

    function onSubmit(event) {
      event.preventDefault();
      const value = els.input.value;
      els.input.value = '';
      focusRequest = { role: 'input' };
      if (!value.trim()) {
        applyFocus();
        return;
      }
      // 완료 목록을 보는 중이면 새 항목이 안 보이므로 전체 보기로 바꾼다.
      if (state.filter === 'completed') {
        setFilter('all');
        syncHash();
      }
      setTodos(Store.addTodo(state.todos, value));
    }

    function onToggleAll() {
      setTodos(Store.setAllCompleted(state.todos, els.toggleAll.checked));
    }

    /** 전체 선택(completed=true) / 전체 해제(false). 누른 버튼은 비활성화되므로 반대 버튼으로 포커스를 옮긴다. */
    function setAll(completed) {
      setTodos(Store.setAllCompleted(state.todos, completed));
      const other = completed ? els.deselectAll : els.selectAll;
      if (root.contains(document.activeElement) && document.activeElement.disabled && !other.disabled) other.focus();
    }

    function onClearCompleted() {
      focusRequest = { role: 'input' };
      setTodos(Store.clearCompleted(state.todos));
    }

    function onFilterClick(event) {
      // 해시 변경(hashchange)도 뒤따라오지만, 클릭 즉시 반영한다.
      const link = event.target.closest('[data-filter]');
      if (link) setFilter(link.dataset.filter);
    }

    function onHashChange() {
      setFilter(Store.parseFilter(global.location.hash));
    }

    function onListChange(event) {
      if (!event.target.matches('.toggle')) return;
      const id = idOf(event.target);
      // 전체 보기가 아니면 토글한 항목이 목록에서 사라지므로 이웃에게 포커스를 넘긴다.
      if (state.filter !== 'all') focusRequest = neighborFocus(id, 'toggle');
      setTodos(Store.toggleTodo(state.todos, id));
    }

    function onListClick(event) {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const id = idOf(button);
      if (button.dataset.action === 'remove') {
        focusRequest = neighborFocus(id, 'remove');
        setTodos(Store.removeTodo(state.todos, id));
      } else if (button.dataset.action === 'edit') {
        startEdit(id);
      }
    }

    function onListDblClick(event) {
      if (event.target.closest('.title')) startEdit(idOf(event.target));
    }

    function onListKeyDown(event) {
      // 한글 등 IME 조합 중의 Enter/Esc는 조합을 끝내는 키이므로 무시한다.
      if (!event.target.matches('.edit-input') || event.isComposing) return;
      const id = idOf(event.target);
      if (event.key === 'Enter') {
        event.preventDefault();
        commitEdit(id, event.target.value, true);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        cancelEdit(id);
      }
    }

    function onListFocusOut(event) {
      if (rendering || !event.target.matches('.edit-input')) return;
      commitEdit(idOf(event.target), event.target.value, false);
    }

    function onStorage(event) {
      // 다른 탭에서 바뀐 내용을 반영한다. (key가 null이면 저장소 전체가 지워진 것)
      if (event.storageArea !== storage || (event.key !== null && event.key !== storageKey)) return;
      state.todos = Store.load(storage, storageKey);
      if (state.editingId !== null && !state.todos.some((todo) => todo.id === state.editingId)) {
        state.editingId = null;
      }
      render();
    }

    els.form.addEventListener('submit', onSubmit);
    els.toggleAll.addEventListener('change', onToggleAll);
    els.selectAll.addEventListener('click', () => setAll(true));
    els.deselectAll.addEventListener('click', () => setAll(false));
    els.clear.addEventListener('click', onClearCompleted);
    els.filters.addEventListener('click', onFilterClick);
    els.list.addEventListener('change', onListChange);
    els.list.addEventListener('click', onListClick);
    els.list.addEventListener('dblclick', onListDblClick);
    els.list.addEventListener('keydown', onListKeyDown);
    els.list.addEventListener('focusout', onListFocusOut);
    global.addEventListener('hashchange', onHashChange);
    global.addEventListener('storage', onStorage);

    els.date.textContent = formatToday();
    if (!storage) showNotice(STORAGE_UNAVAILABLE);
    render();
    if (options.autofocus) els.input.focus();

    return {
      get todos() {
        return state.todos;
      },
      get filter() {
        return state.filter;
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        state.editingId = null;
        global.removeEventListener('hashchange', onHashChange);
        global.removeEventListener('storage', onStorage);
        itemEls.clear();
        root.replaceChildren();
      },
    };
  }

  global.TodoApp = Object.freeze({ create });
})(window);
