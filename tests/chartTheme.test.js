import test from 'node:test';
import assert from 'node:assert/strict';

import { alpha, dateTicks } from '../src/utils/chartTheme.js';

test('alpha appends a two-digit alpha channel to 6-digit hex', () => {
  assert.equal(alpha('#3fb950', 0.2), '#3fb95033');
  assert.equal(alpha('#F0524F', 1), '#F0524Fff');
  assert.equal(alpha('#000000', 0), '#00000000');
});

test('alpha leaves non-hex colours untouched', () => {
  assert.equal(alpha('rgb(0, 0, 0)', 0.5), 'rgb(0, 0, 0)');
  assert.equal(alpha('', 0.5), '');
});

test('dateTicks uses IST month starts over long ranges and days over short ones', () => {
  const ist = (text) => Date.parse(`${text}T00:00:00+05:30`);
  assert.deepEqual(
    dateTicks(ist('2026-01-15'), ist('2026-04-02')).map((t) => t.value),
    [ist('2026-02-01'), ist('2026-03-01'), ist('2026-04-01')],
  );
  assert.deepEqual(
    dateTicks(ist('2026-12-01'), ist('2026-12-15')).map((t) => t.value),
    ['01', '03', '05', '07', '09', '11', '13', '15'].map((d) => ist(`2026-12-${d}`)),
  );
});
