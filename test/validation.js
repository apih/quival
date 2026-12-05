import { strict as assert } from 'assert';
import Lang from '../src/Lang.js';
import Validator from '../src/Validator.js';

globalThis.File = class {
  name;
  size;
  type;

  constructor(name, size, type) {
    this.name = name;
    this.size = size;
    this.type = type;
  }
};

describe('Validation', () => {
  describe(`Empty rule`, () => {
    it(`Passes when the rule is empty`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: '' });
      assert(await validator.passes());

      validator.setRules({ field: ['', ''] });
      assert(await validator.passes());
    });
  });

  describe(`Invalid rule`, () => {
    it(`Fails when the rule is invalid`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: 'foobar' });

      try {
        await validator.passes();
        assert.fail('Invalid rule should throw an error');
      } catch (error) {
        assert.equal(error.message, 'Invalid validation rule: foobar');
      }
    });
  });

  describe(`Closure rule`, () => {
    const rules = {
      field: function (attribute, value) {
        return /^[a-z]/i.test(value);
      },
    };

    it(`Passes when the value starts with a letter`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the value does not start with a letter`, async () => {
      const validator = new Validator({ field: 123 }, rules);
      assert(await validator.fails());
    });

    it(`Passes when the error message is correct`, async () => {
      const validator = new Validator(
        { field: 123 },
        {
          field: function (attribute, value) {
            return {
              success: /^[a-z]/i.test(value),
              message: 'The :attribute must start with a letter.',
            };
          },
        },
      );

      assert.equal((await validator.validate()).first('field'), 'The field must start with a letter.');
    });
  });

  describe(`Rule 'accepted'`, () => {
    const rules = { field: 'accepted' };

    it(`Passes when the field is within accepted values`, async () => {
      const validator = new Validator({}, rules);

      for (const field of ['yes', 'on', '1', 1, true, 'true']) {
        validator.setData({ field });
        assert(await validator.passes());
      }
    });

    it(`Fails when the field is not within accepted values`, async () => {
      const validator = new Validator({}, rules);

      for (const field of ['no', 'off', '0', 0, false, 'false']) {
        validator.setData({ field });
        assert(await validator.fails());
      }
    });

    it(`Fails when the field is not present, empty or null`, async () => {
      const validator = new Validator({}, rules);
      assert(await validator.fails());

      validator.setData({ field: '' });
      assert(await validator.fails());

      validator.setData({ field: null });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'accepted_if'`, () => {
    const rules = { field: 'accepted_if:other,foo' };

    it(`Passes when accepted if the other field's value is equal to provided value`, async () => {
      const validator = new Validator({ field: true, other: 'foo' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when declined if the other field's value is equal to provided value`, async () => {
      const validator = new Validator({ field: false, other: 'foo' }, rules);
      assert(await validator.fails());
    });

    it(`Passes when declined if the other field's value is not equal to provided value`, async () => {
      const validator = new Validator({ field: true, other: 'bar' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when accepted if the other field's value is not equal to provided value`, async () => {
      const validator = new Validator({ field: true, other: 'bar' }, rules);
      assert(await validator.passes());
    });

    const rules2 = { field: ['accepted_if:other1,foo', 'accepted_if:other2,bar'] };

    it(`Passes when accepted if other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ field: true, other1: 'foo', other2: 'bar' }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when declined if other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ field: false, other1: 'foo', other2: 'bar' }, rules2);
      assert(await validator.fails());
    });

    it(`Passes when accepted if any other fields' value is equal to provided value`, async () => {
      const validator = new Validator({ field: true, other1: 'foo', other2: 'baz' }, rules2);
      assert(await validator.passes());

      validator.setData({ field: true, other1: 'baz', other2: 'bar' });
      assert(await validator.passes());
    });

    it(`Fails when declined if any other fields' value is equal to provided value`, async () => {
      const validator = new Validator({ field: false, other1: 'foo', other2: 'baz' }, rules2);
      assert(await validator.fails());

      validator.setData({ field: false, other1: 'baz', other2: 'bar' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'after'`, () => {
    const date = '2022-01-01';
    const rules1 = { field: `after:${date}` };
    const rules2 = { field: 'after:date' };

    it(`Passes when the field is after ${date}`, async () => {
      const validator = new Validator({ field: '2022-01-02' }, rules1);
      assert(await validator.passes());
    });

    it(`Passes when the field is after the other field's value`, async () => {
      const validator = new Validator({ field: '2022-01-02', date }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is equal to ${date}`, async () => {
      const validator = new Validator({ field: '2022-01-01' }, rules1);
      assert(await validator.fails());
    });

    it(`Fails when the field is equal to the other field's value`, async () => {
      const validator = new Validator({ field: '2022-01-01', date }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is before ${date}`, async () => {
      const validator = new Validator({ field: '2021-12-31' }, rules1);
      assert(await validator.fails());
    });

    it(`Fails when the field is before the other field's value`, async () => {
      const validator = new Validator({ field: '2021-12-31', date }, rules2);
      assert(await validator.fails());
    });

    it(`Supports relative date strings`, async () => {
      const format = (offset) => {
        const date = new Date();
        date.setDate(date.getDate() + offset);

        return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
      };

      const validator = new Validator({ field: format(1) }, { field: 'after:today' });
      assert(await validator.passes());

      validator.setData({ field: format(0) });
      assert(await validator.fails());

      validator.setRules({ field: 'after:yesterday|before:tomorrow' });
      assert(await validator.passes());

      validator.setRules({ field: 'after:-1 week|before:+1 week' });
      assert(await validator.passes());

      validator.setData({ field: format(-8) });
      assert(await validator.fails());

      validator.setRules({ field: 'after:last day|before:next day' });
      validator.setData({ field: format(0) });
      assert(await validator.passes());
    });

    it(`Passes when using date_format with after rule`, async () => {
      const validator = new Validator({ field: '06/15/2022' }, { field: 'date_format:m/d/Y|after:06/01/2022' });
      assert(await validator.passes());

      validator.setData({ field: '05/30/2022' });
      assert(await validator.fails());
    });

    it(`Falls back to default date parsing when date_format does not match`, async () => {
      const messages = { date_format: 'date_format', after: 'after' };
      let validator = new Validator({ field: '15/01/2026' }, { field: 'date_format:d/m/Y|after:2026-01-01' }, messages);
      assert(await validator.passes());

      validator.setData({ field: '15/01/2025' });
      assert(await validator.fails());
      assert.deepEqual(validator.errors().get('field'), ['after']);

      validator = new Validator({ field: '2026-01-15' }, { field: 'date_format:d/m/Y|after:01/01/2026' }, messages);
      assert(await validator.fails());
      assert.deepEqual(validator.errors().get('field'), ['date_format']);
    });

    it(`Parses the other field's value with the field's date_format when it has none`, async () => {
      const validator = new Validator({ date: '02/01/2026', field: '01/15/2026' }, { field: 'date_format:m/d/Y|after:date' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'after_or_equal'`, () => {
    const date = '2022-01-01';
    const rules1 = { field: `after_or_equal:${date}` };
    const rules2 = { field: 'after_or_equal:date' };

    it(`Passes when the field is after ${date}`, async () => {
      const validator = new Validator({ field: '2022-01-02' }, rules1);
      assert(await validator.passes());
    });

    it(`Passes when the field is after the other field's value`, async () => {
      const validator = new Validator({ field: '2022-01-02', date }, rules2);
      assert(await validator.passes());
    });

    it(`Passes when the field is equal to ${date}`, async () => {
      const validator = new Validator({ field: '2022-01-01' }, rules1);
      assert(await validator.passes());
    });

    it(`Passes when the field is equal to the other field's value`, async () => {
      const validator = new Validator({ field: '2022-01-01', date }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is before ${date}`, async () => {
      const validator = new Validator({ field: '2021-12-31' }, rules1);
      assert(await validator.fails());
    });

    it(`Fails when the field is before the other field's value`, async () => {
      const validator = new Validator({ field: '2021-12-31', date }, rules2);
      assert(await validator.fails());
    });

    it(`Passes when using date_format with after_or_equal rule`, async () => {
      const validator = new Validator({ field: '06/01/2022' }, { field: 'date_format:m/d/Y|after_or_equal:06/01/2022' });
      assert(await validator.passes());

      validator.setData({ field: '06/15/2022' });
      assert(await validator.passes());

      validator.setData({ field: '05/30/2022' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'alpha'`, () => {
    const rules = { field: 'alpha' };

    it(`Passes when the field contains alphabets`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field contains numbers`, async () => {
      const validator = new Validator({ field: 'abc123' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field contains symbols`, async () => {
      const validator = new Validator({ field: 'abc!@' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'alpha_dash'`, () => {
    const rules = { field: 'alpha_dash' };

    it(`Passes when the field contains alphabets`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field contains numbers`, async () => {
      const validator = new Validator({ field: 'abc123' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field contains dashes and underscores`, async () => {
      const validator = new Validator({ field: 'abc123-_' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field contains other symbols`, async () => {
      const validator = new Validator({ field: 'abc!@' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'alpha_num'`, () => {
    const rules = { field: 'alpha_num' };

    it(`Passes when the field contains alphabets`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field contains numbers`, async () => {
      const validator = new Validator({ field: 'abc123' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field contains symbols`, async () => {
      const validator = new Validator({ field: 'abc!@' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'array'`, () => {
    const rules = { field: 'array' };
    const rules2 = { field: 'array:x,y,z' };

    it(`Passes when the field is an array or a plain object`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, rules);
      assert(await validator.passes());

      validator.setData({ field: { x: 1, y: 2, z: 3 } });
      assert(await validator.passes());
    });

    it(`Fails when the field is not an array or a plain object`, async () => {
      const validator = new Validator({ field: null }, rules);
      assert(await validator.fails());

      validator.setData({ field: true });
      assert(await validator.fails());

      validator.setData({ field: 123 });
      assert(await validator.fails());

      validator.setData({ field: 'abc' });
      assert(await validator.fails());
    });

    it(`Passes when keys are present in the array`, async () => {
      const validator = new Validator({ field: { x: 1, y: 2, z: 3 } }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when keys are not present in the array`, async () => {
      const validator = new Validator({ field: { a: 1, b: 2 } }, rules2);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'array_keys'`, () => {
    const rules = { field: 'array_keys:x,y,z' };

    it(`Passes when the array contains only the given keys`, async () => {
      const validator = new Validator({ field: { x: 1, y: 2, z: 3 } }, rules);
      assert(await validator.passes());

      validator.setData({ field: { x: 1 } });
      assert(await validator.passes());

      validator.setData({ field: {} });
      assert(await validator.passes());
    });

    it(`Passes when the array's indexes are given as the keys`, async () => {
      const validator = new Validator({ field: [1, 2] }, { field: 'array_keys:0,1' });
      assert(await validator.passes());
    });

    it(`Fails when the array contains keys other than the given keys`, async () => {
      const validator = new Validator({ field: { x: 1, a: 2 } }, rules);
      assert(await validator.fails());

      validator.setData({ field: [1, 2] });
      assert(await validator.fails());
    });

    it(`Fails when the field is not an array or a plain object`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.fails());

      validator.setData({ field: 123 });
      assert(await validator.fails());
    });

    it(`Replaces the placeholders with the given keys and the unexpected keys`, async () => {
      const validator = new Validator({ field: { x: 1, a: 2, b: 3 } }, rules, { 'field.array_keys': ':values | :unexpected' });

      assert.deepEqual((await validator.validate()).messages(), {
        field: ['x, y, z | a, b'],
      });
    });

    it(`Throws an error when no key is given`, async () => {
      const validator = new Validator({ field: { x: 1 } }, { field: 'array_keys' });

      await assert.rejects(validator.validate(), { message: 'Validation rule array_keys requires at least 1 parameter.' });
    });
  });

  describe(`Rule 'ascii'`, () => {
    const rules = { field: 'ascii' };

    it(`Passes when the field contains only ascii characters`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.passes());

      validator.setData({ field: '123' });
      assert(await validator.passes());
    });

    it(`Fails when the field contains non-ascii characters`, async () => {
      const validator = new Validator({ field: 'ḁḅḉ' }, rules);
      assert(await validator.fails());

      validator.setData({ field: '۱۲۳' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'bail'`, () => {
    it(`Passes when the field is null`, async () => {
      const validator = new Validator({ field: '@bc' }, { field: 'bail|string|alpha|min:5' });

      assert.deepEqual((await validator.validate()).messages(), {
        field: ['validation.alpha'],
      });
    });
  });

  describe(`Rule 'base64'`, () => {
    const rules = { field: 'base64' };

    it(`Passes when the field is a valid Base64 string`, async () => {
      const validator = new Validator({ field: 'TGFyYXZlbA==' }, rules);
      assert(await validator.passes());

      validator.setData({ field: 'YQ==' });
      assert(await validator.passes());

      validator.setData({ field: 'Zm9vYmFy' });
      assert(await validator.passes());
    });

    it(`Passes when the field is a valid Base64 string without padding`, async () => {
      const validator = new Validator({ field: 'YQ' }, rules);
      assert(await validator.passes());

      validator.setData({ field: 'YWJjZA' });
      assert(await validator.passes());
    });

    it(`Passes when the Base64 string contains whitespace characters`, async () => {
      const validator = new Validator({ field: 'SGVsbG8g V29ybGQ=' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is an invalid Base64 string`, async () => {
      const validator = new Validator({ field: 'not-base64!' }, rules);
      assert(await validator.fails());

      validator.setData({ field: 'YWJ.jZA==' });
      assert(await validator.fails());
    });

    it(`Fails when the Base64 string has an invalid length or padding`, async () => {
      const validator = new Validator({ field: 'A' }, rules);
      assert(await validator.fails());

      validator.setData({ field: 'YQ=' });
      assert(await validator.fails());

      validator.setData({ field: 'YQ===' });
      assert(await validator.fails());

      validator.setData({ field: '====' });
      assert(await validator.fails());
    });

    it(`Fails when the field is not a string`, async () => {
      const validator = new Validator({ field: ['TGFyYXZlbA=='] }, rules);
      assert(await validator.fails());

      validator.setData({ field: 12345 });
      assert(await validator.fails());
    });

    it(`Fails when the field is an empty string`, async () => {
      const validator = new Validator({ field: '' }, { field: 'required|base64' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'before'`, () => {
    const date = '2022-01-01';
    const rules1 = { field: `before:${date}` };
    const rules2 = { field: 'before:date' };

    it(`Passes when the field is before ${date}`, async () => {
      const validator = new Validator({ field: '2021-12-31' }, rules1);
      assert(await validator.passes());
    });

    it(`Passes when the field is before the other field's value`, async () => {
      const validator = new Validator({ field: '2021-12-31', date }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is equal to ${date}`, async () => {
      const validator = new Validator({ field: '2022-01-01' }, rules1);
      assert(await validator.fails());
    });

    it(`Fails when the field is equal to the other field's value`, async () => {
      const validator = new Validator({ field: '2022-01-01', date }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is after ${date}`, async () => {
      const validator = new Validator({ field: '2022-01-02' }, rules1);
      assert(await validator.fails());
    });

    it(`Fails when the field is after the other field's value`, async () => {
      const validator = new Validator({ field: '2022-01-02', date }, rules2);
      assert(await validator.fails());
    });

    it(`Passes when using date_format with before rule`, async () => {
      const validator = new Validator({ field: '05/30/2022' }, { field: 'date_format:m/d/Y|before:06/01/2022' });
      assert(await validator.passes());

      validator.setData({ field: '06/15/2022' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'before_or_equal'`, () => {
    const date = '2022-01-01';
    const rules1 = { field: `before_or_equal:${date}` };
    const rules2 = { field: 'before_or_equal:date' };

    it(`Passes when the field is before ${date}`, async () => {
      const validator = new Validator({ field: '2021-12-31' }, rules1);
      assert(await validator.passes());
    });

    it(`Passes when the field is before the other field's value`, async () => {
      const validator = new Validator({ field: '2021-12-31', date }, rules2);
      assert(await validator.passes());
    });

    it(`Passes when the field is equal to ${date}`, async () => {
      const validator = new Validator({ field: '2022-01-01' }, rules1);
      assert(await validator.passes());
    });

    it(`Passes when the field is equal to the other field's value`, async () => {
      const validator = new Validator({ field: '2022-01-01', date }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is after ${date}`, async () => {
      const validator = new Validator({ field: '2022-01-02' }, rules1);
      assert(await validator.fails());
    });

    it(`Fails when the field is after the other field's value`, async () => {
      const validator = new Validator({ field: '2022-01-02', date }, rules2);
      assert(await validator.fails());
    });

    it(`Passes when using date_format with before_or_equal rule`, async () => {
      const validator = new Validator({ field: '06/01/2022' }, { field: 'date_format:m/d/Y|before_or_equal:06/01/2022' });
      assert(await validator.passes());

      validator.setData({ field: '05/30/2022' });
      assert(await validator.passes());

      validator.setData({ field: '06/15/2022' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'between'`, () => {
    const min = 5;
    const max = 10;

    it(`Passes when the array's size is between ${min} and ${max}`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6] }, { field: `array|between:${min},${max}` });
      assert(await validator.passes());
    });

    it(`Fails when the array's size is not between ${min} and ${max}`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: `array|between:${min},${max}` });
      assert(await validator.fails());
    });

    it(`Passes when the file's size is between ${min} and ${max}`, async () => {
      const validator = new Validator({ field: new File('', 6 * 1024, '') }, { field: `file|between:${min},${max}` });
      assert(await validator.passes());
    });

    it(`Fails when the file's size is not between ${min} and ${max}`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: `file|between:${min},${max}` });
      assert(await validator.fails());
    });

    it(`Passes when the number is between ${min} and ${max}`, async () => {
      const validator = new Validator({ field: 7 }, { field: `numeric|between:${min},${max}` });
      assert(await validator.passes());
    });

    it(`Fails when the number is not between ${min} and ${max}`, async () => {
      const validator = new Validator({ field: 3 }, { field: `numeric|between:${min},${max}` });
      assert(await validator.fails());
    });

    it(`Passes when the string's length is between ${min} and ${max}`, async () => {
      const validator = new Validator({ field: 'abcdefg' }, { field: `string|between:${min},${max}` });
      assert(await validator.passes());
    });

    it(`Fails when the string's length is not between ${min} and ${max}`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: `string|between:${min},${max}` });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'boolean'`, () => {
    const rules = { field: 'boolean' };

    it(`Passes when the field is a boolean`, async () => {
      const validator = new Validator({}, rules);

      for (const field of [true, false, 0, 1, '0', '1']) {
        validator.setData({ field });
        assert(await validator.passes());
      }
    });

    it(`Fails when the field is not a boolean`, async () => {
      const validator = new Validator({ field: null }, rules);
      assert(await validator.fails());

      validator.setData({ field: 123 });
      assert(await validator.fails());

      validator.setData({ field: 'abc' });
      assert(await validator.fails());

      validator.setData({ field: [1, 2, 3] });
      assert(await validator.fails());
    });

    it(`Passes when short name is used`, async () => {
      const validator = new Validator({}, { field: 'bool' });

      for (const field of [true, false, 0, 1, '0', '1']) {
        validator.setData({ field });
        assert(await validator.passes());
      }
    });

    const rules2 = { field: 'boolean:strict' };

    it(`Passes when the field is a boolean in strict mode`, async () => {
      const validator = new Validator({}, rules2);

      for (const field of [true, false]) {
        validator.setData({ field });
        assert(await validator.passes());
      }
    });

    it(`Fails when the field is not a boolean in strict mode`, async () => {
      const validator = new Validator({}, rules2);

      for (const field of [0, 1, '0', '1']) {
        validator.setData({ field });
        assert(await validator.fails());
      }
    });
  });

  describe(`Rule 'confirmed'`, () => {
    const rules = { field: 'confirmed' };

    it(`Passes when the field is confirmed`, async () => {
      const validator = new Validator({ field: 'abc', field_confirmation: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not confirmed`, async () => {
      const validator = new Validator({ field: 'abc', field_confirmation: 'xyz' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the confirmation field is not present`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.fails());
    });

    it(`Passes when the field is confirmed with custom field name`, async () => {
      const validator = new Validator({ field: 'abc', fieldConfirmation: 'abc' }, { field: 'confirmed:fieldConfirmation' });
      assert(await validator.passes());
    });
  });

  describe(`Rule 'contains'`, () => {
    const rules = { field: 'contains:abc,def' };

    it(`Passes when the field contains required values`, async () => {
      const validator = new Validator({ field: ['abc', 'def', 'ghi'] }, rules);
      assert(await validator.passes());

      validator.setData({ field: { x: 'abc', y: 'def', z: 'ghi' } });
      assert(await validator.passes());
    });

    it(`Fails when the field does not contain required values`, async () => {
      const validator = new Validator({ field: ['def', 'ghi'] }, rules);
      assert(await validator.fails());

      validator.setData({ field: { y: 'def', z: 'ghi' } });
      assert(await validator.fails());
    });

    it(`Fails when the field is not an array`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.fails());
    });

    it(`Passes when the field contains numeric values matching string parameters`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: 'contains:1,2' });
      assert(await validator.passes());
    });
  });

  describe(`Rule 'date'`, () => {
    const rules = { field: 'date' };

    it(`Passes when the field is a valid date`, async () => {
      const validator = new Validator({ field: '2023-01-01' }, rules);
      assert(await validator.passes());

      validator.setData({ field: '01-01-2023' });
      assert(await validator.passes());
    });

    it(`Fails when the field is not a valid date`, async () => {
      const validator = new Validator({ field: null }, rules);
      assert(await validator.fails());

      validator.setData({ field: true });
      assert(await validator.fails());

      validator.setData({ field: 123 });
      assert(await validator.fails());

      validator.setData({ field: 'abc' });
      assert(await validator.fails());

      validator.setData({ field: [1, 2, 3] });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'date_equals'`, () => {
    const date = '2022-01-01';
    const rules1 = { field: `date_equals:${date}` };
    const rules2 = { field: 'date_equals:date' };

    it(`Passes when the field is equal to ${date}`, async () => {
      const validator = new Validator({ field: '2022-01-01' }, rules1);
      assert(await validator.passes());
    });

    it(`Passes when the field is equal to other field's value`, async () => {
      const validator = new Validator({ field: '2022-01-01', date }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is after ${date}`, async () => {
      const validator = new Validator({ field: '2022-01-02' }, rules1);
      assert(await validator.fails());
    });

    it(`Fails when the field is after the other field's value`, async () => {
      const validator = new Validator({ field: '2022-01-02', date }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is before ${date}`, async () => {
      const validator = new Validator({ field: '2021-12-31' }, rules1);
      assert(await validator.fails());
    });

    it(`Fails when the field is before the other field's value`, async () => {
      const validator = new Validator({ field: '2021-12-31', date }, rules2);
      assert(await validator.fails());
    });

    it(`Passes when using date_format with date_equals rule`, async () => {
      const validator = new Validator({ field: '06/01/2022' }, { field: 'date_format:m/d/Y|date_equals:06/01/2022' });
      assert(await validator.passes());

      validator.setData({ field: '06/15/2022' });
      assert(await validator.fails());

      validator.setData({ field: '05/30/2022' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'date_format'`, () => {
    for (const [format, date] of Object.entries({
      'Y-m-d': '2023-12-31',
      'd-m-Y': '31-12-2023',
      'm-d-Y': '12-31-2023',
      'Y-m': '2023-31',
    })) {
      it(`Passes when the field matches the format ${format}`, async () => {
        const validator = new Validator({ field: date }, { field: `date_format:${format}` });
        assert(await validator.passes());
      });
    }

    for (const [format, date] of Object.entries({
      'Y-m-d': '2023-11',
      'd-m-Y': '31-2023',
      'm-d-Y': '31-2023',
      'Y-m': '2023-31-12',
    })) {
      it(`Fails when the field does not match the format ${format}`, async () => {
        const validator = new Validator({ field: date }, { field: `date_format:${format}` });
        assert(await validator.fails());
      });
    }
  });

  describe(`Rule 'decimal'`, () => {
    it(`Passes when the field has 2 decimal places`, async () => {
      const validator = new Validator({ field: '1.23' }, { field: 'decimal:2' });
      assert(await validator.passes());
    });

    it(`Fails when the field does not have 2 decimal places`, async () => {
      const validator = new Validator({ field: '1.234' }, { field: 'decimal:2' });
      assert(await validator.fails());
    });

    it(`Passes when the field's decimal places is between 2 and 4`, async () => {
      const validator = new Validator({ field: '1.234' }, { field: 'decimal:2,4' });
      assert(await validator.passes());
    });

    it(`Fails when the field's decimal places is not between 2 and 4`, async () => {
      const validator = new Validator({ field: '1.23456' }, { field: 'decimal:2,4' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'declined'`, () => {
    const rules = { field: 'declined' };

    it(`Passes when the field is within declined values`, async () => {
      const validator = new Validator({}, rules);

      for (const field of ['no', 'off', '0', 0, false, 'false']) {
        validator.setData({ field });
        assert(await validator.passes());
      }
    });

    it(`Fails when the field is not within declined values`, async () => {
      const validator = new Validator({}, rules);

      for (const field of ['yes', 'on', '1', 1, true, 'true']) {
        validator.setData({ field });
        assert(await validator.fails());
      }
    });

    it(`Fails when the field is not present, empty or null`, async () => {
      const validator = new Validator({}, rules);
      assert(await validator.fails());

      validator.setData({ field: '' });
      assert(await validator.fails());

      validator.setData({ field: null });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'declined_if'`, () => {
    const rules = { field: 'declined_if:other,foo' };

    it(`Passes when declined if the other field's value is equal to provided value`, async () => {
      const validator = new Validator({ field: false, other: 'foo' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when accepted if the other field's value is equal to provided value`, async () => {
      const validator = new Validator({ field: true, other: 'foo' }, rules);
      assert(await validator.fails());
    });

    it(`Passes when declined if the other field's value is not equal to provided value`, async () => {
      const validator = new Validator({ field: true, other: 'bar' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when accepted if the other field's value is not equal to provided value`, async () => {
      const validator = new Validator({ field: true, other: 'bar' }, rules);
      assert(await validator.passes());
    });

    const rules2 = { field: ['declined_if:other1,foo', 'declined_if:other2,bar'] };

    it(`Passes when declined if other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ field: false, other1: 'foo', other2: 'bar' }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when accepted if other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ field: true, other1: 'foo', other2: 'bar' }, rules2);
      assert(await validator.fails());
    });

    it(`Passes when declined if any other fields' value is equal to provided value`, async () => {
      const validator = new Validator({ field: false, other1: 'foo', other2: 'baz' }, rules2);
      assert(await validator.passes());

      validator.setData({ field: false, other1: 'baz', other2: 'bar' });
      assert(await validator.passes());
    });

    it(`Fails when accepted if any other fields' value is equal to provided value`, async () => {
      const validator = new Validator({ field: true, other1: 'foo', other2: 'baz' }, rules2);
      assert(await validator.fails());

      validator.setData({ field: true, other1: 'baz', other2: 'bar' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'different'`, () => {
    const rules = { field: 'different:other,foo' };

    it(`Passes when the field is different to the other field`, async () => {
      const validator = new Validator({ field: 'foo', other: 'bar' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is same to the other field`, async () => {
      const validator = new Validator({ field: 'foo', other: 'foo' }, rules);
      assert(await validator.fails());
    });

    it(`Passes when the other field is not present`, async () => {
      const validator = new Validator({ field: 'foo' }, rules);
      assert(await validator.passes());
    });
  });

  describe(`Rule 'digits'`, () => {
    const rules = { field: 'digits:3' };

    it(`Passes when the field has 3 digits`, async () => {
      const validator = new Validator({ field: '123' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field has less than 3 digits`, async () => {
      const validator = new Validator({ field: '12' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field has more than 3 digits`, async () => {
      const validator = new Validator({ field: '1234' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'digits_between'`, () => {
    const min = 3;
    const max = 5;
    const rules = { field: `digits_between:${min},${max}` };

    it(`Passes when the field has digits in between ${min} and ${max} digits`, async () => {
      const validator = new Validator({ field: '1234' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field has less than ${min} digits`, async () => {
      const validator = new Validator({ field: '12' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field has more than ${max} digits`, async () => {
      const validator = new Validator({ field: '123456' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'distinct'`, () => {
    it(`Passes when the field are distinctive`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4] }, { 'field.*': 'distinct' });
      assert(await validator.passes());
    });

    it(`Passes when the field are distinctive in strict mode`, async () => {
      const validator = new Validator({ field: [1, 3, '3', 7] }, { 'field.*': 'distinct:strict' });
      assert(await validator.passes());
    });

    it(`Passes when the field are distinctive in ignore_case mode`, async () => {
      const validator = new Validator({ field: ['a', 'b', 'c', 'd'] }, { 'field.*': 'distinct:ignore_case' });
      assert(await validator.passes());
    });

    it(`Fails when the field are not distinctive`, async () => {
      const validator = new Validator({ field: [1, 3, '3', 7] }, { 'field.*': 'distinct' });
      assert(await validator.fails());
    });

    it(`Fails when the field are not distinctive in strict mode`, async () => {
      const validator = new Validator({ field: [1, 3, 3, 7] }, { 'field.*': 'distinct:strict' });
      assert(await validator.fails());
    });

    it(`Fails when the field are not distinctive in ignore_case mode`, async () => {
      const validator = new Validator({ field: ['a', 'b', 'B', 'A'] }, { 'field.*': 'distinct:ignore_case' });
      assert(await validator.fails());
    });

    it(`Handles values that need escaping in JSON`, async () => {
      const validator = new Validator({ field: ['a"b', 'a\\b', 'line\nbreak', 'tab\there', '"quoted"', 'quoted'] }, { 'field.*': 'distinct' });
      assert(await validator.passes());

      validator.setData({ field: ['a"b', 'x', 'a"b'] });
      assert.deepEqual((await validator.validate()).keys(), ['field.0', 'field.2']);

      validator.setData({ field: ['a\\b', 'line\nbreak', 'a\\b', 'line\nbreak'] });
      assert.deepEqual((await validator.validate()).keys(), ['field.0', 'field.1', 'field.2', 'field.3']);

      validator.setData({ field: [{ name: 'a\\b' }, { name: 'x' }] });
      validator.setRules({ 'field.*.name': 'distinct' });
      assert(await validator.passes());

      validator.setData({ field: ['A"B', 'a"c'] });
      validator.setRules({ 'field.*': 'distinct:ignore_case' });
      assert(await validator.passes());

      validator.setData({ field: ['A"B', 'a"b'] });
      assert(await validator.fails());

      validator.setData({ field: ['a"b', 'a"b', 1] });
      validator.setRules({ 'field.*': 'distinct:strict' });
      assert.deepEqual((await validator.validate()).keys(), ['field.0', 'field.1']);
    });
  });

  describe(`Rule 'doesnt_contain'`, () => {
    const rules = { field: 'doesnt_contain:abc,def' };

    it(`Passes when the field does not contain provided values`, async () => {
      const validator = new Validator({ field: ['ghi', 'jkl', 'mno'] }, rules);
      assert(await validator.passes());

      validator.setData({ field: { x: 'ghi', y: 'jkl', z: 'mno' } });
      assert(await validator.passes());
    });

    it(`Fails when the field contains provided values`, async () => {
      const validator = new Validator({ field: ['def', 'ghi'] }, rules);
      assert(await validator.fails());

      validator.setData({ field: { y: 'def', z: 'ghi' } });
      assert(await validator.fails());
    });

    it(`Fails when the field is not an array`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field contains numeric values matching string parameters`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: 'doesnt_contain:1,9' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'doesnt_end_with'`, () => {
    const rules = { field: 'doesnt_end_with:foo,bar' };

    it(`Passes when the field does not end with any value`, async () => {
      const validator = new Validator({ field: 'yes' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field ends with the first value`, async () => {
      const validator = new Validator({ field: 'yesfoo' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field ends with the second value`, async () => {
      const validator = new Validator({ field: 'yesbar' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'doesnt_start_with'`, () => {
    const rules = { field: 'doesnt_start_with:foo,bar' };

    it(`Passes when the field does not start with any value`, async () => {
      const validator = new Validator({ field: 'yes' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field starts with the first value`, async () => {
      const validator = new Validator({ field: 'fooyes' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field starts with the second value`, async () => {
      const validator = new Validator({ field: 'baryes' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'email'`, () => {
    const rules = { field: 'email' };

    it(`Passes when the field has a valid email address`, async () => {
      const validator = new Validator({ field: 'hafizuddin_83@yahoo.com' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field does not contains '@'`, async () => {
      const validator = new Validator({ field: 'hafizuddin_83yahoo.com' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field does not end with a domain name`, async () => {
      const validator = new Validator({ field: 'hafizuddin_83@yahoo' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field is longer than 254 bytes`, async () => {
      const localPart = 'a'.repeat(64);
      const domainAtMaximumLength = ['a'.repeat(62), 'b'.repeat(62), 'c'.repeat(60), 'd'.repeat(2)].join('.');
      const domainOverMaximumLength = ['a'.repeat(62), 'b'.repeat(62), 'c'.repeat(62), 'd'].join('.');

      const validator = new Validator({ field: `${localPart}@${domainAtMaximumLength}` }, rules);
      assert(await validator.passes());

      validator.setData({ field: `${localPart}@${domainOverMaximumLength}` });
      assert(await validator.fails());

      // Multibyte characters count by their UTF-8 bytes
      validator.setData({ field: `${'a'.repeat(62)}é@${domainAtMaximumLength}` });
      assert(await validator.passes());

      validator.setData({ field: `${'a'.repeat(63)}é@${domainAtMaximumLength}` });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'ends_with'`, () => {
    const rules = { field: 'ends_with:foo,bar' };

    it(`Passes when the field ends with the first values`, async () => {
      const validator = new Validator({ field: 'yesfoo' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field ends with the second values`, async () => {
      const validator = new Validator({ field: 'yesbar' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field does not end with any value`, async () => {
      const validator = new Validator({ field: 'yes' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'extensions'`, () => {
    const rules = { field: 'extensions:jpg,png' };

    it(`Passes when the field has a valid extension`, async () => {
      const validator = new Validator({ field: new File('hello.jpg', 5 * 1024, 'image/jpeg') }, rules);
      assert(await validator.passes());

      validator.setData({ field: new File('hello.png', 5 * 1024, 'image/png') });
      assert(await validator.passes());
    });

    it(`Fails when the field has an invalid extension`, async () => {
      const validator = new Validator({ field: new File('hello.doc', 5 * 1024, 'application/msword') }, rules);
      assert(await validator.fails());

      validator.setData({ field: new File('hello.txt', 5 * 1024, 'text/plain') });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'file'`, () => {
    const rules = { field: 'file' };

    it(`Passes when the field is a file`, async () => {
      const validator = new Validator({ field: new File('', 5 * 1024, '') }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not a file`, async () => {
      const validator = new Validator({ field: null }, rules);
      assert(await validator.fails());

      validator.setData({ field: true });
      assert(await validator.fails());

      validator.setData({ field: 123 });
      assert(await validator.fails());

      validator.setData({ field: 'abc' });
      assert(await validator.fails());

      validator.setData({ field: [1, 2, 3] });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'filled'`, () => {
    const rules = { field: 'filled' };

    it(`Passes when the field is filled`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is not present`, async () => {
      const validator = new Validator({}, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty or null`, async () => {
      const validator = new Validator({ field: '' }, rules);
      assert(await validator.fails());

      validator.setData({ field: null });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'gt'`, () => {
    it(`Fails when an array of greater size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6] }, { field: 'array|gt:3' });
      assert(await validator.fails());
    });

    it(`Passes when the array's size is greater than other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6], other: [1, 2, 3] }, { field: 'array|gt:other', other: 'array' });
      assert(await validator.passes());
    });

    it(`Fails when a file of greater size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: new File('', 6 * 1024, '') }, { field: 'file|gt:3' });
      assert(await validator.fails());
    });

    it(`Passes when the file's size is greater than other field`, async () => {
      const validator = new Validator({ field: new File('', 6 * 1024, ''), other: new File('', 3 * 1024, '') }, { field: 'file|gt:other', other: 'file' });
      assert(await validator.passes());
    });

    it(`Passes when the number is greater than provided value`, async () => {
      const validator = new Validator({ field: 6 }, { field: 'numeric|gt:3' });
      assert(await validator.passes());
    });

    it(`Passes when the number is greater than other field`, async () => {
      const validator = new Validator({ field: 6, other: 3 }, { field: 'numeric|gt:other', other: 'numeric' });
      assert(await validator.passes());
    });

    it(`Fails when the other field is an empty string`, async () => {
      let validator = new Validator({ field: 'abc', other: '' }, { field: 'gt:other' });
      assert(await validator.fails());

      validator = new Validator({ field: '5', other: '' }, { field: 'gt:other' });
      assert(await validator.fails());
    });

    it(`Fails when a string of greater length is compared with a numeric value`, async () => {
      const validator = new Validator({ field: 'abcdef' }, { field: 'string|gt:3' });
      assert(await validator.fails());
    });

    it(`Passes when the string's length is greater than other field`, async () => {
      const validator = new Validator({ field: 'abcdef', other: 'abc' }, { field: 'string|gt:other', other: 'string' });
      assert(await validator.passes());
    });

    it(`Fails when the array's size is equal to provided value`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: 'array|gt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the array's size is equal to other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3], other: [1, 2, 3] }, { field: 'array|gt:other', other: 'array' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is is equal to provided value`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: 'file|gt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is is equal to other field`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, ''), other: new File('', 3 * 1024, '') }, { field: 'file|gt:other', other: 'file' });
      assert(await validator.fails());
    });

    it(`Fails when the number is equal to provided value`, async () => {
      const validator = new Validator({ field: 3 }, { field: 'numeric|gt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the number is equal to other field`, async () => {
      const validator = new Validator({ field: 3, other: 3 }, { field: 'numeric|gt:other', other: 'numeric' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is equal to provided value`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: 'string|gt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is equal to other field`, async () => {
      const validator = new Validator({ field: 'abc', other: 'abc' }, { field: 'string|gt:other', other: 'string' });
      assert(await validator.fails());
    });

    it(`Fails when the array's size is lesser than provided value`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: 'array|gt:6' });
      assert(await validator.fails());
    });

    it(`Fails when the array's size is lesser than other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3], other: [1, 2, 3, 4, 5, 6] }, { field: 'array|gt:other', other: 'array' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is lesser than provided value`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: 'file|gt:6' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is lesser than other field`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, ''), other: new File('', 6 * 1024, '') }, { field: 'file|gt:other', other: 'file' });
      assert(await validator.fails());
    });

    it(`Fails when the number is lesser than provided value`, async () => {
      const validator = new Validator({ field: 3 }, { field: 'numeric|gt:6' });
      assert(await validator.fails());
    });

    it(`Fails when the number is lesser than other field`, async () => {
      const validator = new Validator({ field: 3, other: 6 }, { field: 'numeric|gt:other', other: 'numeric' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is lesser than provided value`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: 'string|gt:6' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is lesser than other field`, async () => {
      const validator = new Validator({ field: 'abc', other: 'abcdef' }, { field: 'string|gt:other', other: 'string' });
      assert(await validator.fails());
    });

    it(`Counts characters outside the Basic Multilingual Plane as one`, async () => {
      const validator = new Validator({ field: 'abc', other: '😀😀' }, { field: 'string|gt:other' });
      assert(await validator.passes());

      validator.setData({ field: '😀😀😀', other: 'abc' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'gte'`, () => {
    it(`Fails when an array of greater size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6] }, { field: 'array|gte:3' });
      assert(await validator.fails());
    });

    it(`Passes when the array's size is greater than other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6], other: [1, 2, 3] }, { field: 'array|gte:other', other: 'array' });
      assert(await validator.passes());
    });

    it(`Fails when a file of greater size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: new File('', 66 * 1024, '') }, { field: 'file|gte:3' });
      assert(await validator.fails());
    });

    it(`Passes when the file's size is greater than other field`, async () => {
      const validator = new Validator({ field: new File('', 66 * 1024, ''), other: new File('', 3 * 1024, '') }, { field: 'file|gte:other', other: 'file' });
      assert(await validator.passes());
    });

    it(`Passes when the number is greater than provided value`, async () => {
      const validator = new Validator({ field: 6 }, { field: 'numeric|gte:3' });
      assert(await validator.passes());
    });

    it(`Passes when the number is greater than other field`, async () => {
      const validator = new Validator({ field: 6, other: 3 }, { field: 'numeric|gte:other', other: 'numeric' });
      assert(await validator.passes());
    });

    it(`Fails when a string of greater length is compared with a numeric value`, async () => {
      const validator = new Validator({ field: 'abcdef' }, { field: 'string|gte:3' });
      assert(await validator.fails());
    });

    it(`Passes when the string's length is greater than other field`, async () => {
      const validator = new Validator({ field: 'abcdef', other: 'abc' }, { field: 'string|gte:other', other: 'string' });
      assert(await validator.passes());
    });

    it(`Fails when an array of equal size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: 'array|gte:3' });
      assert(await validator.fails());
    });

    it(`Passes when the array's size is equal to other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3], other: [1, 2, 3] }, { field: 'array|gte:other', other: 'array' });
      assert(await validator.passes());
    });

    it(`Fails when a file of equal size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: 'file|gte:3' });
      assert(await validator.fails());
    });

    it(`Passes when the file's size is equal to other field`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, ''), other: new File('', 3 * 1024, '') }, { field: 'file|gte:other', other: 'file' });
      assert(await validator.passes());
    });

    it(`Passes when the number is equal to provided value`, async () => {
      const validator = new Validator({ field: 3 }, { field: 'numeric|gte:3' });
      assert(await validator.passes());
    });

    it(`Passes when the number is equal to other field`, async () => {
      const validator = new Validator({ field: 3, other: 3 }, { field: 'numeric|gte:other', other: 'numeric' });
      assert(await validator.passes());
    });

    it(`Fails when a string of equal length is compared with a numeric value`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: 'string|gte:3' });
      assert(await validator.fails());
    });

    it(`Passes when the string's length is equal to other field`, async () => {
      const validator = new Validator({ field: 'abc', other: 'abc' }, { field: 'string|gte:other', other: 'string' });
      assert(await validator.passes());
    });

    it(`Fails when the array's size is lesser than provided value`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: 'array|gte:6' });
      assert(await validator.fails());
    });

    it(`Fails when the array's size is lesser than other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3], other: [1, 2, 3, 4, 5, 6] }, { field: 'array|gte:other', other: 'array' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is lesser than provided value`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: 'file|gte:6' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is lesser than other field`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, ''), other: new File('', 6 * 1024, '') }, { field: 'file|gte:other', other: 'file' });
      assert(await validator.fails());
    });

    it(`Fails when the number is lesser than provided value`, async () => {
      const validator = new Validator({ field: 3 }, { field: 'numeric|gte:6' });
      assert(await validator.fails());
    });

    it(`Fails when the number is lesser than other field`, async () => {
      const validator = new Validator({ field: 3, other: 6 }, { field: 'numeric|gte:other', other: 'numeric' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is lesser than provided value`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: 'string|gte:6' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is lesser than other field`, async () => {
      const validator = new Validator({ field: 'abc', other: 'abcdef' }, { field: 'string|gte:other', other: 'string' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'hex_color'`, () => {
    it(`Passes when the field is a valid color`, async () => {
      const validator = new Validator(
        {
          field_1: '#abc',
          field_2: '#abcd',
          field_3: '#abcabc',
          field_4: '#abcdabcd',
        },
        {
          field_1: 'hex_color',
          field_2: 'hex_color',
          field_3: 'hex_color',
          field_4: 'hex_color',
        },
      );

      assert(await validator.passes());
    });

    it(`Fails when the field is not a valid color`, async () => {
      const validator = new Validator(
        {
          field_1: '#ghi',
          field_2: '#ghij',
          field_3: '#ghighi',
          field_4: '#ghijghij',
          field_5: 'abc',
          field_6: 123,
          field_7: [1, 2, 3],
        },
        {
          field_1: 'hex_color',
          field_2: 'hex_color',
          field_3: 'hex_color',
          field_4: 'hex_color',
          field_5: 'hex_color',
          field_6: 'hex_color',
          field_7: 'hex_color',
        },
      );

      assert(await validator.fails());
    });

    it(`Fails when the color's value is not 3, 4, 6 or 8 digits.`, async () => {
      const validator = new Validator(
        {
          field_1: '#1',
          field_2: '#12',
          field_3: '#12345',
          field_4: '#1234567',
          field_4: '#123456789',
        },
        {
          field_1: 'hex_color',
          field_2: 'hex_color',
          field_3: 'hex_color',
          field_4: 'hex_color',
        },
      );

      assert(await validator.fails());
    });
  });

  describe(`Rule 'image'`, () => {
    const rules = { field: 'image' };

    it(`Passes when the field is an image`, async () => {
      const validator = new Validator({ field: new File('hello.jpg', 5 * 1024, 'image/jpeg') }, rules);
      assert(await validator.passes());

      validator.setData({ field: new File('hello.jpeg', 5 * 1024, 'image/jpeg') }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not an image`, async () => {
      const validator = new Validator({ field: new File('hello.txt', 5 * 1024, 'text/plain') }, rules);
      assert(await validator.fails());
    });

    it(`Passes when the field is an SVG image and the 'allow_svg' flag is set`, async () => {
      const validator = new Validator({ field: new File('hello.svg', 5 * 1024, 'image/svg+xml') }, { field: 'image:allow_svg' });
      assert(await validator.passes());
    });

    it(`Fails when the field is an SVG image and the 'allow_svg' flag is not set`, async () => {
      const validator = new Validator({ field: new File('hello.svg', 5 * 1024, 'image/svg+xml') }, { field: 'image' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'in'`, () => {
    it(`Passes when the field's value is in the list`, async () => {
      const validator = new Validator({ field: 'y' }, { field: 'in:x,y,z' });
      assert(await validator.passes());
    });

    it(`Passes when the field's values are in the list`, async () => {
      const validator = new Validator({ field: ['y', 'z'] }, { field: 'array|in:x,y,z' });
      assert(await validator.passes());
    });

    it(`Passes when the field's value is not a string but matches the list exactly`, async () => {
      const validator = new Validator({ field: 1 }, { field: 'in:1,2,3' });
      assert(await validator.passes());

      validator.setData({ field: true });
      assert(await validator.passes());
    });

    it(`Fails when the field's value is not in the list`, async () => {
      const validator = new Validator({ field: 'a' }, { field: 'in:x,y,z' });
      assert(await validator.fails());
    });

    it(`Fails when the field's values are not in the list`, async () => {
      const validator = new Validator({ field: ['a', 'z'] }, { field: 'array|in:x,y,z' });
      assert(await validator.fails());
    });

    it(`Fails when the field's values contain an array or a plain object`, async () => {
      const validator = new Validator({ field: [['y'], 'z'] }, { field: 'array|in:x,y,z' });
      assert(await validator.fails());

      validator.setData({ field: [{ x: 'y' }, 'z'] });
      assert(await validator.fails());
    });
    it(`Fails when the field's value only matches the list loosely`, async () => {
      const validator = new Validator({ field: 1 }, { field: 'in:01' });
      assert(await validator.fails());

      validator.setProperties({ field: 1.5 }, { field: 'in:1.50' });
      assert(await validator.fails());

      validator.setProperties({ field: [1] }, { field: 'array|in:01' });
      assert(await validator.fails());

      validator.setProperties({ field: '+1' }, { field: 'in:1' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'in_array'`, () => {
    const rules = { field: 'in_array:other.*' };

    it(`Passes when the field is in the other field`, async () => {
      const validator = new Validator({ field: 'y', other: ['x', 'y', 'z'] }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not in the other field`, async () => {
      const validator = new Validator({ field: 'c', other: ['x', 'y', 'z'] }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'integer'`, () => {
    const rules = { field: 'integer' };

    it(`Passes when the field is an integer`, async () => {
      const validator = new Validator({ field: 123 }, rules);
      assert(await validator.passes());

      validator.setData({ field: '123' });
      assert(await validator.passes());
    });

    it(`Fails when the field is a decimal`, async () => {
      const validator = new Validator({ field: 123.45 }, rules);
      assert(await validator.fails());

      validator.setData({ field: '123.45' });
      assert(await validator.fails());
    });

    it(`Fails when the field is not a number`, async () => {
      const validator = new Validator({ field: null }, rules);
      assert(await validator.fails());

      validator.setData({ field: true });
      assert(await validator.fails());

      validator.setData({ field: 'abc' });
      assert(await validator.fails());

      validator.setData({ field: 'abc123' });
      assert(await validator.fails());

      validator.setData({ field: '123abc' });
      assert(await validator.fails());

      validator.setData({ field: [1, 2, 3] });
      assert(await validator.fails());
    });

    it(`Passes when short name is used`, async () => {
      const validator = new Validator({ field: 123 }, { field: 'int' });
      assert(await validator.passes());

      validator.setData({ field: '123' });
      assert(await validator.passes());
    });

    const rules2 = { field: 'integer:strict' };

    it(`Passes when the field is an integer in strict mode`, async () => {
      const validator = new Validator({ field: 123 }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is not an integer in strict mode`, async () => {
      const validator = new Validator({ field: '123' }, rules2);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'ip'`, () => {
    const rules = { field: 'ip' };

    it(`Passes when the field is a valid IP address`, async () => {
      const validator = new Validator({ field: '127.0.0.1' }, rules);
      assert(await validator.passes());

      validator.setData({ field: '2001:db8:3333:4444:CCCC:DDDD:EEEE:FFFF' });
      assert(await validator.passes());
    });

    it(`Fails when the field is an invalid IP address`, async () => {
      const validator = new Validator({ field: '127.x.x.1' }, rules);
      assert(await validator.fails());

      validator.setData({ field: '2001:db8:3333:x:x:DDDD:EEEE:FFFF' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'ipv4'`, () => {
    const rules = { field: 'ipv4' };

    it(`Passes when the field is a valid IPv4 address`, async () => {
      const validator = new Validator({ field: '127.0.0.1' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is an invalid IPv4 address`, async () => {
      const validator = new Validator({ field: '11.22.33' }, rules);
      assert(await validator.fails());

      validator.setData({ field: '256.23.33' });
      assert(await validator.fails());

      validator.setData({ field: 'abc' });
      assert(await validator.fails());

      validator.setData({ field: '2001:db8:3333:4444:CCCC:DDDD:EEEE:FFFF' });
      assert(await validator.fails());
    });

    it(`Fails when the field has empty blocks from consecutive dots`, async () => {
      let validator = new Validator({ field: '1...1' }, rules);
      assert(await validator.fails());

      validator = new Validator({ field: '192..168.1' }, rules);
      assert(await validator.fails());

      validator = new Validator({ field: '...' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field has leading or trailing dots`, async () => {
      let validator = new Validator({ field: '.1.2.3.4' }, rules);
      assert(await validator.fails());

      validator = new Validator({ field: '1.2.3.4.' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'ipv6'`, () => {
    const rules = { field: 'ipv6' };

    it(`Passes when the field is a valid IPv6 address`, async () => {
      const validator = new Validator({ field: '2001:0db8:0000:0000:0000:ff00:0042:8329' }, rules);
      assert(await validator.passes());

      validator.setData({ field: '2001:db8::ff00:42:8329' });
      assert(await validator.passes());

      validator.setData({ field: '::1' });
      assert(await validator.passes());

      validator.setData({ field: '4::' });
      assert(await validator.passes());

      validator.setData({ field: '::' });
      assert(await validator.passes());
    });

    it(`Fails when the field is an invalid IPv6 address`, async () => {
      const validator = new Validator({ field: '196.168.0.1' }, rules);
      assert(await validator.fails());

      validator.setData({ field: 'abc' });
      assert(await validator.fails());

      validator.setData({ field: '1:::2' });
      assert(await validator.fails());

      validator.setData({ field: '2001::3333:4444:CCCC:DDDD::EEEE:FFFF' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'json'`, () => {
    const rules = { field: 'json' };

    it(`Passes when the field is a valid JSON string`, async () => {
      const validator = new Validator({ field: '[1,2,3]' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is an invalid JSON string`, async () => {
      const validator = new Validator({ field: '[1,2,3' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'list'`, () => {
    const rules = { field: 'list' };

    it(`Passes when the field is a list`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not a list`, async () => {
      const validator = new Validator({ field: { a: 1, b: 2, c: 3 } }, rules);
      assert(await validator.fails());

      validator.setData({ field: 123 });
      assert(await validator.fails());

      validator.setData({ field: 'abc' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'lowercase'`, () => {
    const rules = { field: 'lowercase' };

    it(`Passes when the field is fully lowercased`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is partially lowercased`, async () => {
      const validator = new Validator({ field: 'ABc' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field is fully uppercased`, async () => {
      const validator = new Validator({ field: 'ABC' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'lt'`, () => {
    it(`Fails when an array of lesser size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: 'array|lt:6' });
      assert(await validator.fails());
    });

    it(`Passes when the array's size is lesser than other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3], other: [1, 2, 3, 4, 5, 6] }, { field: 'array|lt:other', other: 'array' });
      assert(await validator.passes());
    });

    it(`Fails when a file of lesser size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: 'file|lt:6' });
      assert(await validator.fails());
    });

    it(`Passes when the file's size is lesser than other field`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, ''), other: new File('', 6 * 1024, '') }, { field: 'file|lt:other', other: 'file' });
      assert(await validator.passes());
    });

    it(`Passes when the number is lesser than provided value`, async () => {
      const validator = new Validator({ field: 3 }, { field: 'numeric|lt:6' });
      assert(await validator.passes());
    });

    it(`Passes when the number is lesser than other field`, async () => {
      const validator = new Validator({ field: 3, other: 6 }, { field: 'numeric|lt:other', other: 'numeric' });
      assert(await validator.passes());
    });

    it(`Fails when a string of lesser length is compared with a numeric value`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: 'string|lt:6' });
      assert(await validator.fails());
    });

    it(`Passes when the string's length is lesser than other field`, async () => {
      const validator = new Validator({ field: 'abc', other: 'abcdef' }, { field: 'string|lt:other', other: 'string' });
      assert(await validator.passes());
    });

    it(`Fails when the array's size is equal to provided value`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: 'array|lt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the array's size is equal to other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3], other: [1, 2, 3] }, { field: 'array|lt:other', other: 'array' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is equal to provided value`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: 'file|lt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is equal to other field`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, ''), other: new File('', 3 * 1024, '') }, { field: 'file|lt:other', other: 'file' });
      assert(await validator.fails());
    });

    it(`Fails when the number is equal to provided value`, async () => {
      const validator = new Validator({ field: 3 }, { field: 'numeric|lt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the number is equal to other field`, async () => {
      const validator = new Validator({ field: 3, other: 3 }, { field: 'numeric|lt:other', other: 'numeric' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is equal to provided value`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: 'string|lt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is equal to other field`, async () => {
      const validator = new Validator({ field: 'abc', other: 'abc' }, { field: 'string|lt:other', other: 'string' });
      assert(await validator.fails());
    });

    it(`Fails when the array's size is greater than provided value`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6] }, { field: 'array|lt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the array's size is greater than other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6], other: [1, 2, 3] }, { field: 'array|lt:other', other: 'array' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is greater than provided value`, async () => {
      const validator = new Validator({ field: new File('', 6 * 1024, '') }, { field: 'file|lt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is greater than other field`, async () => {
      const validator = new Validator({ field: new File('', 6 * 1024, ''), other: new File('', 6 * 1024, '') }, { field: 'file|lt:other', other: 'file' });
      assert(await validator.fails());
    });

    it(`Fails when the number is greater than provided value`, async () => {
      const validator = new Validator({ field: 6 }, { field: 'numeric|lt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the number is greater than other field`, async () => {
      const validator = new Validator({ field: 6, other: 3 }, { field: 'numeric|lt:other', other: 'numeric' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is greater than provided value`, async () => {
      const validator = new Validator({ field: 'abcdef' }, { field: 'string|lt:3' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is greater than other field`, async () => {
      const validator = new Validator({ field: 'abcdef', other: 'abc' }, { field: 'string|lt:other', other: 'string' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'lte'`, () => {
    it(`Fails when an array of lesser size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: 'array|lte:6' });
      assert(await validator.fails());
    });

    it(`Passes when the array's size is lesser than other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3], other: [1, 2, 3, 4, 5, 6] }, { field: 'array|lte:other', other: 'array' });
      assert(await validator.passes());
    });

    it(`Fails when a file of lesser size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: 'file|lte:6' });
      assert(await validator.fails());
    });

    it(`Passes when the file's size is lesser than other field`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, ''), other: new File('', 6 * 1024, '') }, { field: 'file|lte:other', other: 'file' });
      assert(await validator.passes());
    });

    it(`Passes when the number is lesser than provided value`, async () => {
      const validator = new Validator({ field: 3 }, { field: 'numeric|lte:6' });
      assert(await validator.passes());
    });

    it(`Passes when the number is lesser than other field`, async () => {
      const validator = new Validator({ field: 3, other: 6 }, { field: 'numeric|lte:other', other: 'numeric' });
      assert(await validator.passes());
    });

    it(`Fails when a string of lesser length is compared with a numeric value`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: 'string|lte:6' });
      assert(await validator.fails());
    });

    it(`Passes when the string's length is lesser than other field`, async () => {
      const validator = new Validator({ field: 'abc', other: 'abcdef' }, { field: 'string|lte:other', other: 'string' });
      assert(await validator.passes());
    });

    it(`Fails when an array of equal size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: 'array|lte:3' });
      assert(await validator.fails());
    });

    it(`Passes when the array's size is equal to other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3], other: [1, 2, 3] }, { field: 'array|lte:other', other: 'array' });
      assert(await validator.passes());
    });

    it(`Fails when a file of equal size is compared with a numeric value`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: 'file|lte:3' });
      assert(await validator.fails());
    });

    it(`Passes when the file's size is equal to other field`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, ''), other: new File('', 3 * 1024, '') }, { field: 'file|lte:other', other: 'file' });
      assert(await validator.passes());
    });

    it(`Passes when the number is equal to provided value`, async () => {
      const validator = new Validator({ field: 3 }, { field: 'numeric|lte:3' });
      assert(await validator.passes());
    });

    it(`Passes when the number is equal to other field`, async () => {
      const validator = new Validator({ field: 3, other: 3 }, { field: 'numeric|lte:other', other: 'numeric' });
      assert(await validator.passes());
    });

    it(`Fails when a string of equal length is compared with a numeric value`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: 'string|lte:3' });
      assert(await validator.fails());
    });

    it(`Passes when the string's length is equal to other field`, async () => {
      const validator = new Validator({ field: 'abc', other: 'abc' }, { field: 'string|lte:other', other: 'string' });
      assert(await validator.passes());
    });

    it(`Fails when the array's size is greater than provided value`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6] }, { field: 'array|lte:3' });
      assert(await validator.fails());
    });

    it(`Fails when the array's size is greater than other field`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6], other: [1, 2, 3] }, { field: 'array|lte:other', other: 'array' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is greater than provided value`, async () => {
      const validator = new Validator({ field: new File('', 6 * 1024, '') }, { field: 'file|lte:3' });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is greater than other field`, async () => {
      const validator = new Validator({ field: new File('', 6 * 1024, ''), other: new File('', 3 * 1024, '') }, { field: 'file|lte:other', other: 'file' });
      assert(await validator.fails());
    });

    it(`Fails when the number is greater than provided value`, async () => {
      const validator = new Validator({ field: 6 }, { field: 'numeric|lte:3' });
      assert(await validator.fails());
    });

    it(`Fails when the number is greater than other field`, async () => {
      const validator = new Validator({ field: 6, other: 3 }, { field: 'numeric|lte:other', other: 'numeric' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is greater than provided value`, async () => {
      const validator = new Validator({ field: 'abcdef' }, { field: 'string|lte:3' });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is greater than other field`, async () => {
      const validator = new Validator({ field: 'abcdef', other: 'abc' }, { field: 'string|lte:other', other: 'string' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'mac_address'`, () => {
    const rules = { field: 'mac_address' };

    it(`Passes when the field contains a valid MAC address`, async () => {
      const validator = new Validator({ field: '01-23-45-67-89-AB' }, rules);
      assert(await validator.passes());

      validator.setData({ field: '01:23:45:67:89:AB' });
      assert(await validator.passes());

      validator.setData({ field: '0123.4567.89AB' });
      assert(await validator.passes());
    });

    it(`Fails when the field contains an invalid MAC address`, async () => {
      const validator = new Validator({ field: 'X1-23-45-67-89-AB' }, rules);
      assert(await validator.fails());

      validator.setData({ field: '01:23:45:67:89' });
      assert(await validator.fails());

      validator.setData({ field: '0123.4567.89AB.1337' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'max'`, () => {
    const max = 5;

    it(`Passes when the array's size is lesser than ${max}`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: `array|max:${max}` });
      assert(await validator.passes());
    });

    it(`Passes when the array's size is equal to ${max}`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5] }, { field: `array|max:${max}` });
      assert(await validator.passes());
    });

    it(`Fails when the array's size is greater than ${max}`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6] }, { field: `array|max:${max}` });
      assert(await validator.fails());
    });

    it(`Passes when the file's size is lesser than ${max}`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: `file|max:${max}` });
      assert(await validator.passes());
    });

    it(`Passes when the file's size is equal to ${max}`, async () => {
      const validator = new Validator({ field: new File('', 5 * 1024, '') }, { field: `file|max:${max}` });
      assert(await validator.passes());
    });

    it(`Fails when the file's size is greater than ${max}`, async () => {
      const validator = new Validator({ field: new File('', 6 * 1024, '') }, { field: `file|max:${max}` });
      assert(await validator.fails());
    });

    it(`Passes when the number is lesser than ${max}`, async () => {
      const validator = new Validator({ field: 4 }, { field: `numeric|max:${max}` });
      assert(await validator.passes());
    });

    it(`Passes when the number is equal to ${max}`, async () => {
      const validator = new Validator({ field: 5 }, { field: `numeric|max:${max}` });
      assert(await validator.passes());
    });

    it(`Fails when the number is greater than ${max}`, async () => {
      const validator = new Validator({ field: 9 }, { field: `numeric|max:${max}` });
      assert(await validator.fails());
    });

    it(`Passes when the string's length is lesser than ${max}`, async () => {
      const validator = new Validator({ field: 'abcd' }, { field: `string|max:${max}` });
      assert(await validator.passes());
    });

    it(`Passes when the string's length is equal to ${max}`, async () => {
      const validator = new Validator({ field: 'abcde' }, { field: `string|max:${max}` });
      assert(await validator.passes());
    });

    it(`Fails when the string's length is greater than ${max}`, async () => {
      const validator = new Validator({ field: 'abcdefg' }, { field: `string|max:${max}` });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'max_digits'`, () => {
    const rules = { field: 'max_digits:3' };

    it(`Passes when the field has 3 digits`, async () => {
      const validator = new Validator({ field: '123' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field has less than 3 digits`, async () => {
      const validator = new Validator({ field: '12' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field has more than 3 digits`, async () => {
      const validator = new Validator({ field: '1234' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'mimes'`, () => {
    const rules = { field: 'mimes:jpg,png' };

    it(`Passes when the field has a valid extension`, async () => {
      const validator = new Validator({ field: new File('hello.jpg', 5 * 1024, 'image/jpeg') }, rules);
      assert(await validator.passes());

      validator.setData({ field: new File('hello.png', 5 * 1024, 'image/png') });
      assert(await validator.passes());
    });

    it(`Fails when the field has an invalid extension`, async () => {
      const validator = new Validator({ field: new File('hello.doc', 5 * 1024, 'application/msword') }, rules);
      assert(await validator.fails());

      validator.setData({ field: new File('hello.txt', 5 * 1024, 'text/plain') });
      assert(await validator.fails());
    });

    it(`Passes when the rule's parameter for JPEG file is defined as 'jpg' or 'jpeg'`, async () => {
      const validator = new Validator({ field: new File('hello.jpeg', 5 * 1024, 'image/jpeg') }, { field: 'mimes:jpg' });
      assert(await validator.passes());

      validator.setProperties({ field: new File('hello.jpg', 5 * 1024, 'image/jpeg') }, { field: 'mimes:jpeg' });
      assert(await validator.passes());
    });
  });

  describe(`Rule 'mimetypes'`, () => {
    const rules = { field: 'mimetypes:image/jpeg,image/png' };

    it(`Passes when the field has a valid type`, async () => {
      const validator = new Validator({ field: new File('hello.jpg', 5 * 1024, 'image/jpeg') }, rules);
      assert(await validator.passes());

      validator.setData({ field: new File('hello.png', 5 * 1024, 'image/png') });
      assert(await validator.passes());
    });

    it(`Fails when the field has an invalid type`, async () => {
      const validator = new Validator({ field: new File('hello.doc', 5 * 1024, 'application/msword') }, rules);
      assert(await validator.fails());

      validator.setData({ field: new File('hello.txt', 5 * 1024, 'text/plain') });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'min'`, () => {
    const min = 5;

    it(`Passes when the array's size is greater than ${min}`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6] }, { field: `array|min:${min}` });
      assert(await validator.passes());
    });

    it(`Passes when the array's size is equal to ${min}`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5] }, { field: `array|min:${min}` });
      assert(await validator.passes());
    });

    it(`Fails when the array's size is lesser than ${min}`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: `array|min:${min}` });
      assert(await validator.fails());
    });

    it(`Passes when the file's size is greater than ${min}`, async () => {
      const validator = new Validator({ field: new File('', 6 * 1024, '') }, { field: `file|min:${min}` });
      assert(await validator.passes());
    });

    it(`Passes when the file's size is equal to ${min}`, async () => {
      const validator = new Validator({ field: new File('', 5 * 1024, '') }, { field: `file|min:${min}` });
      assert(await validator.passes());
    });

    it(`Fails when the file's size is lesser than ${min}`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: `file|min:${min}` });
      assert(await validator.fails());
    });

    it(`Passes when the number is greater than ${min}`, async () => {
      const validator = new Validator({ field: 9 }, { field: `numeric|min:${min}` });
      assert(await validator.passes());
    });

    it(`Passes when the number is equal to ${min}`, async () => {
      const validator = new Validator({ field: 5 }, { field: `numeric|min:${min}` });
      assert(await validator.passes());
    });

    it(`Fails when the number is lesser than ${min}`, async () => {
      const validator = new Validator({ field: 4 }, { field: `numeric|min:${min}` });
      assert(await validator.fails());
    });

    it(`Passes when the string's length is greater than ${min}`, async () => {
      const validator = new Validator({ field: 'abcdefg' }, { field: `string|min:${min}` });
      assert(await validator.passes());
    });

    it(`Passes when the string's length is equal to ${min}`, async () => {
      const validator = new Validator({ field: 'abcde' }, { field: `string|min:${min}` });
      assert(await validator.passes());
    });

    it(`Fails when the string's length is lesser than ${min}`, async () => {
      const validator = new Validator({ field: 'abcd' }, { field: `string|min:${min}` });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'min_digits'`, () => {
    const rules = { field: 'min_digits:3' };

    it(`Passes when the field has 3 digits`, async () => {
      const validator = new Validator({ field: '123' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field has more than 3 digits`, async () => {
      const validator = new Validator({ field: '1234' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field has less than 3 digits`, async () => {
      const validator = new Validator({ field: '12' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'missing'`, () => {
    const rules = { field: 'missing' };

    it(`Passes when the field is not present`, async () => {
      const validator = new Validator({}, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty or null`, async () => {
      const validator = new Validator({ field: '' }, rules);
      assert(await validator.fails());

      validator.setData({ field: null });
      assert(await validator.fails());
    });

    it(`Fails when the field is filled`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'missing_if'`, () => {
    const rules = { field: 'missing_if:other,foo,bar' };

    it(`Passes when the field is present and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ field: '', other: 'bob' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is present and the other field's value is equal to the first value`, async () => {
      const validator = new Validator({ field: '', other: 'foo' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field is present and the other field's value is equal to the second value`, async () => {
      const validator = new Validator({ field: '', other: 'bar' }, rules);
      assert(await validator.fails());
    });

    const rules2 = { field: ['missing_if:other1,foo,bar', 'missing_if:other2,win,amp'] };

    it(`Passes when the field is present and other fields' value are not equal to provided values`, async () => {
      const validator = new Validator({ field: '', other1: 'baz', other2: 'rar' }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is present and other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ field: '', other1: 'foo', other2: 'win' }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is present and any other fields' value is equal to provided value`, async () => {
      const validator = new Validator({ field: '', other1: 'foo', other2: 'rar' }, rules2);
      assert(await validator.fails());

      validator.setData({ field: '', other1: 'baz', other2: 'win' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'missing_unless'`, () => {
    const rules = { field: 'missing_unless:other,foo,bar' };

    it(`Passes when the field is not present and the other field's value is equal to any value`, async () => {
      const validator = new Validator({ other: 'foo' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is present and the other field's value is equal to the first value`, async () => {
      const validator = new Validator({ field: '', other: 'foo' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is present and the other field's value is equal to the second value`, async () => {
      const validator = new Validator({ field: '', other: 'bar' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is present and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ field: '', other: 'bob' }, rules);
      assert(await validator.fails());
    });

    const rules2 = { field: ['missing_unless:other1,foo,bar', 'missing_unless:other2,win,amp'] };

    it(`Passes when the field is present and other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ field: '', other1: 'foo', other2: 'win' }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is present and other fields' value are not equal to provided values`, async () => {
      const validator = new Validator({ field: '', other1: 'baz', other2: 'rar' }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is present and any other fields' value is not equal to provided value`, async () => {
      const validator = new Validator({ field: '', other1: 'foo', other2: 'rar' }, rules2);
      assert(await validator.fails());

      validator.setData({ field: '', other1: 'baz', other2: 'win' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'missing_with'`, () => {
    const rules = { field: 'missing_with:foo,bar' };

    it(`Passes when the field is present and no other fields are present`, async () => {
      const validator = new Validator({ field: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is not present and no other fields present`, async () => {
      const validator = new Validator({ foo: '' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field and the first field are present`, async () => {
      const validator = new Validator({ field: '', foo: '' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field and the second field are present`, async () => {
      const validator = new Validator({ field: '', bar: '' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'missing_with_all'`, () => {
    const rules = { field: 'missing_with_all:foo,bar' };

    it(`Passes when the field is present and all other fields are not present`, async () => {
      const validator = new Validator({ field: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is not present and all other fields are present`, async () => {
      const validator = new Validator({ foo: '', bar: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is present and any other field is present`, async () => {
      const validator = new Validator({ field: '', foo: '' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is present and all other fields are present`, async () => {
      const validator = new Validator({ field: '', foo: '', bar: '' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'multiple_of'`, () => {
    it(`Passes when the field is multiple of provided value`, async () => {
      const validator = new Validator({ field: 16 }, { field: 'multiple_of:4' });
      assert(await validator.passes());

      validator.setProperties({ field: 66 }, { field: 'multiple_of:11' });
      assert(await validator.passes());
    });

    it(`Fails when the field is not multiple of provided value`, async () => {
      const validator = new Validator({ field: 21 }, { field: 'multiple_of:4' });
      assert(await validator.fails());

      validator.setProperties({ field: 58 }, { field: 'multiple_of:11' });
      assert(await validator.fails());
    });

    it(`Passes when decimal value is multiple of decimal parameter`, async () => {
      const validator = new Validator({ field: 0.3 }, { field: 'multiple_of:0.1' });
      assert(await validator.passes());

      validator.setProperties({ field: 5 }, { field: 'multiple_of:2.5' });
      assert(await validator.passes());
    });

    it(`Fails when decimal value is not multiple of decimal parameter`, async () => {
      const validator = new Validator({ field: 0.75 }, { field: 'multiple_of:0.5' });
      assert(await validator.fails());
    });

    it(`Uses exact decimal arithmetic`, async () => {
      const validator = new Validator({ field: '9007199254740993' }, { field: 'multiple_of:3' });
      assert(await validator.passes());

      validator.setProperties({ field: '123456789012345678901234567890' }, { field: 'multiple_of:10' });
      assert(await validator.passes());

      validator.setProperties({ field: '1e1000' }, { field: 'multiple_of:2' });
      assert(await validator.passes());

      validator.setProperties({ field: '1e-400' }, { field: 'multiple_of:1e-401' });
      assert(await validator.passes());

      validator.setProperties({ field: '2.5E-1' }, { field: 'multiple_of:0.05' });
      assert(await validator.passes());

      validator.setProperties({ field: '1e-1000' }, { field: 'multiple_of:2' });
      assert(await validator.fails());

      validator.setProperties({ field: '10.5' }, { field: 'multiple_of:0.2' });
      assert(await validator.fails());
    });

    it(`Fails when the scientific notation exponent is outside of allowed range`, async () => {
      for (const field of ['1e-100000000', '1E+100000000', '1e1001', '-1e-1001']) {
        const validator = new Validator({ field }, { field: 'multiple_of:2' });
        assert(await validator.fails(), field);
      }
    });
  });

  describe(`Scientific notation exponent limit`, () => {
    const rules = ['min:1', 'max:5', 'size:2', 'between:1,5', 'gt:1', 'gte:2', 'lt:5', 'lte:2', 'gt:other', 'gte:other', 'lt:other', 'lte:other'];

    it(`Fails numeric rules when the exponent is outside of allowed range`, async () => {
      for (const field of ['1e-100000000', '1E+100000000', '1e1001', '1e-1001', '-1e1001']) {
        for (const rule of rules) {
          const validator = new Validator({ field, other: '2' }, { field: `numeric|${rule}` });
          assert(await validator.fails(), `${field} ${rule}`);
        }
      }
    });

    it(`Fails field comparisons when the other field's exponent is outside of allowed range`, async () => {
      for (const other of ['1e-100000000', '1E+100000000', '1e1001', '1e-1001']) {
        for (const rule of ['gt:other', 'gte:other', 'lt:other', 'lte:other']) {
          const validator = new Validator({ field: '2', other }, { field: `numeric|${rule}` });
          assert(await validator.fails(), `${other} ${rule}`);
        }
      }
    });

    it(`Allows exponents up to 1000`, async () => {
      let validator = new Validator({ field: '1e1000', other: '2' }, { field: 'numeric|min:1|gt:1|gt:other' });
      assert(await validator.passes());

      validator = new Validator({ field: '1e-1000', other: '2' }, { field: 'numeric|max:5|lt:5|lt:other' });
      assert(await validator.passes());
    });
  });

  describe(`Rule 'not_in'`, () => {
    it(`Passes when the field's value is not in the list`, async () => {
      const validator = new Validator({ field: 'a' }, { field: 'not_in:x,y,z' });
      assert(await validator.passes());
    });

    it(`Passes when the field's values are not in the list`, async () => {
      const validator = new Validator({ field: ['j', 'k'] }, { field: 'array|not_in:x,y,z' });
      assert(await validator.passes());
    });

    it(`Fails when the field's value is in the list`, async () => {
      const validator = new Validator({ field: 'z' }, { field: 'not_in:x,y,z' });
      assert(await validator.fails());
    });

    it(`Fails when the field's values are in the list`, async () => {
      const validator = new Validator({ field: ['x', 'z'] }, { field: 'array|not_in:x,y,z' });
      assert(await validator.fails());
    });

    it(`Fails when the field's value is numerically equal to a listed value`, async () => {
      const cases = [
        ['not_in:1', '1'],
        ['not_in:1', 1],
        ['not_in:1', true],
        ['not_in:1', '+1'],
        ['not_in:1', '01'],
        ['not_in:1', '1.0'],
        ['not_in:1', '1e0'],
        ['not_in:1', ' 1'],
        ['not_in:1', '1\n'],
        ['not_in:1', '1.'],
        ['not_in:1,2', '+2'],
        ['integer|not_in:0', '-0'],
        ['numeric|not_in:1.5', '1.50'],
        ['not_in:.5', '0.5'],
        ['not_in:0.1', '0.1000000000000000000001'],
        ['not_in:9223372036854775807', '9223372036854775807.0'],
        ['not_in:100000000000000000000', '1e20'],
      ];

      for (const [rule, field] of cases) {
        const validator = new Validator({ field }, { field: rule });
        assert(await validator.fails(), `${rule} ${JSON.stringify(field)}`);
      }
    });

    it(`Passes when the field's value is not numerically equal to a listed value`, async () => {
      const cases = [
        ['not_in:1', '2'],
        ['not_in:1', '11'],
        ['not_in:1', '1a'],
        ['not_in:1', '0x1'],
        ['not_in:1', '1.01'],
        ['not_in:1', ''],
        ['not_in:1', null],
        ['not_in:abc', 'ABC'],
        ['not_in:0', 'abc'],
        ['not_in:0e1', '0e2-'],
        ['integer|not_in:9007199254740992', '9007199254740993'],
        ['not_in:9223372036854775807', '9223372036854775808'],
        ['not_in:99999999999999999999', '99999999999999999998'],
        ['not_in:99999999999999999999', '99999999999999999999.0'],
        ['not_in:1e400', '2e400'],
      ];

      for (const [rule, field] of cases) {
        const validator = new Validator({ field }, { field: rule });
        assert(await validator.passes(), `${rule} ${JSON.stringify(field)}`);
      }
    });

    it(`Fails when any element of an array is in the list`, async () => {
      const validator = new Validator({ field: ['user', 'admin'] }, { field: 'array|not_in:admin' });
      assert(await validator.fails());

      validator.setData({ field: ['2', '+1'] });
      validator.setRules({ field: 'array|not_in:1' });
      assert(await validator.fails());

      validator.setData({ field: ['admin'] });
      validator.setRules({ field: 'not_in:admin' });
      assert(await validator.fails());

      validator.setData({ field: { a: 'user', b: 'admin' } });
      assert(await validator.fails());
    });

    it(`Passes for empty arrays and nested arrays`, async () => {
      const validator = new Validator({ field: [] }, { field: 'array|not_in:admin' });
      assert(await validator.passes());

      validator.setData({ field: [['admin']] });
      assert(await validator.passes());
    });
  });

  describe(`Rule 'not_regex'`, () => {
    it(`Passes when the field does not contain alphabets`, async () => {
      const validator = new Validator({ field: '!123' }, { field: 'not_regex:/^[a-z]+$/i' });
      assert(await validator.passes());
    });

    it(`Passes when the field does not contain numbers`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: 'not_regex:/^[0-9]+$/' });
      assert(await validator.passes());
    });

    it(`Passes when the field does not contain symbols`, async () => {
      const validator = new Validator({ field: 'abc123' }, { field: 'not_regex:/^[^a-z0-9]+$/i' });
      assert(await validator.passes());
    });
  });

  describe(`Rule 'nullable'`, () => {
    const rules = { field: 'nullable|integer' };

    it(`Passes when the field is null`, async () => {
      const validator = new Validator({ field: null }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is not null and is an integer`, async () => {
      const validator = new Validator({ field: 123 }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not null and is not an integer`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'numeric'`, () => {
    const rules = { field: 'numeric' };

    it(`Passes when the field is a number`, async () => {
      const validator = new Validator({ field: 123 }, rules);
      assert(await validator.passes());

      validator.setData({ field: '123.45' });
      assert(await validator.passes());
    });

    it(`Fails when the field is not a number`, async () => {
      const validator = new Validator({ field: null }, rules);
      assert(await validator.fails());

      validator.setData({ field: true });
      assert(await validator.fails());

      validator.setData({ field: 'abc' });
      assert(await validator.fails());

      validator.setData({ field: [1, 2, 3] });
      assert(await validator.fails());
    });

    const rules2 = { field: 'numeric:strict' };

    it(`Passes when the field is a number in strict mode`, async () => {
      const validator = new Validator({ field: 123 }, rules2);
      assert(await validator.passes());

      validator.setData({ field: 123.45 });
      assert(await validator.passes());
    });

    it(`Fails when the field is not a number in strict mode`, async () => {
      const validator = new Validator({ field: '123' }, rules2);
      assert(await validator.fails());

      validator.setData({ field: '123.45' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'present'`, () => {
    const rules = { field: 'present' };

    it(`Passes when the field is present`, async () => {
      const validator = new Validator({ field: '' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not present`, async () => {
      const validator = new Validator({}, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'present_if'`, () => {
    const rules = { field: 'present_if:other,foo,bar' };

    it(`Passes when the field is present and the other field's value is equal to the first value`, async () => {
      const validator = new Validator({ field: '', other: 'foo' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is present and the other field's value is equal to the second value`, async () => {
      const validator = new Validator({ field: '', other: 'bar' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is not present and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ other: 'bob' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is present and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ field: '', other: 'bob' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not present and the other field's value is equal to any value`, async () => {
      const validator = new Validator({ other: 'foo' }, rules);
      assert(await validator.fails());
    });

    const rules2 = { field: ['present_if:other1,foo,bar', 'present_if:other2,win,amp'] };

    it(`Passes when the field is not present and other fields' value are not equal to provided values`, async () => {
      const validator = new Validator({ other1: 'baz', other2: 'rar' }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is not present and other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ other1: 'foo', other2: 'win' }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is not present and any other fields' value is equal to provided value`, async () => {
      const validator = new Validator({ other1: 'foo', other2: 'rar' }, rules2);
      assert(await validator.fails());

      validator.setData({ other1: 'baz', other2: 'win' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'present_unless'`, () => {
    const rules = { field: 'present_unless:other,foo,bar' };

    it(`Passes when the field is not present and the other field's value is equal to the first value`, async () => {
      const validator = new Validator({ other: 'foo' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is not present and the other field's value is equal to the second value`, async () => {
      const validator = new Validator({ other: 'bar' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is present and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ field: '', other: 'bob' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not present and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ other: 'bob' }, rules);
      assert(await validator.fails());
    });

    const rules2 = { field: ['present_unless:other1,foo,bar', 'present_unless:other2,win,amp'] };

    it(`Passes when the field is not present and other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ other1: 'foo', other2: 'win' }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is not present and other fields' value are not equal to provided values`, async () => {
      const validator = new Validator({ other1: 'baz', other2: 'rar' }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is not present and any other fields' value is not equal to provided value`, async () => {
      const validator = new Validator({ other1: 'foo', other2: 'rar' }, rules2);
      assert(await validator.fails());

      validator.setData({ other1: 'baz', other2: 'win' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'present_with'`, () => {
    const rules = { field: 'present_with:foo,bar' };

    it(`Passes when the field is present and the first other field is present`, async () => {
      const validator = new Validator({ field: '', foo: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is present and the second other field is present`, async () => {
      const validator = new Validator({ field: '', bar: 123 }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is present and all other fields are not present`, async () => {
      const validator = new Validator({ field: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is not present and all other fields are not present`, async () => {
      const validator = new Validator({}, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not present and the first other field is present`, async () => {
      const validator = new Validator({ foo: 'abc' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field is not present and the second other field is present`, async () => {
      const validator = new Validator({ bar: 123 }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'present_with_all'`, () => {
    const rules = { field: 'present_with_all:foo,bar' };

    it(`Passes when the field is present and all other fields are present`, async () => {
      const validator = new Validator({ field: '', foo: 'abc', bar: 123 }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is present and any other field is present`, async () => {
      const validator = new Validator({ field: '', foo: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is not present and all other fields are not present`, async () => {
      const validator = new Validator({}, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is not present and any other field is not present`, async () => {
      const validator = new Validator({ foo: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not present and all other fields are present`, async () => {
      const validator = new Validator({ foo: 'abc', bar: 123 }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'prohibited'`, () => {
    const rules = { field: 'prohibited' };

    it(`Passes when the field is not present`, async () => {
      const validator = new Validator({}, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is empty`, async () => {
      const validator = new Validator({ field: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is null`, async () => {
      const validator = new Validator({ field: null }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the array's size is 0`, async () => {
      const validator = new Validator({ field: [] }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is filled`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'prohibited_if'`, () => {
    const rules = { field: 'prohibited_if:other,foo,bar' };

    it(`Passes when the field is filled and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ field: 'abc', other: 'bob' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is filled and the other field's value is equal to the first value`, async () => {
      const validator = new Validator({ field: 'abc', other: 'foo' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field is filled and the other field's value is equal to the second value`, async () => {
      const validator = new Validator({ field: 'abc', other: 'bar' }, rules);
      assert(await validator.fails());
    });

    const rules2 = { field: ['prohibited_if:other1,foo,bar', 'prohibited_if:other2,win,amp'] };

    it(`Passes when the field is filled and other fields' value are not equal to provided values`, async () => {
      const validator = new Validator({ field: 'abc', other1: 'baz', other2: 'rar' }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is filled and other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ field: 'abc', other1: 'foo', other2: 'win' }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is filled and any other fields' value is equal to provided value`, async () => {
      const validator = new Validator({ field: 'abc', other1: 'foo', other2: 'rar' }, rules2);
      assert(await validator.fails());

      validator.setData({ field: 'abc', other1: 'baz', other2: 'win' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'prohibited_unless'`, () => {
    const rules = { field: 'prohibited_unless:other,foo,bar' };

    it(`Passes when the field is filled and the other field's value is equal to the first value`, async () => {
      const validator = new Validator({ field: 'abc', other: 'foo' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and the other field's value is equal to the second value`, async () => {
      const validator = new Validator({ field: 'abc', other: 'bar' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is empty and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ field: '', other: 'foo' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is filled and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ field: 'abc', other: 'bob' }, rules);
      assert(await validator.fails());
    });

    const rules2 = { field: ['prohibited_unless:other1,foo,bar', 'prohibited_unless:other2,win,amp'] };

    it(`Passes when the field is filled and other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ field: 'abc', other1: 'foo', other2: 'win' }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is filled and other fields' value are not equal to provided values`, async () => {
      const validator = new Validator({ field: 'abc', other1: 'baz', other2: 'rar' }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is filled and any other fields' value is not equal to provided value`, async () => {
      const validator = new Validator({ field: 'abc', other1: 'foo', other2: 'rar' }, rules2);
      assert(await validator.fails());

      validator.setData({ field: 'abc', other1: 'baz', other2: 'win' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'prohibits'`, () => {
    const rules = { field: 'prohibits:foo,bar' };

    it(`Passes when the field is filled and all other fields are empty or null`, async () => {
      const validator = new Validator({ field: 'abc', foo: '', bar: null }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is empty and all other fields are filled`, async () => {
      const validator = new Validator({ field: '', foo: 'abc', bar: 123 }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is filled and all other fields are filled`, async () => {
      const validator = new Validator({ field: 'abc', foo: 'abc', bar: 123 }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field is filled and any other field is filled`, async () => {
      const validator = new Validator({ field: 'abc', foo: 'abc', bar: null }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'regex'`, () => {
    it(`Passes when the field contains alphabets`, async () => {
      const validator = new Validator({ field: 'abc' }, { field: 'regex:/^[a-z]+$/i' });
      assert(await validator.passes());
    });

    it(`Passes when the field contains numbers`, async () => {
      const validator = new Validator({ field: '123' }, { field: 'regex:/^[0-9]+$/' });
      assert(await validator.passes());
    });

    it(`Passes when the field contains symbols`, async () => {
      const validator = new Validator({ field: '!@#' }, { field: 'regex:/^[^a-z0-9]+$/i' });
      assert(await validator.passes());
    });
  });

  describe(`Rule 'required'`, () => {
    const rules = { field: 'required' };

    it(`Passes when the field is filled`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not present, empty or null`, async () => {
      const validator = new Validator({}, rules);
      assert(await validator.fails());

      validator.setData({ field: '' });
      assert(await validator.fails());

      validator.setData({ field: null });
      assert(await validator.fails());
    });

    it(`Fails when the array's size is 0`, async () => {
      const validator = new Validator({ field: [] }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the file's size is 0`, async () => {
      const validator = new Validator({ field: new File('', 0, '') }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'required_array_keys'`, () => {
    const rules = { field: 'required_array_keys:x,y,z' };

    it(`Passes when all required keys are present`, async () => {
      const validator = new Validator({ field: { x: 1, y: 2, z: 3 } }, rules);
      assert(await validator.passes());
    });

    it(`Passes when all required keys are present, along with undeclared keys`, async () => {
      const validator = new Validator({ field: { w: 0, x: 1, y: 2, z: 3 } }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the any required key is missing`, async () => {
      const validator = new Validator({ field: { x: 1, y: 2 } }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'required_if'`, () => {
    const rules = { field: 'required_if:other,foo,bar' };

    it(`Passes when the field is filled and the other field's value is equal to the first value`, async () => {
      const validator = new Validator({ field: 'abc', other: 'foo' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and the other field's value is equal to the second value`, async () => {
      const validator = new Validator({ field: 'abc', other: 'bar' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ field: 'abc', other: 'bob' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and the other field's value is equal to any value`, async () => {
      const validator = new Validator({ field: '', other: 'bar' }, rules);
      assert(await validator.fails());
    });

    const rules2 = { field: ['required_if:other1,foo,bar', 'required_if:other2,win,amp'] };

    it(`Passes when the field is empty and other fields' value are not equal to provided values`, async () => {
      const validator = new Validator({ field: '', other1: 'baz', other2: 'rar' }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ field: '', other1: 'foo', other2: 'win' }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is empty and any other fields' value is equal to provided value`, async () => {
      const validator = new Validator({ field: '', other1: 'foo', other2: 'rar' }, rules2);
      assert(await validator.fails());

      validator.setData({ field: '', other1: 'baz', other2: 'win' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'required_if_accepted'`, () => {
    const rules = { field: 'required_if_accepted:foo' };

    it(`Passes when the field is filled and the other field is accepted`, async () => {
      const validator = new Validator({ field: 'abc', foo: true }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and the other field is declined`, async () => {
      const validator = new Validator({ field: 'abc', foo: false }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is empty and the other field is declined`, async () => {
      const validator = new Validator({ field: '', foo: false }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and the other field is accepted`, async () => {
      const validator = new Validator({ field: '', foo: true }, rules);
      assert(await validator.fails());
    });

    const rules2 = { field: ['required_if_accepted:other1', 'required_if_accepted:other2'] };

    it(`Passes when the field is empty and other fields are declined`, async () => {
      const validator = new Validator({ field: '', other1: false, other2: false }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and all fields are accepted`, async () => {
      const validator = new Validator({ field: '', other1: true, other2: true }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is empty and any field is accepted`, async () => {
      const validator = new Validator({ field: '', other1: true, other2: false }, rules2);
      assert(await validator.fails());

      validator.setData({ field: '', other1: false, other2: true });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'required_if_declined'`, () => {
    const rules = { field: 'required_if_declined:foo' };

    it(`Passes when the field is filled and the other field is declined`, async () => {
      const validator = new Validator({ field: 'abc', foo: false }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and the other field is accepted`, async () => {
      const validator = new Validator({ field: 'abc', foo: true }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is empty and the other field is accepted`, async () => {
      const validator = new Validator({ field: '', foo: true }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and the other field is declined`, async () => {
      const validator = new Validator({ field: '', foo: false }, rules);
      assert(await validator.fails());
    });

    const rules2 = { field: ['required_if_declined:other1', 'required_if_declined:other2'] };

    it(`Passes when the field is empty and other fields are accepted`, async () => {
      const validator = new Validator({ field: '', other1: true, other2: true }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and all fields are declined`, async () => {
      const validator = new Validator({ field: '', other1: false, other2: false }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is empty and any field is declined`, async () => {
      const validator = new Validator({ field: '', other1: true, other2: false }, rules2);
      assert(await validator.fails());

      validator.setData({ field: '', other1: false, other2: true });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'required_unless'`, () => {
    const rules = { field: 'required_unless:other,foo,bar' };

    it(`Passes when the field is empty and the other field's value is equal to the first value`, async () => {
      const validator = new Validator({ field: '', other: 'foo' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is empty and the other field's value is equal to the second value`, async () => {
      const validator = new Validator({ field: '', other: 'bar' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ field: 'abc', other: 'bob' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and the other field's value is not equal to any value`, async () => {
      const validator = new Validator({ field: '', other: 'bob' }, rules);
      assert(await validator.fails());
    });

    const rules2 = { field: ['required_unless:other1,foo,bar', 'required_unless:other2,win,amp'] };

    it(`Passes when the field is empty and other fields' value are equal to provided values`, async () => {
      const validator = new Validator({ field: '', other1: 'foo', other2: 'win' }, rules2);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and other fields' value are not equal to provided values`, async () => {
      const validator = new Validator({ field: '', other1: 'baz', other2: 'rar' }, rules2);
      assert(await validator.fails());
    });

    it(`Fails when the field is empty and any other fields' value is not equal to provided value`, async () => {
      const validator = new Validator({ field: '', other1: 'foo', other2: 'rar' }, rules2);
      assert(await validator.fails());

      validator.setData({ field: '', other1: 'baz', other2: 'win' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'required_with'`, () => {
    const rules = { field: 'required_with:foo,bar' };

    it(`Passes when the field is filled and the first field is filled`, async () => {
      const validator = new Validator({ field: 'abc', foo: 'abc', bar: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and the second field is filled`, async () => {
      const validator = new Validator({ field: 'abc', foo: '', bar: 123 }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and all other fields are empty`, async () => {
      const validator = new Validator({ field: 'abc', foo: '', bar: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is empty and all other fields are empty`, async () => {
      const validator = new Validator({ field: '', foo: '', bar: '' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and the first field is filled`, async () => {
      const validator = new Validator({ field: '', foo: 'abc', bar: '' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field is empty and the second field is filled`, async () => {
      const validator = new Validator({ field: '', foo: '', bar: 123 }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'required_with_all'`, () => {
    const rules = { field: 'required_with_all:foo,bar' };

    it(`Passes when the field is filled and all fields are filled`, async () => {
      const validator = new Validator({ field: 'abc', foo: 'abc', bar: 123 }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and any field is filled`, async () => {
      const validator = new Validator({ field: 'abc', foo: 'abc', bar: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is empty and all fields are empty`, async () => {
      const validator = new Validator({ field: '', foo: '', bar: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is empty and any field is empty`, async () => {
      const validator = new Validator({ field: '', foo: 'abc', bar: '' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and all fields are filled`, async () => {
      const validator = new Validator({ field: '', foo: 'abc', bar: 123 }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'required_without'`, () => {
    const rules = { field: 'required_without:foo,bar' };

    it(`Passes when the field is filled and the first field is empty`, async () => {
      const validator = new Validator({ field: 'abc', foo: '', bar: 123 }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and the second field is empty`, async () => {
      const validator = new Validator({ field: 'abc', foo: 'abc', bar: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and all other fields are empty`, async () => {
      const validator = new Validator({ field: 'abc', foo: '', bar: '' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and all other fields are empty`, async () => {
      const validator = new Validator({ field: '', foo: '', bar: '' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field is empty and the first field is filled`, async () => {
      const validator = new Validator({ field: '', foo: 'abc', bar: '' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field is empty and the second field is filled`, async () => {
      const validator = new Validator({ field: '', foo: '', bar: 123 }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'required_without_all'`, () => {
    const rules = { field: 'required_without_all:foo,bar' };

    it(`Passes when the field is filled and all fields are filled`, async () => {
      const validator = new Validator({ field: 'abc', foo: 'abc', bar: 123 }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is filled and any field is filled`, async () => {
      const validator = new Validator({ field: 'abc', foo: 'abc', bar: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is empty and any field is empty`, async () => {
      const validator = new Validator({ field: '', foo: 'abc', bar: '' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is empty and all fields are filled`, async () => {
      const validator = new Validator({ field: '', foo: 'abc', bar: 123 }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is empty and all fields are empty`, async () => {
      const validator = new Validator({ field: '', foo: '', bar: '' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'same'`, () => {
    const rules = { field: 'same:other' };

    it(`Passes when the field is equal to the other field`, async () => {
      const validator = new Validator({ field: 'foo', other: 'foo' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is different to the other field`, async () => {
      const validator = new Validator({ field: 'foo', other: 'bar' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the other field is not present`, async () => {
      const validator = new Validator({ field: 'foo' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'size'`, () => {
    const size = 5;

    it(`Passes when the array's size is equal to ${size}`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5] }, { field: `array|size:${size}` });
      assert(await validator.passes());
    });

    it(`Fails when the array's size is lesser than ${size}`, async () => {
      const validator = new Validator({ field: [1, 2, 3] }, { field: `array|size:${size}` });
      assert(await validator.fails());
    });

    it(`Fails when the array's size is greater than ${size}`, async () => {
      const validator = new Validator({ field: [1, 2, 3, 4, 5, 6] }, { field: `array|size:${size}` });
      assert(await validator.fails());
    });

    it(`Passes when the file's size is equal to ${size}`, async () => {
      const validator = new Validator({ field: new File('', 5 * 1024, '') }, { field: `file|size:${size}` });
      assert(await validator.passes());
    });

    it(`Fails when the file's size is lesser than ${size}`, async () => {
      const validator = new Validator({ field: new File('', 3 * 1024, '') }, { field: `file|size:${size}` });
      assert(await validator.fails());
    });

    it(`Fails when the file's size is greater than ${size}`, async () => {
      const validator = new Validator({ field: new File('', 6 * 1024, '') }, { field: `file|size:${size}` });
      assert(await validator.fails());
    });

    it(`Passes when the number is equal to ${size}`, async () => {
      const validator = new Validator({ field: 5 }, { field: `numeric|size:${size}` });
      assert(await validator.passes());
    });

    it(`Fails when the number is lesser than ${size}`, async () => {
      const validator = new Validator({ field: 4 }, { field: `numeric|size:${size}` });
      assert(await validator.fails());
    });

    it(`Fails when the number is greater than ${size}`, async () => {
      const validator = new Validator({ field: 9 }, { field: `numeric|size:${size}` });
      assert(await validator.fails());
    });

    it(`Passes when the string's length is equal to ${size}`, async () => {
      const validator = new Validator({ field: 'abcde' }, { field: `string|size:${size}` });
      assert(await validator.passes());
    });

    it(`Fails when the string's length is lesser than ${size}`, async () => {
      const validator = new Validator({ field: 'abcd' }, { field: `string|size:${size}` });
      assert(await validator.fails());
    });

    it(`Fails when the string's length is greater than ${size}`, async () => {
      const validator = new Validator({ field: 'abcdefg' }, { field: `string|size:${size}` });
      assert(await validator.fails());
    });

    it(`Counts characters outside the Basic Multilingual Plane as one`, async () => {
      const validator = new Validator({ field: '😀' }, { field: 'string|size:1' });
      assert(await validator.passes());

      validator.setRules({ field: 'size:1' });
      assert(await validator.passes());

      validator.setData({ field: '👍🏽' });
      validator.setRules({ field: 'string|size:2' });
      assert(await validator.passes());

      validator.setData({ field: 'ab😀' });
      validator.setRules({ field: 'string|min:4' });
      assert(await validator.fails());

      validator.setData({ field: '😀😀😀' });
      validator.setRules({ field: 'string|max:2' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'sometimes'`, () => {
    const rules = { field: 'sometimes|required' };

    it(`Passes when the field does not exist`, async () => {
      const validator = new Validator({}, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field exists`, async () => {
      const validator = new Validator({ field: '' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'starts_with'`, () => {
    const rules = { field: 'starts_with:foo,bar' };

    it(`Passes when the field starts with the first values`, async () => {
      const validator = new Validator({ field: 'fooyes' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field starts with the second values`, async () => {
      const validator = new Validator({ field: 'baryes' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field does not start with any value`, async () => {
      const validator = new Validator({ field: 'yes' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'string'`, () => {
    const rules = { field: 'string' };

    it(`Passes when the field is a string`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is not a string`, async () => {
      const validator = new Validator({ field: null }, rules);
      assert(await validator.fails());

      validator.setData({ field: true });
      assert(await validator.fails());

      validator.setData({ field: 123 });
      assert(await validator.fails());

      validator.setData({ field: [1, 2, 3] });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'timezone'`, () => {
    const rules = { field: 'timezone' };

    it(`Passes when the field is a valid timezone`, async () => {
      const validator = new Validator({ field: 'UTC' }, rules);
      assert(await validator.passes());

      validator.setData({ field: 'Asia/Kuala_Lumpur' });
      assert(await validator.passes());
    });

    it(`Fails when the field is an invalid timezone`, async () => {
      const validator = new Validator({ field: 'Asia/Kelantan' }, rules);
      assert(await validator.fails());

      validator.setData({ field: 123 });
      assert(await validator.fails());

      validator.setData({ field: 'abc' });
      assert(await validator.fails());
    });
  });

  describe(`Rule 'uppercase'`, () => {
    const rules = { field: 'uppercase' };

    it(`Passes when the field is fully uppercased`, async () => {
      const validator = new Validator({ field: 'ABC' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is partially uppercased`, async () => {
      const validator = new Validator({ field: 'abC' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field is fully lowercased`, async () => {
      const validator = new Validator({ field: 'abc' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'url'`, () => {
    const rules = { field: 'url' };

    it(`Passes when the field is a valid URL`, async () => {
      const validator = new Validator({ field: 'https://onpay.my' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is an invalid URL`, async () => {
      const validator = new Validator({ field: '//onpay.my' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'ulid'`, () => {
    const rules = { field: 'ulid' };

    it(`Passes when the field is a valid ULID`, async () => {
      const validator = new Validator({ field: '01GZPCVRPR6K3KQW5B9ESB8PH3' }, rules);
      assert(await validator.passes());
    });

    it(`Passes when the field is a valid lowercase ULID`, async () => {
      const validator = new Validator({ field: '01gzpcvrpr6k3kqw5b9esb8ph3' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is an invalid ULID`, async () => {
      const validator = new Validator({ field: '01GZPCVRPR6K3KOW5B9ESB8PH3' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field contains a valid ULID with extra characters`, async () => {
      let validator = new Validator({ field: 'xxx01GZPCVRPR6K3KQW5B9ESB8PH3' }, rules);
      assert(await validator.fails());

      validator = new Validator({ field: '01GZPCVRPR6K3KQW5B9ESB8PH3xxx' }, rules);
      assert(await validator.fails());

      validator = new Validator({ field: 'xxx01GZPCVRPR6K3KQW5B9ESB8PH3xxx' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Rule 'uuid'`, () => {
    const rules = { field: 'uuid' };

    it(`Passes when the field is a valid UUID`, async () => {
      const validator = new Validator({ field: '395dbfe1-3451-43f0-b295-337c00074099' }, rules);
      assert(await validator.passes());
    });

    it(`Fails when the field is an invalid UUID`, async () => {
      const validator = new Validator({ field: '395dbfe1-3451-x3f0-b295-337c00074099' }, rules);
      assert(await validator.fails());
    });

    it(`Fails when the field contains a valid UUID with extra characters`, async () => {
      let validator = new Validator({ field: 'xxx395dbfe1-3451-43f0-b295-337c00074099' }, rules);
      assert(await validator.fails());

      validator = new Validator({ field: '395dbfe1-3451-43f0-b295-337c00074099xxx' }, rules);
      assert(await validator.fails());

      validator = new Validator({ field: 'xxx395dbfe1-3451-43f0-b295-337c00074099xxx' }, rules);
      assert(await validator.fails());
    });
  });

  describe(`Wildcard parameters in dependent rules`, () => {
    it(`Resolves '*' with the keys of the validated attribute`, async () => {
      const validator = new Validator(
        {
          items: [
            { type: 'paid', price: '' },
            { type: 'free', price: '' },
          ],
        },
        { 'items.*.price': 'required_if:items.*.type,paid' },
      );

      assert(await validator.fails());
      assert(validator.errors().has('items.0.price'));
      assert(!validator.errors().has('items.1.price'));
    });

    it(`Resolves multiple '*' in nested attributes`, async () => {
      const validator = new Validator(
        {
          groups: [
            { name: 'normal', list: [{ commission: '' }, { commission: '1.00' }] },
            { name: 'distributor', list: [{ commission: '' }] },
          ],
        },
        { 'groups.*.list.*.commission': 'required_if:groups.*.name,normal,employee' },
      );

      assert(await validator.fails());
      assert(validator.errors().has('groups.0.list.0.commission'));
      assert(!validator.errors().has('groups.0.list.1.commission'));
      assert(!validator.errors().has('groups.1.list.0.commission'));
    });

    it(`Resolves '*' in comparison rules`, async () => {
      const validator = new Validator(
        {
          items: [
            { min: 5, max: 3 },
            { min: 1, max: 2 },
          ],
        },
        { 'items.*.max': 'gt:items.*.min' },
      );

      assert(await validator.fails());
      assert(validator.errors().has('items.0.max'));
      assert(!validator.errors().has('items.1.max'));
    });

    it(`Uses wildcard custom attribute names for resolved parameters`, async () => {
      const validator = new Validator(
        { items: [{ type: 'paid', price: '' }] },
        { 'items.*.price': 'required_if:items.*.type,paid' },
        { required_if: ':attribute when :other' },
        { 'items.*.type': 'Type', 'items.*.price': 'Price' },
      );

      assert(await validator.fails());
      assert.equal(validator.errors().first('items.0.price'), 'Price when Type');
    });

    it(`Uses wildcard attribute translations for resolved parameters`, async () => {
      Lang.setMessages('test', { attributes: { 'items.*.type': 'Type' } });
      Lang.locale('test');

      try {
        const validator = new Validator(
          { items: [{ type: 'paid', price: '' }] },
          { 'items.*.price': 'required_if:items.*.type,paid' },
          { required_if: ':other' },
        );

        assert(await validator.fails());
        assert.equal(validator.errors().first('items.0.price'), 'Type');
      } finally {
        Lang.locale(undefined);
      }
    });

    it(`Leaves non-dependent rule parameters untouched`, async () => {
      const validator = new Validator({ items: [{ code: '*' }] }, { 'items.*.code': 'in:*,#' });

      assert(await validator.passes());
    });
  });

  describe(`Exclude rules`, () => {
    const excluded = async (data, rules) => {
      const validator = new Validator(data, rules);

      return validator.passes();
    };

    it(`Rule 'exclude' always excludes`, async () => {
      assert(await excluded({ f: '' }, { f: ['exclude', 'required'] }));
    });

    it(`Rule 'exclude_if'`, async () => {
      const rules = { f: ['exclude_if:type,a', 'required'] };

      assert(await excluded({ type: 'a', f: '' }, rules));
      assert(!(await excluded({ type: 'b', f: '' }, rules)));
      assert(!(await excluded({ f: '' }, rules)));
    });

    it(`Rule 'exclude_unless'`, async () => {
      const rules = { f: ['exclude_unless:type,a', 'required'] };

      assert(!(await excluded({ type: 'a', f: '' }, rules)));
      assert(await excluded({ type: 'b', f: '' }, rules));
      assert(await excluded({ f: '' }, rules));
    });

    it(`Rule 'exclude_with'`, async () => {
      const rules = { f: ['exclude_with:other', 'required'] };

      assert(await excluded({ other: 'x', f: '' }, rules));
      assert(!(await excluded({ f: '' }, rules)));
    });

    it(`Rule 'exclude_without'`, async () => {
      const rules = { f: ['exclude_without:other', 'required'] };

      assert(await excluded({ other: '', f: '' }, rules));
      assert(!(await excluded({ other: 'x', f: '' }, rules)));
    });

    it(`Runs rules placed before the exclude rule`, async () => {
      assert(!(await excluded({ type: 'a', f: 'abc' }, { f: ['numeric', 'exclude_if:type,a', 'required'] })));
    });

    it(`Excludes children of an excluded attribute`, async () => {
      const validator = new Validator({ mode: 'none', items: [{ name: '' }] }, { items: ['exclude_if:mode,none', 'array'], 'items.*.name': ['required'] });

      assert(await validator.passes());
      assert(validator.skippedAttributes().includes('items.0.name'));
    });

    it(`Does not exclude children when the parent stops before its exclude rule`, async () => {
      let validator = new Validator({ bar: 1, foo: { x: '' } }, { foo: 'bail|integer|exclude_if:bar,1', 'foo.x': 'required' });
      assert(await validator.fails());
      assert(validator.errors().has('foo.x'));

      validator = new Validator({ bar: 1 }, { foo: 'required|exclude_if:bar,1', 'foo.x': 'required' });
      assert(await validator.fails());
      assert(validator.errors().has('foo.x'));

      validator = new Validator({ bar: 1, foo: { x: '' } }, { foo: 'integer|exclude_if:bar,1', 'foo.x': 'required' });
      assert(await validator.fails());
      assert(validator.errors().has('foo'));
      assert(!validator.errors().has('foo.x'));
    });

    it(`Excludes children of a missing parent with rule sometimes`, async () => {
      assert(await excluded({ bar: 1 }, { foo: 'sometimes|exclude_if:bar,1', 'foo.x': 'required' }));
    });

    it(`Excludes nested children of an excluded attribute`, async () => {
      assert(await excluded({ bar: 1, a: { b: { c: '' } } }, { a: 'exclude_if:bar,1', 'a.b': 'array', 'a.b.c': 'required' }));
    });

    it(`Does not exclude children defined before the parent`, async () => {
      assert(!(await excluded({ foo: { x: '' } }, { 'foo.x': 'required', foo: 'exclude' })));
    });

    it(`Excludes children with stop on first failure`, async () => {
      const validator = new Validator({ bar: 1, foo: { x: '' } }, { foo: 'exclude_if:bar,1', 'foo.x': 'required' }).stopOnFirstFailure();
      assert(await validator.passes());
    });

    it(`Resolves '*' in exclude rule parameters`, async () => {
      const validator = new Validator(
        {
          items: [
            { type: 'paid', price: '' },
            { type: 'free', price: '' },
          ],
        },
        { 'items.*.price': ['exclude_unless:items.*.type,paid', 'required'] },
      );

      assert(await validator.fails());
      assert(validator.errors().has('items.0.price'));
      assert(!validator.errors().has('items.1.price'));
    });
  });
});
