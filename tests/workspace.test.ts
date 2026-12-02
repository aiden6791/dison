import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const names = ['protocol', 'cli', 'sdk', 'core'];
describe('workspace dependency boundaries', () => {
  it('has only backward workspace dependencies', () => {
    for (const [index, name] of names.entries()) {
      const manifest = JSON.parse(readFileSync(new URL(`../packages/${name}/package.json`, import.meta.url), 'utf8'));
      expect(manifest.license).toBe('Apache-2.0');
      for (const dep of Object.keys(manifest.dependencies ?? {})) {
        expect(names.slice(0, index)).toContain(dep.replace('@dison/', ''));
        expect(manifest.dependencies[dep]).toBe('workspace:*');
      }
    }
  });
});
