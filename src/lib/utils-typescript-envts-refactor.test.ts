import { UtilsTypescript } from './utils-typescript';

describe('UtilsTypescript.refactorEnvToSatisfies', () => {
  it('should refactor a default exported environment', () => {
    const input = `
const env: Partial<EnvOptions> = {
  config: {
    title: 'Taon',
  },
};

export default env;
`;

    const expected = `
const env = {
  config: {
    title: 'Taon',
  },
} satisfies Partial<EnvOptions>;

export default env;
`;

    expect(UtilsTypescript.refactorEnvToSatisfies(input)).toBe(expected);
  });

  it('should support different variable names', () => {
    expect(
      UtilsTypescript.refactorEnvToSatisfies(
        'const custom: Partial<EnvOptions> = {}; export default custom;',
      ),
    ).toBe(
      'const custom = {} satisfies Partial<EnvOptions>; export default custom;',
    );
  });

  it('should support multiline types', () => {
    expect(
      UtilsTypescript.refactorEnvToSatisfies(`
const env: Partial<
  EnvOptions
> = {};

export default env;
`),
    ).toBe(`
const env = {} satisfies Partial<EnvOptions>;

export default env;
`);
  });

  it.each([
    'const env: EnvOptions = {}; export default env;',
    'const env: Partial<OtherOptions> = {}; export default env;',
    'const env: Partial<EnvOptions> = {}; export { env };',
    'const env: Partial<EnvOptions> = {};',
    'const env: Partial<EnvOptions> = {}; export default other;',
    'const env = {} satisfies Partial<EnvOptions>; export default env;',
    'const env: Partial<EnvOptions> = getEnv(); export default env;',
  ])('should skip: %s', input => {
    expect(UtilsTypescript.refactorEnvToSatisfies(input)).toBe(input);
  });

  it('should be idempotent', () => {
    const input = `
const env: Partial<EnvOptions> = {};
export default env;
`;

    const result = UtilsTypescript.refactorEnvToSatisfies(input);

    expect(UtilsTypescript.refactorEnvToSatisfies(result)).toBe(result);
  });
});
