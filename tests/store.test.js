(function () {
  'use strict';

  const S = TodoStore;
  const sample = () => [
    { id: 'a', title: 'A', completed: false, createdAt: 1 },
    { id: 'b', title: 'B', completed: true, createdAt: 2 },
    { id: 'c', title: 'C', completed: false, createdAt: 3 },
  ];
  const ids = (todos) => todos.map((todo) => todo.id);

  function memoryStorage() {
    const data = new Map();
    return {
      getItem: (key) => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: (key) => data.delete(key),
    };
  }

  test('addTodo: 앞뒤 공백을 지우고 끝에 추가한다', () => {
    const result = S.addTodo(sample(), '  D  ', 99);
    assert.equal(result.length, 4);
    const added = result[3];
    assert.equal(added.title, 'D');
    assert.equal(added.completed, false);
    assert.equal(added.createdAt, 99);
    assert.ok(typeof added.id === 'string' && added.id.length > 0, 'id가 있어야 함');
  });

  test('addTodo: 빈 제목은 무시하고 원본을 돌려준다', () => {
    const todos = sample();
    assert.ok(S.addTodo(todos, '   ') === todos);
    assert.ok(S.addTodo(todos, undefined) === todos);
  });

  test('addTodo: 원본 배열을 바꾸지 않는다', () => {
    const todos = sample();
    S.addTodo(todos, 'D');
    assert.equal(todos.length, 3);
  });

  test('generateId: 겹치지 않는 id를 만든다', () => {
    const set = new Set(Array.from({ length: 500 }, () => S.generateId()));
    assert.equal(set.size, 500);
  });

  test('toggleTodo: 대상 항목만 뒤집는다', () => {
    const todos = sample();
    const result = S.toggleTodo(todos, 'a');
    assert.equal(result[0].completed, true);
    assert.ok(result[1] === todos[1], '다른 항목은 같은 객체여야 함');
    assert.equal(todos[0].completed, false, '원본은 그대로');
  });

  test('updateTitle: 제목을 바꾸고 공백은 지운다', () => {
    const result = S.updateTitle(sample(), 'b', '  새 제목 ');
    assert.equal(result[1].title, '새 제목');
    assert.equal(result[1].completed, true, '다른 속성은 유지');
  });

  test('updateTitle: 빈 제목이면 항목을 삭제한다', () => {
    assert.deepEqual(ids(S.updateTitle(sample(), 'b', '  ')), ['a', 'c']);
  });

  test('removeTodo: 해당 id만 지운다', () => {
    assert.deepEqual(ids(S.removeTodo(sample(), 'a')), ['b', 'c']);
    assert.deepEqual(ids(S.removeTodo(sample(), 'zzz')), ['a', 'b', 'c']);
  });

  test('setAllCompleted: 모두 완료 / 모두 해제', () => {
    assert.ok(S.setAllCompleted(sample(), true).every((todo) => todo.completed));
    assert.ok(S.setAllCompleted(sample(), false).every((todo) => !todo.completed));
  });

  test('clearCompleted: 완료 항목만 지운다', () => {
    assert.deepEqual(ids(S.clearCompleted(sample())), ['a', 'c']);
  });

  test('filterTodos: 전체 / 진행 중 / 완료', () => {
    assert.deepEqual(ids(S.filterTodos(sample(), 'all')), ['a', 'b', 'c']);
    assert.deepEqual(ids(S.filterTodos(sample(), 'active')), ['a', 'c']);
    assert.deepEqual(ids(S.filterTodos(sample(), 'completed')), ['b']);
    assert.deepEqual(ids(S.filterTodos(sample(), 'unknown')), ['a', 'b', 'c']);
  });

  test('countActive: 남은 개수', () => {
    assert.equal(S.countActive(sample()), 2);
    assert.equal(S.countActive([]), 0);
  });

  test('parseFilter: 주소의 해시를 필터로 바꾼다', () => {
    assert.equal(S.parseFilter('#/active'), 'active');
    assert.equal(S.parseFilter('#/completed'), 'completed');
    assert.equal(S.parseFilter('#/'), 'all');
    assert.equal(S.parseFilter(''), 'all');
    assert.equal(S.parseFilter('#/nope'), 'all');
    assert.equal(S.parseFilter(undefined), 'all');
  });

  test('parse: 깨진 JSON이나 배열이 아닌 값은 빈 목록', () => {
    assert.deepEqual(S.parse('{not json'), []);
    assert.deepEqual(S.parse('{"a":1}'), []);
    assert.deepEqual(S.parse(null), []);
    assert.deepEqual(S.parse(''), []);
  });

  test('sanitize: 잘못된 항목과 중복 id를 버리고 값을 정리한다', () => {
    const result = S.sanitize([
      { id: 'a', title: ' A ', completed: 'yes' },
      { id: 'a', title: '중복' },
      { id: 'b', title: '   ' },
      { title: 'id 없음' },
      null,
      'text',
      { id: 7, title: '숫자 id', completed: true, createdAt: 5 },
    ]);
    assert.deepEqual(result, [
      { id: 'a', title: 'A', completed: false, createdAt: 0 },
      { id: '7', title: '숫자 id', completed: true, createdAt: 5 },
    ]);
  });

  test('save/load: 저장한 목록을 그대로 불러온다', () => {
    const storage = memoryStorage();
    assert.equal(S.save(storage, sample(), 'k'), true);
    assert.deepEqual(S.load(storage, 'k'), sample());
    assert.deepEqual(S.load(storage, 'other'), []);
  });

  test('save/load: 저장소가 없거나 오류가 나도 예외를 던지지 않는다', () => {
    const broken = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('quota');
      },
    };
    assert.equal(S.save(broken, sample(), 'k'), false);
    assert.deepEqual(S.load(broken, 'k'), []);
    assert.equal(S.save(null, sample(), 'k'), false);
    assert.deepEqual(S.load(null, 'k'), []);
  });
})();
