/**
 * 의존성 없는 아주 작은 테스트 도구. tests/index.html을 브라우저로 열면 실행된다.
 * 결과는 화면과 document.title("PASS n/n" 또는 "FAIL n/m")에 표시된다.
 */
(function (global) {
  'use strict';

  const tests = [];

  function test(name, fn) {
    tests.push({ name, fn });
  }

  function format(value) {
    try {
      return JSON.stringify(value);
    } catch (error) {
      return String(value);
    }
  }

  function fail(message, actual, expected) {
    const detail = `기대값 ${format(expected)}, 실제값 ${format(actual)}`;
    throw new Error(message ? `${message}: ${detail}` : detail);
  }

  const assert = {
    ok(value, message = '참이어야 합니다') {
      if (!value) throw new Error(message);
    },
    equal(actual, expected, message) {
      if (actual !== expected) fail(message, actual, expected);
    },
    deepEqual(actual, expected, message) {
      if (format(actual) !== format(expected)) fail(message, actual, expected);
    },
  };

  function runTests() {
    const list = document.getElementById('results');
    let passed = 0;
    for (const { name, fn } of tests) {
      const item = document.createElement('li');
      try {
        fn();
        passed += 1;
        item.className = 'pass';
        item.textContent = `✓ ${name}`;
      } catch (error) {
        item.className = 'fail';
        item.textContent = `✗ ${name} — ${error && error.message}`;
      }
      list.appendChild(item);
    }
    const failed = tests.length - passed;
    const summary = failed ? `FAIL ${passed}/${tests.length}` : `PASS ${passed}/${tests.length}`;
    document.getElementById('summary').textContent = summary;
    document.title = summary;
    document.body.dataset.result = failed ? 'fail' : 'pass';
  }

  global.test = test;
  global.assert = assert;
  global.runTests = runTests;
})(window);
