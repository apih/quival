/*!
 * quival v0.6.1 (git+https://github.com/apih/quival.git)
 * (c) 2023 Mohd Hafizuddin M Marzuki <hafizuddin_83@yahoo.com>
 * Released under the MIT License.
 */
var quival = (function (exports) {
  'use strict';

  const castToIntegers = (value) => (value && /^\d*$/.test(value) ? parseInt(value) : value);
  const buildDate = (years, months, days, hours, minutes, seconds, meridiem) => {
    if (years >= 10 && years < 100) {
      years += 2000;
    }
    if (meridiem !== null) {
      meridiem = meridiem.toLowerCase();
      if (meridiem === 'pm' && hours < 12) {
        hours += 12;
      } else if (meridiem === 'am' && hours === 12) {
        hours = 0;
      }
    }
    return new Date(`${years}-${months}-${days} ${hours}:${minutes}:${seconds}`);
  };
  function toCamelCase(string) {
    return string
      .replace(/[-_]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/(\s\w)/g, (match) => match[1].toUpperCase());
  }
  function toSnakeCase(string) {
    return string.replace(/(.)(?=[A-Z])/g, (match) => match + '_').toLowerCase();
  }
  function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  const wildcardRegExps = new Map();
  function wildcardToRegExp(pattern) {
    let regExp = wildcardRegExps.get(pattern);
    if (typeof regExp === 'undefined') {
      regExp = new RegExp(`^${pattern.split('*').map(escapeRegExp).join('([^.]*)')}$`);
      wildcardRegExps.set(pattern, regExp);
    }
    return regExp;
  }
  function getByPath(obj, path, defaultValue) {
    const keys = path.split('.');
    let current = obj;
    for (const key of keys) {
      if (current === null || current === undefined || !Object.hasOwn(current, key)) {
        return defaultValue;
      }
      current = current[key];
    }
    return current;
  }
  function flattenObject(obj, prefix = '') {
    return Object.keys(obj).reduce((accumulator, key) => {
      const prefixedKey = prefix ? `${prefix}.${key}` : key;
      if (typeof obj[key] === 'object' && obj[key] !== null) {
        Object.assign(accumulator, flattenObject(obj[key], prefixedKey));
      } else {
        accumulator[prefixedKey] = obj[key];
      }
      return accumulator;
    }, {});
  }
  function parseCsvString(value) {
    const result = [];
    let current = '';
    let insideQuotes = false;
    for (let i = 0; i < value.length; i++) {
      const char = value[i];
      if (char === '"') {
        if (insideQuotes && value[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          insideQuotes = !insideQuotes;
          if (insideQuotes) {
            current = current.trim();
          }
        }
      } else if (char === ',' && !insideQuotes) {
        result.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current);
    return result;
  }
  const applyRelativeOffset = (date, amount, unit) => {
    if (unit === 'second') {
      date.setSeconds(date.getSeconds() + amount);
    } else if (unit === 'minute') {
      date.setMinutes(date.getMinutes() + amount);
    } else if (unit === 'hour') {
      date.setHours(date.getHours() + amount);
    } else if (unit === 'day') {
      date.setDate(date.getDate() + amount);
    } else if (unit === 'week') {
      date.setDate(date.getDate() + amount * 7);
    } else if (unit === 'month') {
      date.setMonth(date.getMonth() + amount);
    } else if (unit === 'year') {
      date.setFullYear(date.getFullYear() + amount);
    }
    return date;
  };
  function parseDate(value) {
    if (value instanceof Date) {
      return value;
    } else if (isEmpty(value) || typeof value !== 'string') {
      return new Date('');
    }
    const keyword = value.trim().toLowerCase();
    if (keyword === 'now') {
      return new Date();
    }
    if (keyword === 'today' || keyword === 'yesterday' || keyword === 'tomorrow') {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      return applyRelativeOffset(date, keyword === 'yesterday' ? -1 : keyword === 'tomorrow' ? 1 : 0, 'day');
    }
    const relativeMatch = keyword.match(/^(?:(last|this|next)\s+|([+-]?)(\d+)\s*)(second|minute|hour|day|week|month|year)(s?)$/);
    if (relativeMatch !== null) {
      const [, modifier, sign, amount, unit, plural] = relativeMatch;
      if (!modifier) {
        return applyRelativeOffset(new Date(), (sign === '-' ? -1 : 1) * parseInt(amount, 10), unit);
      }
      const date = new Date();
      const offset = {
        last: -1,
        this: 0,
        next: 1,
      }[modifier];
      // Same as PHP, last, this or next week moves to Monday of that week
      if (unit === 'week' && !plural) {
        return applyRelativeOffset(date, offset * 7 - ((date.getDay() + 6) % 7), 'day');
      }
      return applyRelativeOffset(date, offset, unit);
    }
    let match, years, months, days, hours, minutes, seconds, meridiem;
    if ((match = value.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})\s?((\d{1,2}):(\d{1,2})(:(\d{1,2}))?\s?(am|pm)?)?/i)) !== null) {
      [, days, months, years, , hours = 0, minutes = 0, , seconds = 0, meridiem = null] = match.map(castToIntegers);
    } else if (
      (match = value.match(/^(\d{2,4})[.\/-](\d{1,2})[.\/-](\d{1,2})\s?((\d{1,2}):(\d{1,2})(:(\d{1,2}))?\s?(am|pm)?)?/i)) !== null ||
      (match = value.match(/^(\d{4})(\d{2})(\d{2})\s?((\d{2})(\d{2})((\d{2}))?\s?(am|pm)?)?/i)) !== null
    ) {
      [, years, months, days, , hours = 0, minutes = 0, , seconds = 0, meridiem = null] = match.map(castToIntegers);
    } else if ((match = value.match(/(\d{1,2}):(\d{1,2})(:(\d{1,2}))?\s?(am|pm)?\s?(\d{4})[.\/-](\d{2})[.\/-](\d{2})/i))) {
      [, hours, minutes, , seconds = 0, meridiem = null, years, months, days] = match.map(castToIntegers);
    } else if ((match = value.match(/(\d{1,2}):(\d{1,2})(:(\d{1,2}))?\s?(am|pm)?\s?(\d{2})[.\/-](\d{2})[.\/-](\d{4})/i))) {
      [, hours, minutes, , seconds = 0, meridiem = null, days, months, years] = match.map(castToIntegers);
    } else if ((match = value.match(/(\d{1,2}):(\d{1,2})(:(\d{1,2}))?\s?(am|pm)?/i))) {
      const current = new Date();
      years = current.getFullYear();
      months = current.getMonth() + 1;
      days = current.getDate();
      [, hours = 0, minutes = 0, , seconds = 0, meridiem = null] = match.map(castToIntegers);
    } else {
      return new Date(value);
    }
    return buildDate(years, months, days, hours, minutes, seconds, meridiem);
  }
  const DATE_FORMAT_PATTERNS = {
    Y: '(\\d{4})',
    y: '(\\d{2})',
    m: '(\\d{2})',
    n: '([1-9]\\d?)',
    d: '(\\d{2})',
    j: '([1-9]\\d?)',
    G: '([1-9]\\d?)',
    g: '([1-9]\\d?)',
    H: '(\\d{2})',
    h: '(\\d{2})',
    i: '(\\d{2})',
    s: '(\\d{2})',
    A: '(AM|PM)',
    a: '(am|pm)',
  };
  function parseDateByFormat(value, format) {
    if (isEmpty(value)) {
      return new Date('');
    }
    value = String(value);
    format = format.split('');
    let pattern = '^';
    let indices = {
      years: -1,
      months: -1,
      days: -1,
      hours: -1,
      minutes: -1,
      seconds: -1,
      meridiem: -1,
    };
    let index = 1;
    for (const char of format) {
      if (Object.hasOwn(DATE_FORMAT_PATTERNS, char)) {
        pattern += DATE_FORMAT_PATTERNS[char];
        if (['Y', 'y'].indexOf(char) !== -1) {
          indices.years = index++;
        } else if (['m', 'n'].indexOf(char) !== -1) {
          indices.months = index++;
        } else if (['d', 'j'].indexOf(char) !== -1) {
          indices.days = index++;
        } else if (['G', 'g', 'H', 'h'].indexOf(char) !== -1) {
          indices.hours = index++;
        } else if (char === 'i') {
          indices.minutes = index++;
        } else if (char === 's') {
          indices.seconds = index++;
        } else if (['A', 'a'].indexOf(char) !== -1) {
          indices.meridiem = index++;
        }
      } else {
        pattern += '\\' + char;
      }
    }
    pattern += '$';
    let match = value.match(new RegExp(pattern));
    if (match === null) {
      return new Date('');
    }
    match = match.map(castToIntegers);
    const current = new Date();
    let years = match[indices.years];
    let months = match[indices.months];
    let days = match[indices.days];
    let hours = match[indices.hours] ?? 0;
    let minutes = match[indices.minutes] ?? 0;
    let seconds = match[indices.seconds] ?? 0;
    let meridiem = match[indices.meridiem] ?? null;
    if (!years && !months && !days) {
      years = current.getFullYear();
      months = current.getMonth() + 1;
      days = current.getDate();
    } else if (years && !months && !days) {
      months = 1;
      days = 1;
    } else if (!years && months && !days) {
      years = current.getFullYear();
      days = 1;
    } else if (!years && !months && days) {
      years = current.getFullYear();
      months = current.getMonth() + 1;
    }
    return buildDate(years, months, days, hours, minutes, seconds, meridiem);
  }
  function isDigits(value) {
    return String(value).search(/[^0-9]/) === -1;
  }
  function isEmpty(value) {
    return value === '' || value === null || typeof value === 'undefined';
  }
  function isNumeric(value) {
    if (typeof value === 'number') {
      return !isNaN(value);
    }
    // Plain decimal notation only, same as PHP's is_numeric()
    return typeof value === 'string' && /^[ \t\n\r\v\f]*[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?[ \t\n\r\v\f]*$/i.test(value);
  }
  function toCharacterLength(value) {
    // Count surrogate pairs as one character, same as PHP's mb_strlen()
    return value.length - (value.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0);
  }
  function isExponentWithinRange(value) {
    const match = String(value).match(/e([+-]?\d+)\s*$/i);
    // Laravel limits scientific notation exponents to between -1000 and 1000
    return match === null || Math.abs(parseInt(match[1], 10)) <= 1000;
  }
  function toBigDecimal(value) {
    const match = String(value)
      .trim()
      .match(/^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
    if (match === null) {
      return null;
    }
    const [, sign, integer, fraction = '', exponent = '0'] = match;
    const unscaled = BigInt(integer + fraction || '0');
    return {
      unscaled: sign === '-' ? -unscaled : unscaled,
      scale: fraction.length - parseInt(exponent, 10),
    };
  }
  function isNumericallyEqual(value1, value2) {
    // Same as PHP 8's == between numeric strings
    const parse = (value) => {
      const string = String(value).trim();
      const sign = string.startsWith('-') ? -1 : 1;
      // PHP flags 20 or more leading digits as an overflowed integer, even before a fraction or exponent
      if (string.match(/^[+-]?0*(\d*)/)[1].length >= 20) {
        return {
          integer: null,
          float: Number(string),
          overflow: sign,
        };
      }
      if (/^[+-]?\d+$/.test(string)) {
        const integer = BigInt(string);
        if (integer >= -(2n ** 63n) && integer < 2n ** 63n) {
          return {
            integer,
            float: Number(integer),
            overflow: 0,
          };
        }
        return {
          integer: null,
          float: Number(string),
          overflow: sign,
        };
      }
      return {
        integer: null,
        float: Number(string),
        overflow: 0,
      };
    };
    const number1 = parse(value1);
    const number2 = parse(value2);
    // Integers that overflow to the same side compare as strings
    if (number1.overflow !== 0 && number1.overflow === number2.overflow && number1.float === number2.float) {
      return String(value1) === String(value2);
    }
    if (number1.integer !== null && number2.integer !== null) {
      return number1.integer === number2.integer;
    }
    // A 64-bit integer never equals an overflowed integer
    if ((number1.integer !== null && number2.overflow !== 0) || (number2.integer !== null && number1.overflow !== 0)) {
      return false;
    }
    // Floats that both overflow to the same infinity compare as strings
    if (number1.float === number2.float && !Number.isFinite(number1.float)) {
      return String(value1) === String(value2);
    }
    return number1.float === number2.float;
  }
  function isPlainObject(value) {
    return Object.prototype.toString.call(value) === '[object Object]';
  }
  function isValidDate(value) {
    return value instanceof Date && value.toDateString() !== 'Invalid Date';
  }

  class Checkers {
    #distinctCache;
    #imageCache;
    constructor(validator) {
      this.#distinctCache = {};
      this.#imageCache = {};
      this.validator = validator;
    }
    // Internal helpers
    clearCaches() {
      this.#distinctCache = {};
      this.#imageCache = {};
    }
    castToString(value) {
      if (typeof value === 'boolean') {
        return value ? '1' : '';
      }
      return value === null || typeof value === 'undefined' ? '' : String(value);
    }
    isDependent(parameters) {
      const other = this.validator.getValue(parameters[0]);
      return parameters.slice(1).some((value) => value == other);
    }
    collectAndTest(checker, attribute, value, parameters, callback) {
      const result = parameters.map((other) => checker(other, this.validator.getValue(other)));
      return callback(result) ? checker(attribute, value) : true;
    }
    collectRequiredsThenTest(attribute, value, parameters, callback) {
      return this.collectAndTest(this.checkRequired, attribute, value, parameters, callback);
    }
    collectPresentsThenTest(attribute, value, parameters, callback) {
      return this.collectAndTest(this.checkPresent, attribute, value, parameters, callback);
    }
    collectMissingsThenTest(attribute, value, parameters, callback) {
      return this.collectAndTest(this.checkMissing, attribute, value, parameters, callback);
    }
    testStringUsingRegex(attribute, value, asciiRegex, unicodeRegex, isAscii = false) {
      if (typeof value !== 'string' && typeof value !== 'number') {
        return false;
      }
      value = String(value);
      if (isAscii || this.validator.hasRule(attribute, 'ascii')) {
        return asciiRegex.test(value);
      }
      return unicodeRegex.test(value);
    }
    compareValues(attribute, value, parameters, callback) {
      const parameter = parameters[0] ?? '';
      if (isEmpty(value) || parameter === '') {
        return false;
      }
      let otherValue = this.validator.getValue(parameter);
      // Laravel's ConvertEmptyStringsToNull middleware turns empty strings into null on the server
      if (otherValue === '') {
        otherValue = null;
      }
      const hasNumericRule = this.validator.hasRule(attribute, this.validator.numericRules);
      const useNumericSize = isNumeric(value) || hasNumericRule;
      const sizeOf = (subject) => {
        if (hasNumericRule && isNumeric(subject) && !isExponentWithinRange(subject)) {
          return NaN;
        } else if (useNumericSize && isNumeric(subject)) {
          return parseFloat(typeof subject === 'string' ? subject.trim() : subject);
        } else if (subject instanceof File) {
          return subject.size / 1024;
        } else if (Array.isArray(subject)) {
          return subject.length;
        } else if (isPlainObject(subject)) {
          return Object.keys(subject).length;
        } else if (typeof subject === 'boolean') {
          return subject ? 1 : 0;
        }
        return toCharacterLength(String(subject ?? ''));
      };
      const typeOf = (subject) => {
        if (subject === null || typeof subject === 'undefined') {
          return 'null';
        } else if (subject instanceof File) {
          return 'file';
        } else if (Array.isArray(subject) || isPlainObject(subject)) {
          return 'array';
        }
        return typeof subject;
      };
      if ((otherValue === null || typeof otherValue === 'undefined') && isNumeric(value) && isNumeric(parameter)) {
        return callback(sizeOf(value), parseFloat(String(parameter).trim()));
      }
      if (isNumeric(parameter)) {
        return false;
      }
      if (useNumericSize && isNumeric(value) && isNumeric(otherValue)) {
        return callback(sizeOf(value), sizeOf(otherValue));
      }
      if (typeOf(value) !== typeOf(otherValue)) {
        return false;
      }
      return callback(sizeOf(value), sizeOf(otherValue));
    }
    compareDates(attribute, value, parameters, callback) {
      const getDateFormat = (attribute) => {
        const rules = this.validator.getRule(attribute);
        const dateFormatRule = Array.isArray(rules) ? rules.find(([name]) => name === 'date_format') : null;
        return dateFormatRule ? dateFormatRule[1][0] : null;
      };
      const parseWithOptionalFormat = (value, format) => {
        if (format) {
          const parsed = parseDateByFormat(value, format);
          return isValidDate(parsed) ? parsed : parseDate(String(value));
        }
        return parseDate(value);
      };
      const format = getDateFormat(attribute);
      value = parseWithOptionalFormat(value, format);
      if (!isValidDate(value)) {
        return false;
      }
      const other = parameters[0] ?? '';
      const otherFormat = getDateFormat(other) ?? format;
      // Try the parameter as a date before as a field
      let otherValue = parseWithOptionalFormat(other, format ? otherFormat : null);
      if (!isValidDate(otherValue)) {
        otherValue = parseWithOptionalFormat(this.validator.getValue(other), otherFormat);
      }
      if (!isValidDate(otherValue)) {
        return false;
      }
      return callback(value.getTime(), otherValue.getTime());
    }
    // Type
    checkArray(attribute, value, parameters = []) {
      if (!(Array.isArray(value) || isPlainObject(value))) {
        return false;
      }
      if (parameters.length > 0) {
        for (const key of Object.keys(value)) {
          if (!parameters.includes(key)) {
            return false;
          }
        }
      }
      return true;
    }
    checkArrayKeys(attribute, value, parameters = []) {
      if (parameters.length === 0) {
        throw new Error('Validation rule array_keys requires at least 1 parameter.');
      }
      if (!(Array.isArray(value) || isPlainObject(value))) {
        return false;
      }
      return Object.keys(value).every((key) => parameters.includes(key));
    }
    checkList(attribute, value, parameters) {
      return Array.isArray(value);
    }
    checkBoolean(attribute, value, parameters = []) {
      if (parameters.includes('strict')) {
        return [true, false].includes(value);
      }
      return [true, false, 0, 1, '0', '1'].includes(value);
    }
    checkDate(attribute, value, parameters) {
      return isValidDate(parseDate(value));
    }
    checkFile(attribute, value, parameters) {
      return value instanceof File;
    }
    checkInteger(attribute, value, parameters = []) {
      if (!parameters.includes('strict') && typeof value === 'string') {
        value = Number(value);
      }
      return Number.isInteger(value);
    }
    checkNumeric(attribute, value, parameters = []) {
      if (parameters.includes('strict')) {
        return typeof value === 'number';
      }
      return isNumeric(value);
    }
    checkString(attribute, value, parameters) {
      return typeof value === 'string';
    }
    // Numeric
    checkDecimal(attribute, value, parameters = []) {
      if (!this.checkNumeric(attribute, value)) {
        return false;
      }
      const decimals = (String(value).split('.')[1] ?? '').length;
      if (parameters.length === 1) {
        return decimals == parameters[0];
      }
      return decimals >= parameters[0] && decimals <= parameters[1];
    }
    checkMultipleOf(attribute, value, parameters) {
      if (!isNumeric(value) || !isNumeric(parameters[0])) {
        return false;
      }
      if (!isExponentWithinRange(value) || !isExponentWithinRange(parameters[0])) {
        return false;
      }
      // Exact decimal arithmetic, same as Laravel's BigDecimal
      const numerator = toBigDecimal(value);
      const denominator = toBigDecimal(parameters[0]);
      if (numerator === null || denominator === null) {
        return false;
      } else if (numerator.unscaled === 0n && denominator.unscaled === 0n) {
        return false;
      } else if (numerator.unscaled === 0n) {
        return true;
      } else if (denominator.unscaled === 0n) {
        return false;
      }
      const scale = Math.max(numerator.scale, denominator.scale);
      return (numerator.unscaled * 10n ** BigInt(scale - numerator.scale)) % (denominator.unscaled * 10n ** BigInt(scale - denominator.scale)) === 0n;
    }
    // Agreement
    checkAccepted(attribute, value, parameters) {
      return ['yes', 'on', '1', 1, true, 'true'].includes(value);
    }
    checkAcceptedIf(attribute, value, parameters) {
      if (this.isDependent(parameters)) {
        return this.checkAccepted(attribute, value, parameters);
      }
      return true;
    }
    checkDeclined(attribute, value, parameters) {
      return ['no', 'off', '0', 0, false, 'false'].includes(value);
    }
    checkDeclinedIf(attribute, value, parameters) {
      if (this.isDependent(parameters)) {
        return this.checkDeclined(attribute, value, parameters);
      }
      return true;
    }
    // Existence
    checkRequired(attribute, value, parameters) {
      if (isEmpty(value)) {
        return false;
      } else if (Array.isArray(value)) {
        return value.length > 0;
      } else if (value instanceof File) {
        return value.size > 0;
      }
      value = String(value).replace(/\s/g, '');
      return value.length > 0;
    }
    checkRequiredArrayKeys(attribute, value, parameters = []) {
      if (!this.checkArray(attribute, value)) {
        return false;
      }
      const keys = Object.keys(value);
      for (const parameter of parameters) {
        if (!keys.includes(parameter)) {
          return false;
        }
      }
      return true;
    }
    checkRequiredIf(attribute, value, parameters) {
      if (this.isDependent(parameters)) {
        return this.checkRequired(attribute, value);
      }
      return true;
    }
    checkRequiredIfAccepted(attribute, value, parameters) {
      if (this.checkAccepted(parameters[0], this.validator.getValue(parameters[0]))) {
        return this.checkRequired(attribute, value);
      }
      return true;
    }
    checkRequiredIfDeclined(attribute, value, parameters) {
      if (this.checkDeclined(parameters[0], this.validator.getValue(parameters[0]))) {
        return this.checkRequired(attribute, value);
      }
      return true;
    }
    checkRequiredUnless(attribute, value, parameters) {
      if (!this.isDependent(parameters)) {
        return this.checkRequired(attribute, value);
      }
      return true;
    }
    checkRequiredWith(attribute, value, parameters) {
      return this.collectRequiredsThenTest(attribute, value, parameters, (result) => result.includes(true));
    }
    checkRequiredWithAll(attribute, value, parameters) {
      return this.collectRequiredsThenTest(attribute, value, parameters, (result) => !result.includes(false));
    }
    checkRequiredWithout(attribute, value, parameters) {
      return this.collectRequiredsThenTest(attribute, value, parameters, (result) => result.includes(false));
    }
    checkRequiredWithoutAll(attribute, value, parameters) {
      return this.collectRequiredsThenTest(attribute, value, parameters, (result) => !result.includes(true));
    }
    checkFilled(attribute, value, parameters) {
      if (typeof value !== 'undefined') {
        return this.checkRequired(attribute, value);
      }
      return true;
    }
    checkPresent(attribute, value, parameters) {
      return typeof value !== 'undefined';
    }
    checkPresentIf(attribute, value, parameters) {
      if (this.isDependent(parameters)) {
        return this.checkPresent(attribute, value);
      }
      return true;
    }
    checkPresentUnless(attribute, value, parameters) {
      if (!this.isDependent(parameters)) {
        return this.checkPresent(attribute, value);
      }
      return true;
    }
    checkPresentWith(attribute, value, parameters) {
      return this.collectPresentsThenTest(attribute, value, parameters, (result) => result.includes(true));
    }
    checkPresentWithAll(attribute, value, parameters) {
      return this.collectPresentsThenTest(attribute, value, parameters, (result) => !result.includes(false));
    }
    // Missing
    checkMissing(attribute, value, parameters) {
      return typeof value === 'undefined';
    }
    checkMissingIf(attribute, value, parameters) {
      if (this.isDependent(parameters)) {
        return this.checkMissing(attribute, value);
      }
      return true;
    }
    checkMissingUnless(attribute, value, parameters) {
      if (!this.isDependent(parameters)) {
        return this.checkMissing(attribute, value);
      }
      return true;
    }
    checkMissingWith(attribute, value, parameters) {
      return this.collectMissingsThenTest(attribute, value, parameters, (result) => result.includes(false));
    }
    checkMissingWithAll(attribute, value, parameters) {
      return this.collectMissingsThenTest(attribute, value, parameters, (result) => !result.includes(true));
    }
    // Prohibition
    checkProhibited(attribute, value, parameters) {
      return !this.checkRequired(attribute, value);
    }
    checkProhibitedIf(attribute, value, parameters) {
      if (this.isDependent(parameters)) {
        return !this.checkRequired(attribute, value);
      }
      return true;
    }
    checkProhibitedUnless(attribute, value, parameters) {
      if (!this.isDependent(parameters)) {
        return !this.checkRequired(attribute, value);
      }
      return true;
    }
    checkProhibits(attribute, value, parameters = []) {
      if (this.checkRequired(attribute, value)) {
        for (const parameter of parameters) {
          if (this.checkRequired(parameter, this.validator.getValue(parameter))) {
            return false;
          }
        }
      }
      return true;
    }
    // Size
    checkSize(attribute, value, parameters) {
      return this.validator.getSize(attribute, value) === parseFloat(parameters[0]);
    }
    checkMin(attribute, value, parameters) {
      return this.validator.getSize(attribute, value) >= parseFloat(parameters[0]);
    }
    checkMax(attribute, value, parameters) {
      return this.validator.getSize(attribute, value) <= parseFloat(parameters[0]);
    }
    checkBetween(attribute, value, parameters) {
      return this.checkMin(attribute, value, [parameters[0]]) && this.checkMax(attribute, value, [parameters[1]]);
    }
    // Digits
    checkDigits(attribute, value, parameters, callback = (length, value) => length === value) {
      value = String(value ?? '');
      if (!isDigits(value)) {
        return false;
      }
      return callback(value.length, parseInt(parameters[0], 10), parseInt(parameters[1] ?? 0, 10));
    }
    checkMinDigits(attribute, value, parameters) {
      return this.checkDigits(attribute, value, parameters, (length, value) => length >= value);
    }
    checkMaxDigits(attribute, value, parameters) {
      return this.checkDigits(attribute, value, parameters, (length, value) => length <= value);
    }
    checkDigitsBetween(attribute, value, parameters) {
      return this.checkDigits(attribute, value, parameters, (length, value1, value2) => length >= value1 && length <= value2);
    }
    // String
    checkAlpha(attribute, value, parameters) {
      return this.testStringUsingRegex(attribute, value, /^[a-z]+$/i, /^[\p{L}\p{M}]+$/u, parameters.includes('ascii'));
    }
    checkAlphaDash(attribute, value, parameters) {
      return this.testStringUsingRegex(attribute, value, /^[a-z0-9_-]+$/i, /^[\p{L}\p{M}\p{N}_-]+$/u, parameters.includes('ascii'));
    }
    checkAlphaNum(attribute, value, parameters) {
      return this.testStringUsingRegex(attribute, value, /^[a-z0-9]+$/i, /^[\p{L}\p{M}\p{N}]+$/u, parameters.includes('ascii'));
    }
    checkAscii(attribute, value, parameters) {
      return !/[^\x09\x10\x13\x0A\x0D\x20-\x7E]/.test(value);
    }
    checkBase64(attribute, value, parameters) {
      if (typeof value !== 'string' || value === '') {
        return false;
      }
      // Whitespace characters are ignored, just like how PHP does it in strict mode
      const stripped = value.replace(/[ \t\n\r\f\v]/g, '');
      return /^(?:[a-z0-9+/]{4})*(?:[a-z0-9+/]{2,3}|[a-z0-9+/]{2}==|[a-z0-9+/]{3}=)?$/i.test(stripped);
    }
    checkRegex(attribute, value, parameters, invert = false) {
      if (!(typeof value === 'string' || isNumeric(value))) {
        return false;
      }
      const expression = parameters.join(',');
      let [whole, pattern, flags] = expression.match(/^\/(.*)\/([gimu]*)$/) ?? [];
      if (isEmpty(whole)) {
        throw new Error(`Invalid regular expression pattern: ${expression}`);
      }
      if (flags.includes('u')) {
        pattern = pattern
          .replace(/\\A/g, '^')
          .replace(/\\z/gi, '$')
          .replace(/\\([pP])([CLMNPSZ])/g, '\\$1{$2}')
          .replace(/\\\x\{([0-9a-f]+)\}/g, '\\u{$1}');
      }
      const result = new RegExp(pattern, flags).test(value);
      return invert ? !result : result;
    }
    checkNotRegex(attribute, value, parameters) {
      return this.checkRegex(attribute, value, parameters, true);
    }
    checkLowercase(attribute, value, parameters) {
      return value === String(value).toLocaleLowerCase();
    }
    checkUppercase(attribute, value, parameters) {
      return value === String(value).toLocaleUpperCase();
    }
    checkStartsWith(attribute, value, parameters = []) {
      value = String(value);
      for (const parameter of parameters) {
        if (value.startsWith(parameter)) {
          return true;
        }
      }
      return false;
    }
    checkDoesntStartWith(attribute, value, parameters) {
      return !this.checkStartsWith(attribute, value, parameters);
    }
    checkEndsWith(attribute, value, parameters = []) {
      value = String(value);
      for (const parameter of parameters) {
        if (value.endsWith(parameter)) {
          return true;
        }
      }
      return false;
    }
    checkDoesntEndWith(attribute, value, parameters) {
      return !this.checkEndsWith(attribute, value, parameters);
    }
    // Compare values
    checkSame(attribute, value, parameters) {
      const other = this.validator.getValue(parameters[0]);
      return value === other;
    }
    checkDifferent(attribute, value, parameters = []) {
      for (const parameter of parameters) {
        const other = this.validator.getValue(parameter);
        if (typeof other !== 'undefined' && value === other) {
          return false;
        }
      }
      return true;
    }
    checkConfirmed(attribute, value, parameters) {
      return this.checkSame(attribute, value, [parameters[0] ?? attribute + '_confirmation']);
    }
    checkGt(attribute, value, parameters) {
      return this.compareValues(attribute, value, parameters, (val1, val2) => val1 > val2);
    }
    checkGte(attribute, value, parameters) {
      return this.compareValues(attribute, value, parameters, (val1, val2) => val1 >= val2);
    }
    checkLt(attribute, value, parameters) {
      return this.compareValues(attribute, value, parameters, (val1, val2) => val1 < val2);
    }
    checkLte(attribute, value, parameters) {
      return this.compareValues(attribute, value, parameters, (val1, val2) => val1 <= val2);
    }
    // Dates
    checkAfter(attribute, value, parameters) {
      return this.compareDates(attribute, value, parameters, (val1, val2) => val1 > val2);
    }
    checkAfterOrEqual(attribute, value, parameters) {
      return this.compareDates(attribute, value, parameters, (val1, val2) => val1 >= val2);
    }
    checkBefore(attribute, value, parameters) {
      return this.compareDates(attribute, value, parameters, (val1, val2) => val1 < val2);
    }
    checkBeforeOrEqual(attribute, value, parameters) {
      return this.compareDates(attribute, value, parameters, (val1, val2) => val1 <= val2);
    }
    checkDateEquals(attribute, value, parameters) {
      return this.compareDates(attribute, value, parameters, (val1, val2) => val1 === val2);
    }
    checkDateFormat(attribute, value, parameters) {
      const format = parameters[0].split('');
      let pattern = '^';
      for (const char of format) {
        if (Object.hasOwn(DATE_FORMAT_PATTERNS, char)) {
          pattern += DATE_FORMAT_PATTERNS[char];
        } else {
          pattern += '\\' + char;
        }
      }
      pattern += '$';
      return new RegExp(pattern).test(value);
    }
    // Array / Object
    checkContains(attribute, value, parameters = []) {
      if (!this.checkArray(attribute, value)) {
        return false;
      }
      const values = Array.isArray(value) ? value : Object.values(value);
      for (const parameter of parameters) {
        if (!values.some((item) => item == parameter)) {
          return false;
        }
      }
      return true;
    }
    checkDoesntContain(attribute, value, parameters = []) {
      if (!this.checkArray(attribute, value)) {
        return false;
      }
      const values = Array.isArray(value) ? value : Object.values(value);
      for (const parameter of parameters) {
        if (values.some((item) => item == parameter)) {
          return false;
        }
      }
      return true;
    }
    checkDistinct(attribute, value, parameters) {
      const unparsed = this.validator.getPrimaryAttribute(attribute);
      if (!unparsed.includes('*')) {
        return true;
      }
      const index = unparsed.indexOf('*');
      const parentPath = unparsed.substring(0, index - 1);
      let stringified;
      if (Object.hasOwn(this.#distinctCache, parentPath)) {
        stringified = this.#distinctCache[parentPath];
      } else {
        stringified = JSON.stringify(flattenObject(this.validator.getValue(parentPath) ?? {}));
        this.#distinctCache[parentPath] = stringified;
      }
      const ignoreCase = parameters.includes('ignore_case');
      const isStrict = !ignoreCase && parameters.includes('strict');
      // Match the value as it appears inside the JSON string, with quotes and backslashes escaped
      const escapedValue = escapeRegExp(JSON.stringify(String(value)).slice(1, -1));
      let pattern = `"${escapeRegExp(unparsed.substring(index)).replaceAll('\\*', '[^."]+')}":`;
      let counter = 0;
      if (isStrict) {
        if (typeof value === 'string') {
          pattern += `"${escapedValue}"`;
        } else {
          pattern += `${escapedValue}`;
        }
      } else {
        pattern += `(${escapedValue}|"${escapedValue}")`;
      }
      pattern += '[,}]+';
      counter += stringified.match(new RegExp(pattern, 'g' + (ignoreCase ? 'i' : '')))?.length ?? 0;
      return counter === 1;
    }
    checkInArray(attribute, value, parameters) {
      const unparsed = this.validator.getPrimaryAttribute(parameters[0]);
      if (!unparsed.includes('*')) {
        return false;
      }
      const data = this.validator.getValue(unparsed.split('.*')[0]) ?? {};
      return Object.values(flattenObject(data)).some((item) => item == value);
    }
    checkIn(attribute, value, parameters) {
      if (!(this.checkArray(attribute, value) && this.validator.hasRule(attribute, 'array'))) {
        return parameters.includes(this.castToString(value));
      }
      for (const item of Object.values(value)) {
        if (Array.isArray(item) || isPlainObject(item)) {
          return false;
        }
        if (!parameters.includes(this.castToString(item))) {
          return false;
        }
      }
      return true;
    }
    checkNotIn(attribute, value, parameters) {
      const items = Array.isArray(value) || isPlainObject(value) ? Object.values(value) : [value];
      return !items.some((item) => this.matchesAnyParameter(item, parameters));
    }
    matchesAnyParameter(value, parameters) {
      if (Array.isArray(value) || isPlainObject(value)) {
        return false;
      }
      value = this.castToString(value);
      return parameters.some((parameter) => {
        parameter = String(parameter);
        return value === parameter || (isNumeric(value) && isNumeric(parameter) && isNumericallyEqual(value, parameter));
      });
    }
    // File
    checkMimetypes(attribute, value, parameters) {
      if (this.checkFile(attribute, value)) {
        return parameters.includes(value.type);
      }
      return false;
    }
    checkMimes(attribute, value, parameters = []) {
      if (!this.checkFile(attribute, value)) {
        return false;
      }
      if (parameters.includes('jpg') && !parameters.includes('jpeg')) {
        parameters.push('jpeg');
      }
      if (parameters.includes('jpeg') && !parameters.includes('jpg')) {
        parameters.push('jpg');
      }
      return parameters.includes(value.name.split('.').pop().toLowerCase());
    }
    checkExtensions(attribute, value, parameters) {
      return this.checkMimes(attribute, value, parameters);
    }
    async checkImage(attribute, value, parameters = []) {
      const mimes = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'avif', 'heic', 'heif'];
      if (parameters.includes('allow_svg')) {
        mimes.push('svg');
      }
      let result = this.checkMimes(attribute, value, mimes);
      if (!result || typeof FileReader === 'undefined') {
        return result;
      }
      await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => resolve(event.target.result);
        reader.onerror = reject;
        reader.readAsDataURL(value);
      })
        .then(async (data) => {
          const image = new Image();
          image.src = data;
          await image.decode();
          this.#imageCache[attribute] = image;
        })
        .catch(() => {
          result = false;
        });
      return result;
    }
    async checkDimensions(attribute, value, parameters = []) {
      if (!(await this.checkImage(attribute, value)) || !Object.hasOwn(this.#imageCache, attribute)) {
        return false;
      }
      const constraints = {};
      for (const parameter of parameters) {
        const [key, value] = parameter.split('=', 2);
        if (key === 'ratio' && value.includes('/')) {
          const [numerator, denominator] = value.split('/', 2).map((part) => parseFloat(part));
          constraints[key] = numerator / denominator;
        } else {
          constraints[key] = parseFloat(value);
        }
      }
      const image = this.#imageCache[attribute];
      const width = image.naturalWidth;
      const height = image.naturalHeight;
      if (
        (Object.hasOwn(constraints, 'width') && constraints.width !== width) ||
        (Object.hasOwn(constraints, 'height') && constraints.height !== height) ||
        (Object.hasOwn(constraints, 'min_width') && constraints.min_width > width) ||
        (Object.hasOwn(constraints, 'min_height') && constraints.min_height > height) ||
        (Object.hasOwn(constraints, 'max_width') && constraints.max_width < width) ||
        (Object.hasOwn(constraints, 'max_height') && constraints.max_height < height)
      ) {
        return false;
      }
      if (Object.hasOwn(constraints, 'ratio')) {
        return Math.abs(constraints.ratio - width / height) <= 1 / (Math.max(width, height) + 1);
      }
      return true;
    }
    // Miscellaneous
    checkEmail(attribute, value, parameters) {
      // RFC 5321 limits the address to 254 bytes, same as Laravel's strlen() check
      if (new TextEncoder().encode(String(value)).length > 254) {
        return false;
      }
      const firstRegex =
        /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
      if (!firstRegex.test(value)) {
        const secondRegex =
          /^((?:[a-zA-Z0-9.!#$%&'*+\/=?^_`{|}~-]|[^\u0000-\u007F])+@(?:[a-zA-Z0-9]|[^\u0000-\u007F])(?:(?:[a-zA-Z0-9-]|[^\u0000-\u007F]){0,61}(?:[a-zA-Z0-9]|[^\u0000-\u007F]))?(?:\.(?:[a-zA-Z0-9]|[^\u0000-\u007F])(?:(?:[a-zA-Z0-9-]|[^\u0000-\u007F]){0,61}(?:[a-zA-Z0-9]|[^\u0000-\u007F]))?)+)*$/;
        return secondRegex.test(value);
      }
      return true;
    }
    checkJson(attribute, value, parameters) {
      try {
        JSON.parse(value);
      } catch (error) {
        return false;
      }
      return true;
    }
    checkHexColor(attribute, value, parameters) {
      return /^#(?:(?:[0-9a-f]{3}){1,2}|(?:[0-9a-f]{4}){1,2})$/i.test(value);
    }
    checkMacAddress(attribute, value, parameters) {
      value = String(value);
      const separators = {
        '-': 2,
        ':': 2,
        '.': 4,
      };
      let separator, digits;
      for ([separator, digits] of Object.entries(separators)) {
        if (value.includes(separator)) {
          break;
        }
      }
      const blocks = value.split(separator);
      if (blocks.length !== 12 / digits) {
        return false;
      }
      for (const block of blocks) {
        if (!new RegExp('^[0-9a-f]{' + digits + '}$', 'i').test(block)) {
          return false;
        }
      }
      return true;
    }
    checkIpv4(attribute, value, parameters) {
      if (/[^\d.]/.test(value)) {
        return false;
      }
      const blocks = String(value)
        .split('.')
        .map((block) => parseInt(block, 10));
      if (blocks.length !== 4) {
        return false;
      }
      for (const block of blocks) {
        if (isNaN(block) || block < 0 || block > 255) {
          return false;
        }
      }
      return true;
    }
    checkIpv6(attribute, value, parameters) {
      value = String(value);
      if (value.includes(':::') || value.split('::').length > 2) {
        return false;
      }
      const blocks = value.split(':');
      if (blocks.length < 3 || blocks.length > 8) {
        return false;
      }
      for (const block of blocks) {
        if (block !== '' && !/^[0-9a-f]{1,4}$/i.test(block)) {
          return false;
        }
      }
      return true;
    }
    checkIp(attribute, value, parameters) {
      return this.checkIpv4(attribute, value, parameters) || this.checkIpv6(attribute, value, parameters);
    }
    checkTimezone(attribute, value, parameters) {
      try {
        Intl.DateTimeFormat(undefined, {
          timeZone: value,
        });
      } catch (error) {
        if (error instanceof RangeError) {
          return false;
        }
      }
      return true;
    }
    checkUrl(attribute, value, parameters) {
      try {
        new URL(value);
      } catch (error) {
        return false;
      }
      return true;
    }
    checkUlid(attribute, value, parameters) {
      return /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i.test(value);
    }
    checkUuid(attribute, value, parameters) {
      return /^[0-9a-fA-F]{8}\-[0-9a-fA-F]{4}\-[0-9a-fA-F]{4}\-[0-9a-fA-F]{4}\-[0-9a-fA-F]{12}$/.test(value);
    }
  }

  class ErrorBag {
    #data;
    keys() {
      return Object.keys(this.#data);
    }
    values() {
      return Object.values(this.#data);
    }
    entries() {
      return Object.entries(this.#data);
    }
    add(key, message) {
      if (Object.hasOwn(this.#data, key)) {
        this.#data[key].push(message);
      } else {
        this.#data[key] = [message];
      }
    }
    get(key) {
      if (!key.includes('*')) {
        return Object.hasOwn(this.#data, key) ? this.#data[key] : {};
      }
      const pattern = new RegExp('^' + key.replaceAll('*', '.*?') + '$');
      const result = {};
      for (const [key, value] of this.entries()) {
        if (pattern.test(key)) {
          result[key] = value;
        }
      }
      return result;
    }
    first(key) {
      for (const message of Object.values(this.get(key))) {
        return Array.isArray(message) ? message[0] : message;
      }
      return '';
    }
    has(key) {
      return this.first(key) !== '';
    }
    remove(key) {
      delete this.#data[key];
    }
    messages() {
      return this.#data;
    }
    all() {
      const result = [];
      this.values().forEach((messages) => result.push(...messages));
      return result;
    }
    count() {
      let count = 0;
      this.values().forEach((messages) => (count += messages.length));
      return count;
    }
    isEmpty() {
      return this.keys().length === 0;
    }
    isNotEmpty() {
      return !this.isEmpty();
    }
    sortByKeys(keys) {
      const data = {};
      for (const key of keys) {
        if (Object.hasOwn(this.#data, key)) {
          data[key] = this.#data[key];
        }
      }
      this.#data = data;
    }
    constructor() {
      this.#data = {};
    }
  }

  class Lang {
    static #locale;
    static #messages = {};
    static locale(locale) {
      this.#locale = locale;
    }
    static setMessages(locale, messages) {
      this.#messages[locale] = flattenObject(messages);
    }
    static get(path) {
      if (this.#messages[this.#locale] && this.#messages[this.#locale][path]) {
        return this.#messages[this.#locale][path];
      }
      return;
    }
    static all() {
      return this.#messages[this.#locale] ?? {};
    }
    static has(path) {
      return typeof this.get(path) === 'undefined' ? false : true;
    }
    static set(path, value) {
      if (isPlainObject(value)) {
        Object.assign(this.#messages[this.#locale], flattenObject(value, path));
      } else if (typeof value === 'string') {
        this.#messages[this.#locale][path] = value;
      }
    }
  }

  class Replacers {
    constructor(validator) {
      this.validator = validator;
    }
    replace(message, data) {
      Object.entries(data).forEach(([key, value]) => (message = message.replaceAll(':' + key, value)));
      return message;
    }
    replaceCaseVariants(message, data) {
      Object.entries(data)
        .flatMap(([key, value]) => {
          value = String(value);
          return [
            [key, value],
            [key.toLocaleUpperCase(), value.toLocaleUpperCase()],
            [key.charAt(0).toLocaleUpperCase() + key.substring(1), value.charAt(0).toLocaleUpperCase() + value.substring(1)],
          ];
        })
        .forEach(([key, value]) => (message = message.replaceAll(':' + key, value)));
      return message;
    }
    // Numeric
    replaceDecimal(message, attribute, rule, parameters) {
      return this.replace(message, {
        decimal: parameters.join('-'),
      });
    }
    replaceMultipleOf(message, attribute, rule, parameters) {
      return this.replace(message, {
        value: parameters[0],
      });
    }
    // Agreement
    replaceAcceptedIf(message, attribute, rule, parameters) {
      return this.replaceCaseVariants(message, {
        other: this.validator.getDisplayableAttribute(parameters[0]),
        value: this.validator.getDisplayableValue(parameters[0], this.validator.getValue(parameters[0])),
      });
    }
    replaceDeclinedIf(message, attribute, rule, parameters) {
      return this.replaceAcceptedIf(message, attribute, rule, parameters);
    }
    // Existence
    replaceRequiredArrayKeys(message, attribute, rule, parameters) {
      return this.replace(message, {
        values: parameters.map((value) => this.validator.getDisplayableValue(attribute, value)).join(', '),
      });
    }
    replaceRequiredIf(message, attribute, rule, parameters) {
      return this.replaceAcceptedIf(message, attribute, rule, parameters);
    }
    replaceRequiredIfAccepted(message, attribute, rule, parameters) {
      return this.replaceAcceptedIf(message, attribute, rule, parameters);
    }
    replaceRequiredIfDeclined(message, attribute, rule, parameters) {
      return this.replaceAcceptedIf(message, attribute, rule, parameters);
    }
    replaceRequiredUnless(message, attribute, rule, parameters) {
      return this.replaceCaseVariants(message, {
        other: this.validator.getDisplayableAttribute(parameters[0]),
        values: parameters
          .slice(1)
          .map((value) => this.validator.getDisplayableValue(parameters[0], value))
          .join(', '),
      });
    }
    replaceRequiredWith(message, attribute, rule, parameters) {
      return this.replaceCaseVariants(message, {
        values: parameters.map((value) => this.validator.getDisplayableAttribute(value)).join(' / '),
      });
    }
    replaceRequiredWithAll(message, attribute, rule, parameters) {
      return this.replaceRequiredWith(message, attribute, rule, parameters);
    }
    replaceRequiredWithout(message, attribute, rule, parameters) {
      return this.replaceRequiredWith(message, attribute, rule, parameters);
    }
    replaceRequiredWithoutAll(message, attribute, rule, parameters) {
      return this.replaceRequiredWith(message, attribute, rule, parameters);
    }
    // Present
    replacePresentIf(message, attribute, rule, parameters) {
      return this.replaceAcceptedIf(message, attribute, rule, parameters);
    }
    replacePresentUnless(message, attribute, rule, parameters) {
      return this.replaceCaseVariants(this.replaceRequiredUnless(message, attribute, rule, parameters), {
        value: this.validator.getDisplayableValue(parameters[0], parameters[1]),
      });
    }
    replacePresentWith(message, attribute, rule, parameters) {
      return this.replaceRequiredWith(message, attribute, rule, parameters);
    }
    replacePresentWithAll(message, attribute, rule, parameters) {
      return this.replaceRequiredWith(message, attribute, rule, parameters);
    }
    // Missing
    replaceMissingIf(message, attribute, rule, parameters) {
      return this.replaceAcceptedIf(message, attribute, rule, parameters);
    }
    replaceMissingUnless(message, attribute, rule, parameters) {
      return this.replacePresentUnless(message, attribute, rule, parameters);
    }
    replaceMissingWith(message, attribute, rule, parameters) {
      return this.replaceRequiredWith(message, attribute, rule, parameters);
    }
    replaceMissingWithAll(message, attribute, rule, parameters) {
      return this.replaceRequiredWith(message, attribute, rule, parameters);
    }
    // Prohibition
    replaceProhibitedIf(message, attribute, rule, parameters) {
      return this.replaceAcceptedIf(message, attribute, rule, parameters);
    }
    replaceProhibitedUnless(message, attribute, rule, parameters) {
      return this.replaceRequiredUnless(message, attribute, rule, parameters);
    }
    replaceProhibits(message, attribute, rule, parameters) {
      return this.replaceCaseVariants(message, {
        other: parameters.map((value) => this.validator.getDisplayableAttribute(value)).join(' / '),
      });
    }
    // Size
    replaceSize(message, attribute, rule, parameters) {
      return this.replace(message, {
        size: parameters[0],
      });
    }
    replaceMin(message, attribute, rule, parameters) {
      return this.replace(message, {
        min: parameters[0],
      });
    }
    replaceMax(message, attribute, rule, parameters) {
      return this.replace(message, {
        max: parameters[0],
      });
    }
    replaceBetween(message, attribute, rule, parameters) {
      return this.replace(message, {
        min: parameters[0],
        max: parameters[1],
      });
    }
    // Digits
    replaceDigits(message, attribute, rule, parameters) {
      return this.replace(message, {
        digits: parameters[0],
      });
    }
    replaceMinDigits(message, attribute, rule, parameters) {
      return this.replaceMin(message, attribute, rule, parameters);
    }
    replaceMaxDigits(message, attribute, rule, parameters) {
      return this.replaceMax(message, attribute, rule, parameters);
    }
    replaceDigitsBetween(message, attribute, rule, parameters) {
      return this.replaceBetween(message, attribute, rule, parameters);
    }
    // String
    replaceStartsWith(message, attribute, rule, parameters) {
      return this.replaceRequiredArrayKeys(message, attribute, rule, parameters);
    }
    replaceDoesntStartWith(message, attribute, rule, parameters) {
      return this.replaceRequiredArrayKeys(message, attribute, rule, parameters);
    }
    replaceEndsWith(message, attribute, rule, parameters) {
      return this.replaceRequiredArrayKeys(message, attribute, rule, parameters);
    }
    replaceDoesntEndWith(message, attribute, rule, parameters) {
      return this.replaceRequiredArrayKeys(message, attribute, rule, parameters);
    }
    // Compare values
    replaceSame(message, attribute, rule, parameters) {
      return this.replaceAcceptedIf(message, attribute, rule, parameters);
    }
    replaceDifferent(message, attribute, rule, parameters) {
      return this.replaceAcceptedIf(message, attribute, rule, parameters);
    }
    replaceGt(message, attribute, rule, parameters) {
      const value = this.validator.getValue(parameters[0]);
      return this.replace(message, {
        value: typeof value === 'undefined' ? this.validator.getDisplayableAttribute(parameters[0]) : this.validator.getSize(parameters[0], value),
      });
    }
    replaceGte(message, attribute, rule, parameters) {
      return this.replaceGt(message, attribute, rule, parameters);
    }
    replaceLt(message, attribute, rule, parameters) {
      return this.replaceGt(message, attribute, rule, parameters);
    }
    replaceLte(message, attribute, rule, parameters) {
      return this.replaceGt(message, attribute, rule, parameters);
    }
    // Dates
    replaceAfter(message, attribute, rule, parameters) {
      const other = parameters[0];
      return this.replace(message, {
        date: this.validator.hasAttribute(other) ? this.validator.getDisplayableAttribute(other) : other,
      });
    }
    replaceAfterOrEqual(message, attribute, rule, parameters) {
      return this.replaceAfter(message, attribute, rule, parameters);
    }
    replaceBefore(message, attribute, rule, parameters) {
      return this.replaceAfter(message, attribute, rule, parameters);
    }
    replaceBeforeOrEqual(message, attribute, rule, parameters) {
      return this.replaceAfter(message, attribute, rule, parameters);
    }
    replaceDateEquals(message, attribute, rule, parameters) {
      return this.replaceAfter(message, attribute, rule, parameters);
    }
    replaceDateFormat(message, attribute, rule, parameters) {
      return this.replace(message, {
        format: parameters[0],
      });
    }
    // Array
    replaceArrayKeys(message, attribute, rule, parameters) {
      const value = this.validator.getValue(attribute);
      const keys = Array.isArray(value) || isPlainObject(value) ? Object.keys(value) : [];
      return this.replaceCaseVariants(this.replaceRequiredArrayKeys(message, attribute, rule, parameters), {
        unexpected: keys
          .filter((key) => !parameters.includes(key))
          .map((key) => this.validator.getDisplayableValue(attribute, key))
          .join(', '),
      });
    }
    replaceInArray(message, attribute, rule, parameters) {
      return this.replaceAcceptedIf(message, attribute, rule, parameters);
    }
    replaceIn(message, attribute, rule, parameters) {
      return this.replaceRequiredArrayKeys(message, attribute, rule, parameters);
    }
    replaceNotIn(message, attribute, rule, parameters) {
      return this.replaceRequiredArrayKeys(message, attribute, rule, parameters);
    }
    replaceDoesntContain(message, attribute, rule, parameters) {
      return this.replaceRequiredArrayKeys(message, attribute, rule, parameters);
    }
    // File
    replaceMimetypes(message, attribute, rule, parameters) {
      return this.replace(message, {
        values: parameters.join(', '),
      });
    }
    replaceMimes(message, attribute, rule, parameters) {
      return this.replaceMimetypes(message, attribute, rule, parameters);
    }
    replaceExtensions(message, attribute, rule, parameters) {
      return this.replaceMimetypes(message, attribute, rule, parameters);
    }
  }

  class Validator {
    static #customCheckers = {};
    static #customReplacers = {};
    static #dummyRules = ['active_url', 'bail', 'can', 'current_password', 'encoding', 'enum', 'exists', 'nullable', 'sometimes', 'unique'];
    static #implicitRules = [
      'accepted',
      'accepted_if',
      'declined',
      'declined_if',
      'filled',
      'missing',
      'missing_if',
      'missing_unless',
      'missing_with',
      'missing_with_all',
      'present',
      'present_if',
      'present_unless',
      'present_with',
      'present_with_all',
      'required',
      'required_if',
      'required_if_accepted',
      'required_if_declined',
      'required_unless',
      'required_with',
      'required_with_all',
      'required_without',
      'required_without_all',
    ];
    static #excludeRules = ['exclude', 'exclude_if', 'exclude_unless', 'exclude_with', 'exclude_without'];
    static #dependentRules = [
      'accepted_if',
      'after',
      'after_or_equal',
      'before',
      'before_or_equal',
      'confirmed',
      'declined_if',
      'different',
      'exclude_if',
      'exclude_unless',
      'exclude_with',
      'exclude_without',
      'gt',
      'gte',
      'lt',
      'lte',
      'missing_if',
      'missing_unless',
      'missing_with',
      'missing_with_all',
      'present_if',
      'present_unless',
      'present_with',
      'present_with_all',
      'prohibited',
      'prohibited_if',
      'prohibited_if_accepted',
      'prohibited_if_declined',
      'prohibited_unless',
      'prohibits',
      'required_if',
      'required_if_accepted',
      'required_if_declined',
      'required_unless',
      'required_with',
      'required_with_all',
      'required_without',
      'required_without_all',
      'same',
      'unique',
    ];
    #data;
    #initialRules;
    #rules;
    #customMessages;
    #customAttributes;
    #customValues;
    #checkers;
    #replacers;
    #errors;
    #skippedAttributes;
    #implicitAttributes;
    #explicitImplicitAttributes;
    #primaryAttributes;
    #stopOnFirstFailure;
    #alwaysBail;
    static setLocale(locale) {
      Lang.locale(locale);
    }
    static setMessages(locale, messages) {
      Lang.setMessages(locale, messages);
    }
    static addChecker(rule, method, message) {
      Validator.#customCheckers[rule] = method;
      if (message) {
        Lang.set(rule, message);
      }
    }
    static addImplicitChecker(rule, method, message) {
      Validator.addChecker(rule, method, message);
      Validator.#implicitRules.push(rule);
    }
    static addReplacer(rule, method) {
      Validator.#customReplacers[rule] = method;
    }
    static addDummyRule(rule) {
      Validator.#dummyRules.push(rule);
    }
    constructor(data = {}, rules = {}, messages = {}, attributes = {}, values = {}) {
      this.#skippedAttributes = [];
      this.#implicitAttributes = new Map();
      this.#explicitImplicitAttributes = {};
      this.#primaryAttributes = null;
      this.#stopOnFirstFailure = false;
      this.#alwaysBail = false;
      this.arrayRules = ['array', 'list'];
      this.fileRules = ['file', 'image', 'mimetypes', 'mimes'];
      this.stringRules = ['string', 'alpha', 'alpha_dash', 'alpha_num', 'ascii', 'email'];
      this.numericRules = ['decimal', 'numeric', 'integer'];
      this.sizeRules = ['size', 'between', 'min', 'max', 'gt', 'lt', 'gte', 'lte'];
      this.setProperties(data, rules, messages, attributes, values);
      this.#checkers = new Checkers(this);
      this.#replacers = new Replacers(this);
      for (const [rule, checker] of Object.entries(Validator.#customCheckers)) {
        this.#checkers[toCamelCase('check_' + rule)] = checker;
      }
      for (const [rule, replacer] of Object.entries(Validator.#customReplacers)) {
        this.#replacers[toCamelCase('replace_' + rule)] = replacer;
      }
      this.#errors = new ErrorBag();
    }
    setProperties(data = {}, rules = {}, messages = {}, attributes = {}, values = {}) {
      this.#data = data;
      this.#initialRules = rules;
      this.#rules = this.parseRules(rules);
      this.#customMessages = messages;
      this.#customAttributes = attributes;
      this.#customValues = flattenObject(values);
      return this;
    }
    setData(data) {
      this.#data = data;
      this.#rules = this.parseRules(this.#initialRules);
      return this;
    }
    setRules(rules) {
      this.#initialRules = rules;
      this.#rules = this.parseRules(rules);
      return this;
    }
    setCustomMessages(messages) {
      this.#customMessages = messages;
      return this;
    }
    setCustomAttributes(attributes) {
      this.#customAttributes = attributes;
      return this;
    }
    setCustomValues(values) {
      this.#customValues = flattenObject(values);
      return this;
    }
    addImplicitAttribute(implicitAttribute, attribute) {
      this.#explicitImplicitAttributes[implicitAttribute] = attribute;
      this.#primaryAttributes = null;
      return this;
    }
    stopOnFirstFailure(flag = true) {
      this.#stopOnFirstFailure = flag;
      return this;
    }
    alwaysBail(flag = true) {
      this.#alwaysBail = flag;
      return this;
    }
    parseRules(rules) {
      const parsedRules = {};
      for (const [primaryAttribute, attributeRules] of Object.entries(rules)) {
        let attributes = [primaryAttribute];
        if (primaryAttribute.includes('*')) {
          attributes = this.parseWildcardAttribute(primaryAttribute);
          // Re-expanding a wildcard replaces its list but keeps its original precedence
          this.#implicitAttributes.set(primaryAttribute, attributes);
          this.#primaryAttributes = null;
        }
        for (const attribute of attributes) {
          const keys = this.getExplicitKeys(primaryAttribute, attribute);
          const parsedAttributeRules = [];
          for (const attributeRule of this.parseAttributeRules(attributeRules)) {
            let [rule, parameters] = this.parseAttributeRule(attributeRule);
            if (keys.length > 0 && Validator.#dependentRules.includes(rule)) {
              parameters = this.replaceAsterisksInParameters(parameters, keys);
            }
            parsedAttributeRules.push([rule, parameters]);
          }
          parsedRules[attribute] = parsedAttributeRules;
        }
      }
      return parsedRules;
    }
    getExplicitKeys(primaryAttribute, attribute) {
      if (!primaryAttribute.includes('*')) {
        return [];
      }
      return attribute.match(wildcardToRegExp(primaryAttribute))?.slice(1) ?? [];
    }
    replaceAsterisksInParameters(parameters, keys) {
      return parameters.map((parameter) => {
        let index = 0;
        return String(parameter).replace(/\*/g, () => keys[index++] ?? '*');
      });
    }
    getExcludeIndexes() {
      const excludeIndexes = {};
      for (const [attribute, rules] of Object.entries(this.#rules)) {
        const index = rules.findIndex(([rule, parameters]) => this.shouldExclude(rule, parameters));
        if (index !== -1) {
          excludeIndexes[attribute] = index;
        }
      }
      return excludeIndexes;
    }
    shouldExclude(rule, parameters) {
      if (rule === 'exclude') {
        return true;
      } else if (rule === 'exclude_if') {
        return this.hasAttribute(parameters[0]) && this.#checkers.isDependent(parameters);
      } else if (rule === 'exclude_unless') {
        return !this.#checkers.isDependent(parameters);
      } else if (rule === 'exclude_with') {
        return this.hasAttribute(parameters[0]);
      } else if (rule === 'exclude_without') {
        return parameters.some((other) => !this.#checkers.checkRequired(other, this.getValue(other)));
      }
      return false;
    }
    parseWildcardAttribute(attribute) {
      const attributes = [];
      const index = attribute.indexOf('*');
      const parentPath = attribute.substring(0, index - 1);
      const childPath = attribute.substring(index + 2);
      const data = this.getValue(parentPath);
      if (!(Array.isArray(data) || isPlainObject(data))) {
        return [];
      }
      Object.entries(data).forEach(([key, value]) => {
        const implicitAttribute = [parentPath, key, childPath].filter((part) => part !== '').join('.');
        const implicitAttributes = implicitAttribute.includes('*') ? this.parseWildcardAttribute(implicitAttribute) : [implicitAttribute];
        attributes.push(...implicitAttributes);
      });
      return attributes;
    }
    parseAttributeRules(rules) {
      if (Array.isArray(rules)) {
        return rules;
      } else if (typeof rules === 'function') {
        return [rules];
      } else {
        return String(rules).split('|');
      }
    }
    parseAttributeRule(rule) {
      if (typeof rule === 'function') {
        return [rule, []];
      }
      let name, parameters;
      if (Array.isArray(rule)) {
        name = rule[0] ?? '';
        parameters = rule.slice(1);
      } else {
        const index = rule.indexOf(':');
        if (index === -1) {
          name = rule;
          parameters = [];
        } else {
          name = rule.substring(0, index);
          parameters = parseCsvString(rule.substring(index + 1));
        }
      }
      return [this.normalizeRuleName(name), parameters];
    }
    normalizeRuleName(name) {
      return (
        {
          int: 'integer',
          bool: 'boolean',
        }[name] ?? name
      );
    }
    async validate() {
      this.#checkers.clearCaches();
      this.#errors = new ErrorBag();
      const tasks = [];
      const skippedAttributes = new Set();
      for (const [attribute, rules] of Object.entries(this.#rules)) {
        for (const [rule] of rules) {
          if (
            rule === '' ||
            typeof rule === 'function' ||
            typeof this.#checkers[toCamelCase('check_' + rule)] === 'function' ||
            Validator.#dummyRules.includes(rule) ||
            Validator.#excludeRules.includes(rule)
          )
            continue;
          throw new Error(`Invalid validation rule: ${rule}`);
        }
      }
      const excludeIndexes = this.getExcludeIndexes();
      const excludableAttributes = [];
      const exclusions = {};
      for (const [attribute, rules] of Object.entries(this.#rules)) {
        let value = this.getValue(attribute);
        const hasRule = (ruleName) => rules.some((rule) => rule[0] === ruleName);
        const excludeIndex = excludeIndexes[attribute] ?? -1;
        // Excluded parent attributes also exclude this one
        const ancestors = excludableAttributes.filter((excludable) => attribute.startsWith(excludable + '.'));
        if (excludeIndex !== -1) {
          excludableAttributes.push(attribute);
        }
        if (hasRule('sometimes') && typeof value === 'undefined') {
          // Exclude rules still apply to a missing attribute
          exclusions[attribute] = Promise.resolve(excludeIndex !== -1);
          skippedAttributes.add(attribute);
          continue;
        }
        tasks.push(async () => {
          const ancestorExclusions = ancestors.map((ancestor) => exclusions[ancestor] ?? false);
          const validation = (async () => {
            const doBail = this.#alwaysBail || hasRule('bail');
            const isNullable = hasRule('nullable');
            let noError = true;
            if ((await Promise.all(ancestorExclusions)).some(Boolean)) {
              skippedAttributes.add(attribute);
              return [noError, true];
            }
            for (const [index, [rule, parameters]] of rules.entries()) {
              // Rules after a matching exclude rule are skipped
              if (index === excludeIndex) {
                skippedAttributes.add(attribute);
                return [noError, true];
              }
              if (Validator.#excludeRules.includes(rule)) {
                continue;
              }
              if (
                rule === '' ||
                (typeof rule !== 'function' &&
                  !Validator.#implicitRules.includes(rule) &&
                  (typeof value === 'undefined' || (typeof value === 'string' && value.trim() === '') || (isNullable && value === null)))
              ) {
                skippedAttributes.add(attribute);
                continue;
              }
              let result, success, message;
              const checker = (() => {
                if (typeof rule === 'function') {
                  return rule;
                } else {
                  const checker = this.#checkers[toCamelCase('check_' + rule)] ?? null;
                  if (checker === null && Validator.#dummyRules.includes(rule)) {
                    return () => true;
                  }
                  return checker;
                }
              })();
              if (checker === null) {
                throw new Error(`Invalid validation rule: ${rule}`);
              }
              result = await checker.call(this.#checkers, attribute, value, parameters);
              if (typeof result === 'boolean') {
                result = {
                  success: result,
                };
              }
              ({ success, message = '' } = result);
              if (!success) {
                noError = false;
                message = isEmpty(message) ? this.getMessage(attribute, rule) : message;
                message = this.makeReplacements(message, attribute, rule, parameters);
                this.#errors.add(attribute, message);
                if (doBail || Validator.#implicitRules.includes(rule)) {
                  break;
                }
              }
            }
            return [noError, false];
          })();
          exclusions[attribute] = validation.then(
            ([, isExcluded]) => isExcluded,
            () => false,
          );
          return (await validation)[0];
        });
      }
      if (this.#stopOnFirstFailure) {
        for (const task of tasks) {
          if (!(await task())) break;
        }
      } else {
        await Promise.allSettled(tasks.map((task) => task())).then((results) => {
          for (const result of results) {
            if (result.status === 'rejected') {
              throw result.reason;
            }
          }
        });
        this.#errors.sortByKeys(Object.keys(this.#rules));
      }
      this.#skippedAttributes = [...skippedAttributes];
      return this.#errors;
    }
    async passes() {
      await this.validate();
      if (this.#errors.isNotEmpty()) {
        return false;
      }
      return true;
    }
    async fails() {
      return !(await this.passes());
    }
    getMessage(attribute, rule) {
      if (typeof rule === 'function') {
        return '';
      }
      const value = this.getValue(attribute);
      attribute = this.getPrimaryAttribute(attribute);
      let message;
      for (const key of [`${attribute}.${rule}`, rule]) {
        if (Object.hasOwn(this.#customMessages, key)) {
          message = this.#customMessages[key];
          break;
        }
      }
      if (!message) {
        let key = rule;
        if (this.sizeRules.includes(key)) {
          if (Array.isArray(value) || isPlainObject(value) || this.hasRule(attribute, this.arrayRules)) {
            key += '.array';
          } else if (value instanceof File || this.hasRule(attribute, this.fileRules)) {
            key += '.file';
          } else if (this.hasRule(attribute, this.stringRules)) {
            key += '.string';
          } else if (isNumeric(value) || this.hasRule(attribute, this.numericRules)) {
            key += '.numeric';
          } else {
            key += '.string';
          }
        }
        message = Lang.get(key);
      }
      return message ?? `validation.${rule}`;
    }
    makeReplacements(message, attribute, rule, parameters) {
      const attributeName = this.getDisplayableAttribute(attribute);
      const value = this.getValue(attribute);
      const data = {
        attribute: attributeName,
        ATTRIBUTE: attributeName.toLocaleUpperCase(),
        Attribute: attributeName.charAt(0).toLocaleUpperCase() + attributeName.substring(1),
        input: this.getDisplayableValue(attribute, value),
      };
      for (const [key, value] of Object.entries(data)) {
        message = message.replaceAll(':' + key, value);
      }
      const match = attribute.match(/\.(\d+)\.?/);
      const index = match === null ? -1 : parseInt(match[1], 10);
      if (index !== -1) {
        message = message.replaceAll(':index', index).replaceAll(':position', index + 1);
      }
      if (typeof rule === 'string') {
        const replacer = this.#replacers[toCamelCase('replace_' + rule)] ?? null;
        if (replacer) {
          message = replacer.call(this.#replacers, message, attribute, rule, parameters);
        }
      }
      return message;
    }
    getDisplayableAttribute(attribute) {
      const unparsed = this.getPrimaryAttribute(attribute);
      for (const name of [attribute, unparsed]) {
        const line = this.getAttributeFromLocalArray(name, this.#customAttributes) ?? this.getAttributeFromLocalArray(name, Lang.all(), 'attributes.');
        if (typeof line !== 'undefined') {
          return line;
        }
      }
      if (this.getPrimaryAttributes().has(attribute)) {
        return attribute;
      }
      return toSnakeCase(attribute).replaceAll('_', ' ');
    }
    getAttributeFromLocalArray(attribute, source, prefix = '') {
      if (Object.hasOwn(source, prefix + attribute)) {
        return source[prefix + attribute];
      }
      for (const [key, line] of Object.entries(source)) {
        if (key.startsWith(prefix) && key.includes('*') && wildcardToRegExp(key.slice(prefix.length)).test(attribute)) {
          return line;
        }
      }
    }
    getDisplayableValue(attribute, value) {
      attribute = this.getPrimaryAttribute(attribute);
      const path = `${attribute}.${value}`;
      if (Object.hasOwn(this.#customValues, path)) {
        return this.#customValues[path];
      } else if (Lang.has(`values.${path}`)) {
        return Lang.get(`values.${path}`);
      }
      if (isEmpty(value)) {
        return 'empty';
      } else if (Array.isArray(value)) {
        return 'array';
      } else if (typeof value === 'boolean' || this.hasRule(attribute, 'boolean')) {
        return Number(value) ? 'true' : 'false';
      }
      return value;
    }
    getSize(attribute, value) {
      if (isEmpty(value)) {
        return 0;
      } else if (this.hasRule(attribute, this.stringRules)) {
        return toCharacterLength(String(value));
      } else if (isNumeric(value) && this.hasRule(attribute, this.numericRules)) {
        return isExponentWithinRange(value) ? parseFloat(typeof value === 'string' ? value.trim() : value) : NaN;
      } else if (value instanceof File) {
        return value.size / 1024;
      } else if (isPlainObject(value)) {
        return Object.keys(value).length;
      } else if (Object.hasOwn(value, 'length')) {
        return typeof value === 'string' ? toCharacterLength(value) : value.length;
      }
      return value;
    }
    getRule(attribute) {
      attribute = this.getPrimaryAttribute(attribute);
      return this.#rules[attribute] ?? [];
    }
    hasRule(attribute, rules) {
      attribute = this.getPrimaryAttribute(attribute);
      rules = typeof rules === 'string' ? [rules] : rules;
      if (!Object.hasOwn(this.#rules, attribute)) {
        return false;
      }
      for (const rule of rules) {
        if (this.#rules[attribute].some((attributeRule) => attributeRule[0] === rule)) {
          return true;
        }
      }
      return false;
    }
    getPrimaryAttribute(attribute) {
      return this.getPrimaryAttributes().get(attribute) ?? attribute;
    }
    getPrimaryAttributes() {
      if (this.#primaryAttributes !== null) {
        return this.#primaryAttributes;
      }
      const primaryAttributes = new Map(Object.entries(this.#explicitImplicitAttributes));
      // The first wildcard that matches an attribute wins
      for (const [unparsed, parsed] of this.#implicitAttributes) {
        for (const attribute of parsed) {
          if (!primaryAttributes.has(attribute)) {
            primaryAttributes.set(attribute, unparsed);
          }
        }
      }
      return (this.#primaryAttributes = primaryAttributes);
    }
    hasAttribute(attribute) {
      return typeof this.getValue(attribute) !== 'undefined';
    }
    getValue(attribute) {
      return attribute === '' ? this.#data : getByPath(this.#data, attribute);
    }
    errors() {
      return this.#errors;
    }
    skippedAttributes() {
      return this.#skippedAttributes;
    }
  }

  exports.Checkers = Checkers;
  exports.ErrorBag = ErrorBag;
  exports.Lang = Lang;
  exports.Replacers = Replacers;
  exports.Validator = Validator;

  return exports;
})({});
