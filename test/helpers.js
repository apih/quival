import { strict as assert } from 'assert';
import {
  escapeRegExp,
  flattenObject,
  getByPath,
  isDigits,
  isEmpty,
  isNumeric,
  isPlainObject,
  isValidDate,
  parseCsvString,
  parseDate,
  parseDateByFormat,
  setByPath,
  toCamelCase,
  toCharacterLength,
  toSnakeCase,
} from '../src/helpers.js';

describe('Helpers', () => {
  it('toCamelCase', () => {
    assert.equal(toCamelCase('a_test_name'), 'aTestName');
    assert.equal(toCamelCase('_test_name'), 'testName');
    assert.equal(toCamelCase('a-test-name'), 'aTestName');
    assert.equal(toCamelCase('-test-name'), 'testName');
    assert.equal(toCamelCase('a test name'), 'aTestName');
    assert.equal(toCamelCase(' test name'), 'testName');
    assert.equal(toCamelCase('a__test__name'), 'aTestName');
    assert.equal(toCamelCase('a--test--name'), 'aTestName');
    assert.equal(toCamelCase('a___test___name'), 'aTestName');
  });

  it('toSnakeCase', () => {
    assert.equal(toSnakeCase('aTestName'), 'a_test_name');
    assert.equal(toSnakeCase('a_testName'), 'a_test_name');
    assert.equal(toSnakeCase('ATESTNAME'), 'a_t_e_s_t_n_a_m_e');
  });

  it('escapeRegExp', () => {
    assert.equal(escapeRegExp('.*+?^${}()|[]\\'), '\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\');
  });

  it('getByPath', () => {
    assert.equal(getByPath({ a: { b: 1 } }, 'a.b'), 1);
    assert.equal(getByPath({ a: [1, { c: 2 }] }, 'a.1.c'), 2);
    assert.equal(getByPath({ a: null }, 'a.b'), undefined);
    assert.equal(getByPath({ a: undefined }, 'a.b'), undefined);
    assert.equal(getByPath({ a: null }, 'a.b', 'default'), 'default');
  });

  it('setByPath', () => {
    let obj = { a: { b: 1 } };
    setByPath(obj, 'a.b', 3);

    assert.deepEqual(obj, { a: { b: 3 } });

    obj = { a: [1, { c: 2 }] };
    setByPath(obj, 'a.1.c', 5);

    assert.deepEqual(obj, { a: [1, { c: 5 }] });

    obj = {};
    setByPath(obj, 'x', 42);
    assert.deepEqual(obj, { x: 42 });

    obj = {};
    setByPath(obj, 'a.b.c', 'deep');
    assert.deepEqual(obj, { a: { b: { c: 'deep' } } });
  });

  it('flattenObject', () => {
    assert.deepEqual(flattenObject({ a: 1, b: { x: 41, y: 42 } }), { a: 1, 'b.x': 41, 'b.y': 42 });
    assert.deepEqual(flattenObject({ a: 1, b: [71, 73, 75] }), { a: 1, 'b.0': 71, 'b.1': 73, 'b.2': 75 });
  });

  it('parseCsvString', () => {
    assert.deepEqual(parseCsvString('a,b,c'), ['a', 'b', 'c']);
    assert.deepEqual(parseCsvString('a, b, c'), ['a', ' b', ' c']);
    assert.deepEqual(parseCsvString('"a","b","c"'), ['a', 'b', 'c']);
    assert.deepEqual(parseCsvString('"a", "b", "c"'), ['a', 'b', 'c']);
    assert.deepEqual(parseCsvString('"a", "b", ""'), ['a', 'b', '']);

    assert.deepEqual(parseCsvString('"r2""c1","r2c2","r2c3"'), ['r2"c1', 'r2c2', 'r2c3']);
    assert.deepEqual(parseCsvString('"r2""c1",r2c2,r2c3'), ['r2"c1', 'r2c2', 'r2c3']);
    assert.deepEqual(parseCsvString('r1c1,"r1,c2",r1c3'), ['r1c1', 'r1,c2', 'r1c3']);
    assert.deepEqual(parseCsvString('"r2""c1",r2c2,"r2""""c3"'), ['r2"c1', 'r2c2', 'r2""c3']);
    assert.deepEqual(parseCsvString('r1c1,"r1,c2","r1"",""c3"'), ['r1c1', 'r1,c2', 'r1","c3']);
  });

  it('parseDate', () => {
    const date1 = new Date('2023/08/11 00:00:00');
    const date2 = new Date('2023/08/11 08:40:50 am');
    const date3 = new Date();
    date3.setHours(8);
    date3.setMinutes(40);
    date3.setSeconds(50);
    date3.setMilliseconds(0);

    assert.deepEqual(parseDate(date1), date1);
    assert.deepEqual(parseDate(date2), date2);
    assert.deepEqual(parseDate(date3), date3);

    assert.deepEqual(parseDate('11-08-2023'), date1);
    assert.deepEqual(parseDate('11-08-2023 08:40:50'), date2);
    assert.deepEqual(parseDate('11-08-2023 08:40:50 am'), date2);
    assert.deepEqual(parseDate('11/08/2023'), date1);
    assert.deepEqual(parseDate('11/08/2023 08:40:50'), date2);
    assert.deepEqual(parseDate('11/08/2023 08:40:50 am'), date2);
    assert.deepEqual(parseDate('11.08.2023'), date1);
    assert.deepEqual(parseDate('11.08.2023 08:40:50'), date2);
    assert.deepEqual(parseDate('11.08.2023 08:40:50 am'), date2);

    assert.deepEqual(parseDate('2023-08-11'), date1);
    assert.deepEqual(parseDate('2023-08-11 08:40:50'), date2);
    assert.deepEqual(parseDate('2023-08-11 08:40:50 am'), date2);
    assert.deepEqual(parseDate('2023/08/11'), date1);
    assert.deepEqual(parseDate('2023/08/11 08:40:50'), date2);
    assert.deepEqual(parseDate('2023/08/11 08:40:50 am'), date2);
    assert.deepEqual(parseDate('2023.08.11'), date1);
    assert.deepEqual(parseDate('2023.08.11 08:40:50'), date2);
    assert.deepEqual(parseDate('2023.08.11 08:40:50 am'), date2);

    assert.deepEqual(parseDate('08:40:50 2023-08-11'), date2);
    assert.deepEqual(parseDate('08:40:50 am 2023-08-11'), date2);
    assert.deepEqual(parseDate('08:40:50 2023/08/11'), date2);
    assert.deepEqual(parseDate('08:40:50 am 2023/08/11'), date2);
    assert.deepEqual(parseDate('08:40:50 2023.08.11'), date2);
    assert.deepEqual(parseDate('08:40:50 am 2023.08.11'), date2);

    assert.deepEqual(parseDate('08:40:50'), date3);
    assert.deepEqual(parseDate('08:40:50 am'), date3);
    assert.deepEqual(parseDate('08:40:50'), date3);
    assert.deepEqual(parseDate('08:40:50 am'), date3);
    assert.deepEqual(parseDate('08:40:50'), date3);
    assert.deepEqual(parseDate('08:40:50 am'), date3);

    const date4 = new Date('2023/08/11 00:30:00');
    assert.deepEqual(parseDate('2023-08-11 12:30:00 am'), date4);
    assert.deepEqual(parseDate('11-08-2023 12:30:00 am'), date4);
    assert.deepEqual(parseDate('12:30:00 am 2023-08-11'), date4);

    const date5 = new Date('2026/01/03 12:10:17');
    assert.deepEqual(parseDate('2026-01-03 12:10:17'), date5);
    assert.deepEqual(parseDate('03-01-2026 12:10:17'), date5);
    assert.deepEqual(parseDate('12:10:17 2026-01-03'), date5);

    const date6 = new Date('2023/08/11 08:40:00');
    assert.deepEqual(parseDate('08:40 2023-08-11'), date6);
    assert.deepEqual(parseDate('08:40 am 2023-08-11'), date6);
    assert.deepEqual(parseDate('08:40 11-08-2023'), date6);
    assert.deepEqual(parseDate('08:40 am 11-08-2023'), date6);
  });

  it('parseDate with relative strings', () => {
    const assertNear = (actual, expected) => assert(Math.abs(actual - expected) < 1000, `${actual} is not near ${expected}`);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    assertNear(parseDate('now'), new Date());
    assertNear(parseDate(' NOW '), new Date());

    assert.deepEqual(parseDate('today'), today);
    assert.deepEqual(parseDate('Today'), today);
    assert.deepEqual(parseDate('yesterday'), new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1));
    assert.deepEqual(parseDate('tomorrow'), new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1));

    const offsets = {
      '+30 seconds': ['Seconds', 30],
      '-15 minutes': ['Minutes', -15],
      '+2 hours': ['Hours', 2],
      '+1 day': ['Date', 1],
      '-3days': ['Date', -3],
      '+2 weeks': ['Date', 14],
      '-1 month': ['Month', -1],
      '+10 years': ['FullYear', 10],
      '1 day': ['Date', 1],
      '2weeks': ['Date', 14],
      '0 days': ['Date', 0],
      'last day': ['Date', -1],
      'last weeks': ['Date', -7],
      'Last  Month': ['Month', -1],
      'last year': ['FullYear', -1],
      'this hour': ['Hours', 0],
      'this month': ['Month', 0],
      'next second': ['Seconds', 1],
      'next day': ['Date', 1],
      'next weeks': ['Date', 7],
      'Next Year': ['FullYear', 1],
    };

    for (const [value, [unit, amount]] of Object.entries(offsets)) {
      const expected = new Date();
      expected[`set${unit}`](expected[`get${unit}`]() + amount);

      assertNear(parseDate(value), expected);
    }

    // A modifier with singular week moves to Monday of the target week
    const monday = new Date();
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

    for (const [value, amount] of Object.entries({ 'last week': -7, 'this week': 0, 'NEXT  Week': 7 })) {
      const expected = new Date(monday);
      expected.setDate(expected.getDate() + amount);

      assertNear(parseDate(value), expected);
    }
  });

  it('parseDateByFormat', () => {
    const date1 = new Date('2023/08/11 00:00:00');
    const date2 = new Date('2023/08/11 08:40:50 am');
    const date3 = new Date();
    date3.setHours(8);
    date3.setMinutes(40);
    date3.setSeconds(50);
    date3.setMilliseconds(0);

    assert.deepEqual(parseDateByFormat('08-11-2023', 'm-d-Y'), date1);
    assert.deepEqual(parseDateByFormat('08-11-23', 'm-d-y'), date1);
    assert.deepEqual(parseDateByFormat('08-11-2023 08:40:50', 'm-d-Y H:i:s'), date2);
    assert.deepEqual(parseDateByFormat('08-11-23 08:40:50', 'm-d-y H:i:s'), date2);
    assert.deepEqual(parseDateByFormat('08-11-2023 08:40:50 am', 'm-d-Y H:i:s a'), date2);
    assert.deepEqual(parseDateByFormat('08-11-23 08:40:50 am', 'm-d-y H:i:s a'), date2);

    const date4 = new Date('2023/08/11 00:30:00');
    assert.deepEqual(parseDateByFormat('08-11-2023 12:30:00 am', 'm-d-Y H:i:s a'), date4);

    const date5 = new Date('2026/01/03 12:10:17');
    assert.deepEqual(parseDateByFormat('01-03-2026 12:10:17', 'm-d-Y H:i:s'), date5);

    assert.deepEqual(parseDateByFormat(11082023, 'dmY'), date1);
  });

  it('isDigits', () => {
    assert(isDigits(123));
    assert(isDigits('123'));
    assert(!isDigits('abc'));
    assert(!isDigits('abc123'));
  });

  it('isEmpty', () => {
    assert(isEmpty(''));
    assert(isEmpty(null));
    assert(isEmpty(undefined));
    assert(!isEmpty(123));
    assert(!isEmpty('abc'));
    assert(!isEmpty({}));
    assert(!isEmpty([]));
  });

  it('isNumeric', () => {
    assert(isNumeric(123));
    assert(isNumeric('123'));
    assert(!isNumeric('abc'));
    assert(!isNumeric(true));

    for (const value of [' 5 ', '5.', '+5', '.5', '1e3', '\t5\n']) {
      assert(isNumeric(value), value);
    }

    for (const value of ['', '  ', '0x1A', '0b11', '0o7', 'Infinity', 'NaN', '1_000', '5 5', null, [], [5]]) {
      assert(!isNumeric(value), value);
    }
  });

  it('isPlainObject', () => {
    assert(isPlainObject({}));
    assert(!isPlainObject([]));
    assert(!isPlainObject(new Date()));
  });

  it('isValidDate', () => {
    assert(isValidDate(new Date()));
    assert(isValidDate(new Date('2023/08/11 00:00:00')));
    assert(isValidDate(new Date('2023/08/11 08:40:50 am')));
    assert(isValidDate(new Date('08:40:50 am 2023/08/11')));
    assert(!isValidDate(new Date('')));
    assert(!isValidDate(new Date('08:40:50 am')));
  });

  it('toCharacterLength', () => {
    assert.equal(toCharacterLength(''), 0);
    assert.equal(toCharacterLength('abc'), 3);
    assert.equal(toCharacterLength('é中'), 2);
    assert.equal(toCharacterLength('😀'), 1);
    assert.equal(toCharacterLength('ab😀'), 3);
    assert.equal(toCharacterLength('𝒳𝒴'), 2);
    assert.equal(toCharacterLength('👍🏽'), 2);
    assert.equal(toCharacterLength('👨‍👩‍👧'), 5);
    assert.equal(toCharacterLength('\uD800a'), 2);
  });
});
