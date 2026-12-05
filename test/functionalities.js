import { strict as assert } from 'assert';
import Validator from '../src/Validator.js';

describe('Functionalities', () => {
  it('Create a new instance', () => {
    const validator = new Validator({ field: 'abc' }, { field: 'string' });
    assert(validator instanceof Validator);
  });

  it('Validate data', async () => {
    const validator = new Validator(
      {
        val1: '@bc',
        val2: 123,
      },
      {
        val1: 'string|alpha|min:5',
        val2: 'string|alpha',
      },
    );

    assert.deepEqual((await validator.validate()).messages(), {
      val1: ['validation.alpha', 'validation.min'],
      val2: ['validation.string', 'validation.alpha'],
    });
  });

  it('Stop on first failure', async () => {
    const validator = new Validator(
      {
        val1: '@bc',
        val2: 123,
      },
      {
        val1: 'string|alpha|min:5',
        val2: 'string|alpha',
      },
    );

    validator.stopOnFirstFailure();

    assert.deepEqual((await validator.validate()).messages(), {
      val1: ['validation.alpha', 'validation.min'],
    });
  });

  it('Always bail', async () => {
    const validator = new Validator(
      {
        val1: '@bc',
        val2: 123,
      },
      {
        val1: 'string|alpha|min:5',
        val2: 'string|alpha',
      },
    );

    validator.alwaysBail();

    assert.deepEqual((await validator.validate()).messages(), {
      val1: ['validation.alpha'],
      val2: ['validation.string'],
    });
  });

  it('Stop on first failure and always bail', async () => {
    const validator = new Validator(
      {
        val1: '@bc',
        val2: 123,
      },
      {
        val1: 'string|alpha|min:5',
        val2: 'string|alpha',
      },
    );

    validator.stopOnFirstFailure().alwaysBail();

    assert.deepEqual((await validator.validate()).messages(), {
      val1: ['validation.alpha'],
    });
  });

  it('Convert placeholders to upper and title cases', async () => {
    const validator = new Validator(
      {
        val1: 'foo',
        val2: 'bar',
        val3: false,
        val4: false,
        val5: '',
        val6: '',
      },
      {
        val1: 'string|min:5',
        val2: 'string|min:5',
        val3: 'accepted_if:val1,foo',
        val4: 'accepted_if:val2,bar',
        val5: 'required_with:val1,foo',
        val6: 'required_with:val2,bar',
      },
      {
        'val1.min': ':Attribute',
        'val2.min': ':ATTRIBUTE',
        'val3.accepted_if': ':Other',
        'val4.accepted_if': ':OTHER',
        'val5.required_with': ':Attribute :VALUES',
        'val6.required_with': ':ATTRIBUTE :Values',
      },
    );

    assert.deepEqual((await validator.validate()).messages(), {
      val1: ['Val1'],
      val2: ['VAL2'],
      val3: ['Val1'],
      val4: ['VAL2'],
      val5: ['Val5 VAL1 / FOO'],
      val6: ['VAL6 Val2 / bar'],
    });
  });

  it('Expand wildcard rules against the current data', async () => {
    const validator = new Validator({ items: [{ val: '' }] }, { 'items.*.val': 'required' });

    assert.deepEqual((await validator.validate()).messages(), {
      'items.0.val': ['validation.required'],
    });

    validator.setData({ items: [{ val: 'abc' }, { val: '' }] });

    assert.deepEqual((await validator.validate()).messages(), {
      'items.1.val': ['validation.required'],
    });
  });

  it('Expand root level wildcard rules', async () => {
    const validator = new Validator({ val1: 'abc', val2: '' }, { '*': 'required' });

    assert.deepEqual((await validator.validate()).messages(), {
      val2: ['validation.required'],
    });
  });

  it('Skip wildcard rules that cannot be expanded', async () => {
    const validator = new Validator({ items: 'abc' }, { 'items.*.val': 'required' });

    assert.deepEqual((await validator.validate()).messages(), {});
  });

  it('Resolve primary attribute to the first matching wildcard rule', () => {
    const validator = new Validator({ items: [{ email: 'a' }] }, { 'items.*.email': 'string', 'items.0.*': 'string' });

    assert.equal(validator.getPrimaryAttribute('items.0.email'), 'items.*.email');
    assert.equal(validator.getPrimaryAttribute('missing'), 'missing');
  });

  it('Refresh primary attributes when data changes', () => {
    const validator = new Validator({ items: [{ email: 'a' }, { email: 'b' }] }, { 'items.*.email': 'string' });

    assert.equal(validator.getPrimaryAttribute('items.1.email'), 'items.*.email');

    validator.setData({ items: [{ email: 'a' }] });

    assert.equal(validator.getPrimaryAttribute('items.1.email'), 'items.1.email');

    validator.setData({ items: [{ email: 'a' }, { email: 'b' }, { email: 'c' }] });

    assert.equal(validator.getPrimaryAttribute('items.2.email'), 'items.*.email');
  });

  it('Refresh primary attributes when rules are replaced', () => {
    const validator = new Validator({ items: [{ email: 'a', name: 'b' }] }, {});

    assert.equal(validator.getPrimaryAttribute('items.0.email'), 'items.0.email');

    validator.setRules({ 'items.*.email': 'string' });

    assert.equal(validator.getPrimaryAttribute('items.0.email'), 'items.*.email');
    assert.equal(validator.getPrimaryAttribute('items.0.name'), 'items.0.name');
  });

  it('Keep wildcard precedence when data changes', () => {
    const validator = new Validator({ items: [] }, { 'items.*.email': 'string', 'items.0.*': 'string' });

    validator.setData({ items: [{ email: 'a' }] });

    assert.equal(validator.getPrimaryAttribute('items.0.email'), 'items.*.email');
  });

  it('Prefer explicit implicit attributes over wildcard rules', () => {
    const validator = new Validator({ items: [{ email: 'a' }] }, { 'items.*.email': 'string' });

    validator.addImplicitAttribute('items.0.email', 'items.0.*');

    assert.equal(validator.getPrimaryAttribute('items.0.email'), 'items.0.*');

    validator.setData({ items: [{ email: 'b' }] });

    assert.equal(validator.getPrimaryAttribute('items.0.email'), 'items.0.*');
  });

  it('Resolve nested wildcards in cross-field rules', async () => {
    const validator = new Validator(
      {
        groups: [{ items: [{ email: 'a', confirmation: 'a' }] }, { items: [{ email: 'b', confirmation: 'wrong' }] }],
      },
      { 'groups.*.items.*.confirmation': 'same:groups.*.items.*.email' },
    );

    assert.deepEqual((await validator.validate()).messages(), {
      'groups.1.items.0.confirmation': ['validation.same'],
    });
  });
});
