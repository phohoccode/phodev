import {
  compareProductVersions,
  PRODUCT_VERSION_PATTERN,
} from '../../src/common/product-version.util';

describe('product version rules', () => {
  it.each([
    ['1.0.0', true],
    ['0.0.1', true],
    ['001.02.3', true],
    ['1.0', false],
    ['v1.0.0', false],
    ['1.0.0-beta', false],
    ['1.0.0/../../file', false],
  ])('validates %s', (version, expected) => {
    expect(PRODUCT_VERSION_PATTERN.test(version)).toBe(expected);
  });

  it('compares each numeric segment without lexical or number overflow', () => {
    expect(compareProductVersions('1.10.0', '1.9.99')).toBeGreaterThan(0);
    expect(compareProductVersions('2.0.0', '10.0.0')).toBeLessThan(0);
    expect(
      compareProductVersions(
        '999999999999999999999999.0.0',
        '999999999999999999999998.999.999',
      ),
    ).toBeGreaterThan(0);
    expect(compareProductVersions('3.4.5', '3.4.5')).toBe(0);
  });
});
