// Sanity checks for hex math. Run: npm run check:hex
import assert from 'node:assert/strict';
import { COLS, ROWS, axialToOffset, axialToPixel, lonLatToOffset, lonLatToPixel, offsetToAxial, pixelToAxial, pixelToLonLat, neighbors, hexDistance } from '../src/hex.ts';

// offset <-> axial <-> pixel round-trips over the whole grid
for (let row = 0; row < ROWS; row++) {
  for (let col = 0; col < COLS; col++) {
    const ax = offsetToAxial({ col, row });
    assert.deepEqual(axialToOffset(ax), { col, row });
    const p = axialToPixel(ax);
    assert.deepEqual(pixelToAxial(p.x, p.y), ax);
    // points near the centre stay in the same hex
    assert.deepEqual(pixelToAxial(p.x + 4, p.y - 4), ax);
  }
}

// lon/lat <-> pixel
const p = lonLatToPixel(82.2, 26.8);
const back = pixelToLonLat(p.x, p.y);
assert.ok(Math.abs(back.lon - 82.2) < 1e-9 && Math.abs(back.lat - 26.8) < 1e-9);

// neighbours are all distance 1
const c = { q: 10, r: 10 };
for (const n of neighbors(c)) assert.equal(hexDistance(c, n), 1);

// Ayodhya is north of Lanka, Panchavati is west of Ayodhya
const ayo = lonLatToOffset(82.2, 26.8), lanka = lonLatToOffset(80.8, 7.3), pan = lonLatToOffset(73.79, 20.01);
assert.ok(ayo.row < lanka.row && pan.col < ayo.col);

console.log(`hex OK — grid ${COLS}×${ROWS} = ${COLS * ROWS} tiles`);
