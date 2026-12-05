import Checkers from './Checkers.js';
import ErrorBag from './ErrorBag.js';
import Lang from './Lang.js';
import Replacers from './Replacers.js';
import {
  flattenObject,
  getByPath,
  isEmpty,
  isExponentWithinRange,
  isNumeric,
  isPlainObject,
  parseCsvString,
  toCamelCase,
  toCharacterLength,
  toSnakeCase,
  wildcardToRegExp,
} from './helpers.js';

export default class Validator {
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
  #skippedAttributes = [];

  #implicitAttributes = new Map();
  #explicitImplicitAttributes = {};
  #primaryAttributes = null;
  #stopOnFirstFailure = false;
  #alwaysBail = false;

  arrayRules = ['array', 'list'];
  fileRules = ['file', 'image', 'mimetypes', 'mimes'];
  stringRules = ['string', 'alpha', 'alpha_dash', 'alpha_num', 'ascii', 'email'];
  numericRules = ['decimal', 'numeric', 'integer'];
  sizeRules = ['size', 'between', 'min', 'max', 'gt', 'lt', 'gte', 'lte'];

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
              result = { success: result };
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
