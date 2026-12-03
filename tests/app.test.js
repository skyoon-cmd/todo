(function () {
  'use strict';

  const KEY = 'todo-test';

  function memoryStorage(initial) {
    const data = new Map(initial ? [[KEY, JSON.stringify(initial)]] : []);
    return {
      getItem: (key) => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: (key) => data.delete(key),
      saved: () => JSON.parse(data.get(KEY) || '[]'),
    };
  }

  function seed(todos) {
    return todos.map((todo, index) => ({ id: `t${index + 1}`, title: todo.title, completed: !!todo.completed, createdAt: index }));
  }

  /** 앱을 화면 밖 영역에 띄우고 테스트가 끝나면 정리한다. */
  function uiTest(name, setup, fn) {
    if (typeof setup === 'function') {
      fn = setup;
      setup = {};
    }
    test(`[화면] ${name}`, () => {
      location.hash = '';
      const storage = 'storage' in setup ? setup.storage : memoryStorage(setup.todos && seed(setup.todos));
      const root = document.createElement('div');
      document.getElementById('fixture').appendChild(root);
      const app = TodoApp.create(root, { storage, storageKey: KEY });
      const $ = (selector) => root.querySelector(selector);
      const $$ = (selector) => Array.from(root.querySelectorAll(selector));
      try {
        fn({ app, root, storage, $, $$, titles: () => $$('.todo-item .title').map((node) => node.textContent) });
      } finally {
        app.destroy();
        root.remove();
        location.hash = '';
      }
    });
  }

  function add(ctx, text) {
    ctx.$('.new-todo').value = text;
    ctx.$('.new-todo-form').requestSubmit();
  }

  function press(element, key, extra) {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra }));
  }

  function dblclick(element) {
    element.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
  }

  uiTest('처음에는 빈 상태 안내만 보인다', (ctx) => {
    assert.equal(ctx.$$('.todo-item').length, 0);
    assert.ok(!ctx.$('.empty').hidden, '빈 상태 안내가 보여야 함');
    assert.ok(ctx.$('.footer').hidden, '바닥글은 숨겨져야 함');
    assert.ok(ctx.$('.progress').hidden, '진행률은 숨겨져야 함');
  });

  uiTest('입력하고 제출하면 추가되고 저장된다', (ctx) => {
    add(ctx, '  우유 사기  ');
    add(ctx, '운동하기');
    assert.deepEqual(ctx.titles(), ['우유 사기', '운동하기']);
    assert.equal(ctx.$('.new-todo').value, '', '입력창은 비워져야 함');
    assert.deepEqual(ctx.storage.saved().map((todo) => todo.title), ['우유 사기', '운동하기']);
    assert.equal(ctx.$('.count').textContent, '남은 할 일 2개');
    assert.ok(ctx.$('.empty').hidden && !ctx.$('.footer').hidden);
  });

  uiTest('공백만 입력하면 무시한다', (ctx) => {
    add(ctx, '    ');
    assert.equal(ctx.$$('.todo-item').length, 0);
    assert.deepEqual(ctx.storage.saved(), []);
  });

  uiTest('체크박스로 완료를 토글한다 (DOM 요소는 재사용)', { todos: [{ title: 'A' }, { title: 'B' }] }, (ctx) => {
    const item = ctx.$('.todo-item');
    item.querySelector('.toggle').click();
    assert.ok(item.classList.contains('completed'), 'completed 클래스');
    assert.ok(ctx.$('.todo-item') === item, '같은 <li>가 유지되어야 함');
    assert.equal(ctx.storage.saved()[0].completed, true);
    assert.equal(ctx.$('.count').textContent, '남은 할 일 1개');
    assert.equal(ctx.$('.progress-text').textContent, '1 / 2 완료');
    assert.equal(ctx.$('.progress-bar').style.width, '50%');
    assert.ok(!ctx.$('.clear-completed').hidden, '완료 항목 삭제 버튼이 보여야 함');
  });

  uiTest('더블클릭으로 수정하고 Enter로 저장한다', { todos: [{ title: '책 읽기' }] }, (ctx) => {
    dblclick(ctx.$('.title'));
    const input = ctx.$('.edit-input');
    assert.ok(input, '수정 입력창이 있어야 함');
    assert.equal(input.value, '책 읽기');
    assert.ok(ctx.$('.todo-item').classList.contains('editing'));
    input.value = '  책 두 권 읽기 ';
    press(input, 'Enter');
    assert.equal(ctx.$('.edit-input'), null, '수정 모드가 끝나야 함');
    assert.deepEqual(ctx.titles(), ['책 두 권 읽기']);
    assert.equal(ctx.storage.saved()[0].title, '책 두 권 읽기');
  });

  uiTest('한글 조합 중의 Enter로는 저장하지 않는다 (IME)', { todos: [{ title: '운동' }] }, (ctx) => {
    ctx.$('.edit-button').click();
    const input = ctx.$('.edit-input');
    input.value = '운동하기';
    press(input, 'Enter', { isComposing: true });
    assert.ok(ctx.$('.edit-input'), '아직 수정 중이어야 함');
    assert.equal(ctx.storage.saved()[0].title, '운동');
    press(input, 'Enter');
    assert.deepEqual(ctx.titles(), ['운동하기']);
  });

  uiTest('Esc를 누르면 수정을 취소한다', { todos: [{ title: '원래 제목' }] }, (ctx) => {
    ctx.$('.edit-button').click();
    const input = ctx.$('.edit-input');
    input.value = '바뀐 제목';
    press(input, 'Escape');
    assert.equal(ctx.$('.edit-input'), null);
    assert.deepEqual(ctx.titles(), ['원래 제목']);
    assert.equal(ctx.storage.saved()[0].title, '원래 제목', '저장된 값도 그대로여야 함');
  });

  uiTest('포커스를 잃으면 수정 내용을 저장한다', { todos: [{ title: '초안' }] }, (ctx) => {
    ctx.$('.edit-button').click();
    const input = ctx.$('.edit-input');
    input.value = '완성본';
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    assert.equal(ctx.$('.edit-input'), null);
    assert.deepEqual(ctx.titles(), ['완성본']);
  });

  uiTest('내용을 모두 지우고 저장하면 삭제한다', { todos: [{ title: 'A' }, { title: 'B' }] }, (ctx) => {
    dblclick(ctx.$('.title'));
    const input = ctx.$('.edit-input');
    input.value = '   ';
    press(input, 'Enter');
    assert.deepEqual(ctx.titles(), ['B']);
  });

  uiTest('다른 항목을 수정하기 시작하면 이전 수정은 저장된다', { todos: [{ title: 'A' }, { title: 'B' }] }, (ctx) => {
    const [first, second] = ctx.$$('.todo-item');
    first.querySelector('.edit-button').click();
    first.querySelector('.edit-input').value = 'A2';
    second.querySelector('.edit-button').click();
    assert.equal(first.querySelector('.edit-input'), null, '첫 항목 수정 종료');
    assert.ok(second.querySelector('.edit-input'), '둘째 항목 수정 시작');
    assert.equal(ctx.storage.saved()[0].title, 'A2');
  });

  uiTest('삭제 버튼으로 지운다', { todos: [{ title: 'A' }, { title: 'B' }] }, (ctx) => {
    ctx.$('.destroy').click();
    assert.deepEqual(ctx.titles(), ['B']);
    assert.deepEqual(ctx.storage.saved().map((todo) => todo.title), ['B']);
  });

  uiTest('필터로 진행 중 / 완료 항목만 본다', { todos: [{ title: 'A' }, { title: 'B', completed: true }] }, (ctx) => {
    ctx.$('[data-filter="active"]').click();
    assert.deepEqual(ctx.titles(), ['A']);
    assert.equal(ctx.$('[data-filter="active"]').getAttribute('aria-current'), 'page');
    assert.equal(ctx.$('[data-filter="all"]').getAttribute('aria-current'), null);
    ctx.$('[data-filter="completed"]').click();
    assert.deepEqual(ctx.titles(), ['B']);
    ctx.$('[data-filter="all"]').click();
    assert.deepEqual(ctx.titles(), ['A', 'B']);
  });

  uiTest('진행 중 필터에서 완료하면 목록에서 빠지고 안내가 바뀐다', { todos: [{ title: 'A' }] }, (ctx) => {
    ctx.$('[data-filter="active"]').click();
    ctx.$('.toggle').click();
    assert.deepEqual(ctx.titles(), []);
    assert.equal(ctx.$('.empty').textContent, '진행 중인 할 일이 없어요. 모두 끝냈네요!');
  });

  uiTest('완료 필터에서 새 항목을 추가하면 전체 보기로 바뀐다', { todos: [{ title: 'A', completed: true }] }, (ctx) => {
    ctx.$('[data-filter="completed"]').click();
    add(ctx, 'B');
    assert.equal(ctx.app.filter, 'all');
    assert.deepEqual(ctx.titles(), ['A', 'B']);
  });

  uiTest('모두 완료 토글', { todos: [{ title: 'A' }, { title: 'B', completed: true }] }, (ctx) => {
    const toggleAll = ctx.$('[data-ref="toggleAll"]');
    assert.equal(toggleAll.checked, false);
    toggleAll.click();
    assert.ok(ctx.storage.saved().every((todo) => todo.completed), '모두 완료');
    assert.equal(toggleAll.checked, true);
    toggleAll.click();
    assert.ok(ctx.storage.saved().every((todo) => !todo.completed), '모두 해제');
  });

  uiTest('전체 선택 / 전체 해제 버튼', { todos: [{ title: 'A' }, { title: 'B', completed: true }] }, (ctx) => {
    const selectAll = ctx.$('[data-ref="selectAll"]');
    const deselectAll = ctx.$('[data-ref="deselectAll"]');
    assert.ok(!ctx.$('.bulk-actions').hidden, '버튼 줄이 보여야 함');
    assert.ok(!selectAll.disabled && !deselectAll.disabled, '일부만 완료면 둘 다 사용 가능');

    selectAll.click();
    assert.ok(ctx.storage.saved().every((todo) => todo.completed), '전체 선택');
    assert.equal(ctx.$$('.toggle:checked').length, 2);
    assert.ok(selectAll.disabled && !deselectAll.disabled);

    deselectAll.click();
    assert.ok(ctx.storage.saved().every((todo) => !todo.completed), '전체 해제');
    assert.equal(ctx.$$('.toggle:checked').length, 0);
    assert.ok(!selectAll.disabled && deselectAll.disabled);
  });

  uiTest('할 일이 없으면 전체 선택 / 해제 버튼을 숨긴다', (ctx) => {
    assert.ok(ctx.$('.bulk-actions').hidden);
  });

  uiTest('완료 항목 삭제', { todos: [{ title: 'A' }, { title: 'B', completed: true }, { title: 'C', completed: true }] }, (ctx) => {
    ctx.$('.clear-completed').click();
    assert.deepEqual(ctx.titles(), ['A']);
    assert.ok(ctx.$('.clear-completed').hidden, '버튼이 숨겨져야 함');
  });

  uiTest('저장된 목록을 불러온다', { todos: [{ title: '기존 항목', completed: true }] }, (ctx) => {
    assert.deepEqual(ctx.titles(), ['기존 항목']);
    assert.ok(ctx.$('.todo-item').classList.contains('completed'));
    assert.equal(ctx.$('.toggle').checked, true);
  });

  uiTest('HTML은 글자 그대로 표시한다 (XSS 방지)', (ctx) => {
    const text = '<img src=x onerror="window.__xss=1">';
    add(ctx, text);
    assert.equal(ctx.$('.title').textContent, text);
    assert.equal(ctx.$('.todo-list img'), null);
    assert.equal(window.__xss, undefined);
  });

  uiTest('다른 탭에서 바뀐 내용을 반영한다 (수정 중인 입력값은 유지)', { storage: window.localStorage }, (ctx) => {
    try {
      const write = (todos) => {
        const value = JSON.stringify(todos);
        localStorage.setItem(KEY, value);
        window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: value, storageArea: localStorage }));
      };
      write(seed([{ title: 'A' }, { title: 'B' }]));
      assert.deepEqual(ctx.titles(), ['A', 'B']);

      ctx.$('.edit-button').click();
      ctx.$('.edit-input').value = '입력 중';
      write(seed([{ title: 'A' }, { title: 'B', completed: true }, { title: 'C' }]));
      assert.equal(ctx.$('.edit-input').value, '입력 중', '수정 중인 값이 사라지면 안 됨');
      assert.equal(ctx.$$('.todo-item.completed').length, 1);
      assert.equal(ctx.$$('.todo-item').length, 3);

      write(seed([{ title: 'B' }]).map((todo) => ({ ...todo, id: 'other' })));
      assert.equal(ctx.$('.edit-input'), null, '수정하던 항목이 지워지면 수정 모드도 끝남');
      assert.deepEqual(ctx.titles(), ['B']);
    } finally {
      localStorage.removeItem(KEY);
    }
  });

  uiTest('저장소를 쓸 수 없으면 안내하고, 앱은 계속 동작한다', { storage: null }, (ctx) => {
    assert.ok(!ctx.$('.notice').hidden, '안내가 보여야 함');
    add(ctx, '메모리에만');
    assert.deepEqual(ctx.titles(), ['메모리에만']);
  });

  uiTest('저장에 실패하면 안내를 보여 준다', {
    storage: {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    },
  }, (ctx) => {
    assert.ok(ctx.$('.notice').hidden, '처음에는 안내 없음');
    add(ctx, 'A');
    assert.ok(!ctx.$('.notice').hidden, '저장 실패 안내');
    assert.deepEqual(ctx.titles(), ['A']);
  });
})();
