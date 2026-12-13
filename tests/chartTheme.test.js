import test from 'node:test';
import assert from 'node:assert/strict';

import { alpha } from '../src/utils/chartTheme.js';

test('alpha appends a two-digit alpha channel to 6-digit hex', () => {
  assert.equal(alpha('#3fb950', 0.2), '#3fb95033');
  assert.equal(alpha('#F0524F', 1), '#F0524Fff');
  assert.equal(alpha('#000000', 0), '#00000000');
});

test('alpha leaves non-hex colours untouched', () => {
  assert.equal(alpha('rgb(0, 0, 0)', 0.5), 'rgb(0, 0, 0)');
  assert.equal(alpha('', 0.5), '');
});
