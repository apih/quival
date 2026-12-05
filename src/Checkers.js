import {
  DATE_FORMAT_PATTERNS,
  escapeRegExp,
  flattenObject,
  isDigits,
  isEmpty,
  isExponentWithinRange,
  isNumeric,
  isNumericallyEqual,
  isPlainObject,
  isValidDate,
  parseDate,
  parseDateByFormat,
  toBigDecimal,
  toCharacterLength,
} from './helpers.js';

export default class Checkers {
  validator;
  #distinctCache = {};
  #imageCache = {};

  constructor(validator) {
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
      Intl.DateTimeFormat(undefined, { timeZone: value });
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
