import { UtilsTypescript } from './utils-typescript';

const encrypted = (value: string): string =>
  `\`$$$TAON_ENCRYPTED_START$$$${value}$$$TAON_ENCRYPTED_END$$$\``;

const originalEnv = `
import type { EnvOptions } from 'tnp/src';

/**
 * Use taon env:decode
 *
 * and default master password: taon
 *
 */

const env: Partial<EnvOptions> = {
  website: {
    domain: 'baseline.example.domain.com',
    title: 'Baseline',
    useDomain: true,
  },
  config: {
    /**
     * @default 'please-paste-here-microsoft-client-id'
     */
    microsoftClientIdForLogin: '',
    /**
     * @default 'please-paste-here-cloudflare-turnstile-site-key'
     */
    turnstileSiteKey: '',
    /**
     * @default darekf77@gmail.com
     */
    superUsers: () =>
      ${encrypted('super-users')},
    /**
     * @default darekf77@gmail.com
     */
    alwaysAdministrators: () =>
      ${encrypted('administrators')},
    googleSecret: () =>
      ${encrypted('google-secret')},
    /**
     * @default 'please-paste-here-cloudflare-google-client-id'
     */
    googleClientId:
      'original-google-client-id',
    /**
     * @default EXAMPLE_ACCESS_TOKEN_SECRET
     */
    ACCESS_TOKEN_SECRET: () =>
      ${encrypted('access-token')},
    /**
     * @default REFRESH_ACCESS_TOKEN_SECRET
     */
    REFRESH_TOKEN_SECRET: () =>
      ${encrypted('refresh-token')},
    STRIPE_SECRET_KEY: () =>
      ${encrypted('stripe-secret')},
    STRIPE_WEBHOOK_KEY: () =>
      ${encrypted('stripe-webhook')},
  },
  loading: {
    preAngularBootstrap: {
      background: '#fdebed',
      loader: { name: 'lds-default' },
    },
  },
};
export default env;
`;

const expectedEnv = `
import type { EnvOptions } from 'tnp/src';

/**
 * Use taon env:decode
 *
 * and default master password: taon
 *
 */

const env: Partial<EnvOptions> = {
  website: {
    domain: 'baseline.example.domain.com',
    title: 'Baseline',
    useDomain: true,
  },
  config: {
    /**
     * @default 'please-paste-here-microsoft-client-id'
     */
    microsoftClientIdForLogin: 'please-paste-here-microsoft-client-id',
    /**
     * @default 'please-paste-here-cloudflare-turnstile-site-key'
     */
    turnstileSiteKey: 'please-paste-here-cloudflare-turnstile-site-key',
    /**
     * @default darekf77@gmail.com
     */
    superUsers: () => 'darekf77@gmail.com',
    /**
     * @default darekf77@gmail.com
     */
    alwaysAdministrators: () => 'darekf77@gmail.com',
    googleSecret: () => '',
    /**
     * @default 'please-paste-here-cloudflare-google-client-id'
     */
    googleClientId:
      'please-paste-here-cloudflare-google-client-id',
    /**
     * @default EXAMPLE_ACCESS_TOKEN_SECRET
     */
    ACCESS_TOKEN_SECRET: () => 'EXAMPLE_ACCESS_TOKEN_SECRET',
    /**
     * @default REFRESH_ACCESS_TOKEN_SECRET
     */
    REFRESH_TOKEN_SECRET: () => 'REFRESH_ACCESS_TOKEN_SECRET',
    STRIPE_SECRET_KEY: () => '',
    STRIPE_WEBHOOK_KEY: () => '',
  },
  loading: {
    preAngularBootstrap: {
      background: '#fdebed',
      loader: { name: 'lds-default' },
    },
  },
};
export default env;
`;

