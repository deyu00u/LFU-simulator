"use strict";

const assert = require("node:assert/strict");
const { parseReferenceSequence, validateFrameCount, simulateLFU } = require("./lfu.js");

function run(name, test) {
  test();
  console.log(`� ${name}`);
}

run("default sequence: requested totals, memory, and frequencies", () => {
  const result = simulateLFU(parseReferenceSequence("1, 2, 3, 1, 1, 2, 4, 2, 5, 1"), 3);
  assert.equal(result.totals.hits, 5);
  assert.equal(result.totals.faults, 5);
  assert.equal(result.totals.replacements, 2);
  assert.equal(result.totals.hitRatio, 0.5);
  assert.deepEqual(result.finalFrames.map((frame) => frame.page), [1, 2, 5]);
  assert.deepEqual(result.finalFrames.map((frame) => frame.frequency), [4, 3, 1]);
});

run("FIFO breaks equal-frequency ties by earliest load", () => {
  const result = simulateLFU([10, 20, 30], 2);
  assert.equal(result.history[2].evicted, 10);
  assert.deepEqual(result.finalFrames.map((frame) => frame.page), [30, 20]);
});

run("repeated page hits increment frequency", () => {
  const result = simulateLFU([7, 7, 7, 7], 2);
  assert.equal(result.totals.faults, 1);
  assert.equal(result.totals.hits, 3);
  assert.equal(result.finalFrames[0].frequency, 4);
});

run("a page loaded after eviction starts at frequency one", () => {
  const result = simulateLFU([1, 2, 2, 3], 2);
  assert.equal(result.history[3].frames.find((frame) => frame.page === 3).frequency, 1);
});

run("single-frame memory counts faults, replacement, and hits", () => {
  const result = simulateLFU([1, 2, 2], 1);
  assert.equal(result.totals.hits, 1);
  assert.equal(result.totals.faults, 2);
  assert.equal(result.totals.replacements, 1);
  assert.deepEqual(result.finalFrames.map((frame) => [frame.page, frame.frequency]), [[2, 2]]);
});

run("backward navigation uses the earlier memory snapshot", () => {
  const result = simulateLFU([1, 2, 1, 3], 2);
  let cursor = 4;
  const displayedAtFour = result.history[cursor - 1].frames;
  cursor -= 1;
  const displayedAfterPrevious = result.history[cursor - 1].frames;
  assert.notDeepEqual(displayedAfterPrevious, displayedAtFour);
  cursor += 1;
  assert.deepEqual(result.history[cursor - 1].frames, displayedAtFour);
});

run("sequence input accepts comma and whitespace separators", () => {
  assert.deepEqual(parseReferenceSequence("1, 2  3,4"), [1, 2, 3, 4]);
});

run("invalid sequences and frame counts are rejected", () => {
  for (const sequence of ["", "1,,2", "0, 1", "-1, 2", "1, x", "1,"]) {
    assert.throws(() => parseReferenceSequence(sequence));
  }
  for (const frames of [0, 11, 1.5, "", "abc"]) {
    assert.throws(() => validateFrameCount(frames));
  }
});

console.log("All LFU algorithm checks passed.");

