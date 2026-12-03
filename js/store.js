/**
 * TodoStore — 할 일 목록의 상태 로직과 저장소 입출력.
 *
 * 화면(DOM)과 무관한 순수 함수만 모아 두었다. 모든 변경 함수는 원본 배열을
 * 건드리지 않고 새 배열을 돌려준다.
 *
 * 할 일 하나의 모양: { id: string, title: string, completed: boolean, createdAt: number }
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'todo-app.todos.v1';
  const FILTERS = Object.freeze(['all', 'active', 'completed']);

  function generateId() {
    const cryptoApi = global.crypto;
    if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
      return cryptoApi.randomUUID();
    }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function normalizeTitle(title) {
    return typeof title === 'string' ? title.trim() : '';
  }

  /** 제목이 비어 있으면 원본 배열을 그대로 돌려준다. */
  function addTodo(todos, title, now = Date.now()) {
    const text = normalizeTitle(title);
    if (!text) return todos;
    return [...todos, { id: generateId(), title: text, completed: false, createdAt: now }];
  }

  function toggleTodo(todos, id) {
    return todos.map((todo) => (todo.id === id ? { ...todo, completed: !todo.completed } : todo));
  }

  /** 제목을 비우면 그 항목을 삭제한다. */
  function updateTitle(todos, id, title) {
    const text = normalizeTitle(title);
    if (!text) return removeTodo(todos, id);
    return todos.map((todo) => (todo.id === id && todo.title !== text ? { ...todo, title: text } : todo));
  }

  function removeTodo(todos, id) {
    return todos.filter((todo) => todo.id !== id);
  }

  function setAllCompleted(todos, completed) {
    return todos.map((todo) => (todo.completed === completed ? todo : { ...todo, completed }));
  }

  function clearCompleted(todos) {
    return todos.filter((todo) => !todo.completed);
  }

  function filterTodos(todos, filter) {
    if (filter === 'active') return todos.filter((todo) => !todo.completed);
    if (filter === 'completed') return todos.filter((todo) => todo.completed);
    return todos;
  }

  function countActive(todos) {
    return todos.reduce((count, todo) => (todo.completed ? count : count + 1), 0);
  }

  /** '#/active' → 'active'. 알 수 없는 값은 'all'. */
  function parseFilter(hash) {
    const name = String(hash || '').replace(/^#\/?/, '');
    return FILTERS.includes(name) ? name : 'all';
  }

  /** 저장소에서 읽은 값을 검증한다. 형식이 맞지 않거나 id가 겹치는 항목은 버린다. */
  function sanitize(data) {
    if (!Array.isArray(data)) return [];
    const seen = new Set();
    const result = [];
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' || typeof item.id === 'number' ? String(item.id) : '';
      const title = normalizeTitle(item.title);
      if (!id || !title || seen.has(id)) continue;
      seen.add(id);
      result.push({
        id,
        title,
        completed: item.completed === true,
        createdAt: Number.isFinite(item.createdAt) ? item.createdAt : 0,
      });
    }
    return result;
  }

  function parse(json) {
    if (typeof json !== 'string' || json === '') return [];
    try {
      return sanitize(JSON.parse(json));
    } catch (error) {
      return [];
    }
  }

  function load(storage, key = STORAGE_KEY) {
    if (!storage) return [];
    try {
      return parse(storage.getItem(key));
    } catch (error) {
      return [];
    }
  }

  /** 저장에 성공하면 true. 저장소가 없거나 용량 초과 등으로 실패하면 false. */
  function save(storage, todos, key = STORAGE_KEY) {
    if (!storage) return false;
    try {
      storage.setItem(key, JSON.stringify(todos));
      return true;
    } catch (error) {
      return false;
    }
  }

  global.TodoStore = Object.freeze({
    STORAGE_KEY,
    FILTERS,
    generateId,
    addTodo,
    toggleTodo,
    updateTitle,
    removeTodo,
    setAllCompleted,
    clearCompleted,
    filterTodos,
    countActive,
    parseFilter,
    sanitize,
    parse,
    load,
    save,
  });
})(window);