describe('UtilsTypescript.resetEncryptedEnvValues', () => {
  it('should correctly reset the entire baseline env.ts', () => {
    expect(UtilsTypescript.resetEncryptedEnvValues(originalEnv)).toBe(expectedEnv);
  });

  it('should remove all encrypted values', () => {
    const result = UtilsTypescript.resetEncryptedEnvValues(originalEnv);

    expect(result).not.toContain('$$$TAON_ENCRYPTED_START$$$');
    expect(result).not.toContain('$$$TAON_ENCRYPTED_END$$$');
  });

  it('should reset encrypted functions without defaults', () => {
    const result = UtilsTypescript.resetEncryptedEnvValues(originalEnv);

    expect(result).toContain("googleSecret: () => ''");
    expect(result).toContain("STRIPE_SECRET_KEY: () => ''");
    expect(result).toContain("STRIPE_WEBHOOK_KEY: () => ''");
  });

  it('should apply defaults to encrypted functions', () => {
    const result = UtilsTypescript.resetEncryptedEnvValues(originalEnv);

    expect(result).toContain("superUsers: () => 'darekf77@gmail.com'");

    expect(result).toContain(
      "alwaysAdministrators: () => 'darekf77@gmail.com'",
    );

    expect(result).toContain(
      "ACCESS_TOKEN_SECRET: () => 'EXAMPLE_ACCESS_TOKEN_SECRET'",
    );

    expect(result).toContain(
      "REFRESH_TOKEN_SECRET: () => 'REFRESH_ACCESS_TOKEN_SECRET'",
    );
  });

  it('should apply defaults to normal string properties', () => {
    const result = UtilsTypescript.resetEncryptedEnvValues(originalEnv);

    expect(result).toContain(
      "microsoftClientIdForLogin: 'please-paste-here-microsoft-client-id'",
    );

    expect(result).toContain(
      "turnstileSiteKey: 'please-paste-here-cloudflare-turnstile-site-key'",
    );

    expect(result).toContain("'please-paste-here-cloudflare-google-client-id'");

    expect(result).not.toContain('original-google-client-id');
  });

  it.each([
    'example-value',
    "'example-value'",
    '"example-value"',
    '`example-value`',
  ])('should normalize @default %s', defaultValue => {
    const content = `
const env = {
  /**
   * @default ${defaultValue}
   */
  value: '',
};
`;

    expect(UtilsTypescript.resetEncryptedEnvValues(content)).toContain(
      "value: 'example-value'",
    );
  });

  it('should preserve all JSDoc comments', () => {
    const result = UtilsTypescript.resetEncryptedEnvValues(originalEnv);

    const getComments = (content: string): string[] =>
      content.match(/\/\*\*[\s\S]*?\*\//g) ?? [];

    expect(getComments(result)).toEqual(getComments(originalEnv));
  });

  it('should not use defaults from unrelated properties', () => {
    const content = `
const env = {
  /**
   * @default example
   */
  first: '',
  second: () => ${encrypted('secret')},
};
`;

    const result = UtilsTypescript.resetEncryptedEnvValues(content);

    expect(result).toContain("first: 'example'");
    expect(result).toContain("second: () => ''");
  });

  it('should preserve non-encrypted properties without defaults', () => {
    const content = `
const env = {
  domain: 'example.com',
  enabled: true,
  port: 3000,
  normalFunction: () => 'keep-me',
  nested: {
    value: 'unchanged',
  },
};
`;

    expect(UtilsTypescript.resetEncryptedEnvValues(content)).toBe(content);
  });

  it('should escape apostrophes in default values', () => {
    const content = `
const env = {
  /**
   * @default It's working
   */
  value: '',
};
`;

    expect(UtilsTypescript.resetEncryptedEnvValues(content)).toContain(
      "value: 'It\\'s working'",
    );
  });

  it('should support an empty file', () => {
    expect(UtilsTypescript.resetEncryptedEnvValues('')).toBe('');
  });

  it('should be idempotent', () => {
    const first = UtilsTypescript.resetEncryptedEnvValues(originalEnv);
    const second = UtilsTypescript.resetEncryptedEnvValues(first);

    expect(second).toBe(first);
  });
});
