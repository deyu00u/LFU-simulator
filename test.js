"use strict";

const assert = require("node:assert/strict");
const { parseReferenceSequence, validateFrameCount, simulateLFU } = require("./lfu.js");

function run(name, test) {
  test();
  console.log(`- ${name}`);
}

run("default mixed sequence produces the expected totals and memory", () => {
  const result = simulateLFU("1, 2, 3, 1, 1, 2, 4, 2, 5, 1", 3);
  assert.equal(result.totals.hits, 5);
  assert.equal(result.totals.faults, 5);
  assert.equal(result.totals.replacements, 2);
  assert.equal(result.totals.hitRatio, 0.5);
  assert.deepEqual(result.finalFrames.map((frame) => frame.page), ["1", "2", "5"]);
  assert.deepEqual(result.finalFrames.map((frame) => frame.frequency), [4, 3, 1]);
});

run("letters-only references and contiguous letter sequences are supported", () => {
  assert.deepEqual(parseReferenceSequence("A, B, C"), ["A", "B", "C"]);
  assert.deepEqual(parseReferenceSequence("BEARBAREBEARS"), "BEARBAREBEARS".split(""));
});

run("numbers-only references support multi-digit page IDs", () => {
  assert.deepEqual(parseReferenceSequence("1, 2, 10, 25, 100"), ["1", "2", "10", "25", "100"]);
  assert.deepEqual(parseReferenceSequence("1 2 10 25 100"), ["1", "2", "10", "25", "100"]);
});

run("mixed references accept either order and comma or space separators", () => {
  assert.deepEqual(parseReferenceSequence("A, B, C, 1, 2, 3"), ["A", "B", "C", "1", "2", "3"]);
  assert.deepEqual(parseReferenceSequence("1, 2, 3, A, B, C"), ["1", "2", "3", "A", "B", "C"]);
  assert.deepEqual(parseReferenceSequence("A 1 B 2 C 3"), ["A", "1", "B", "2", "C", "3"]);
  assert.deepEqual(parseReferenceSequence("A, 10 B, 25"), ["A", "10", "B", "25"]);
});

run("lowercase page letters are normalized to uppercase", () => {
  assert.deepEqual(parseReferenceSequence("a, b 10 c"), ["A", "B", "10", "C"]);
  const result = simulateLFU(["a", "10", "b"], 2);
  assert.deepEqual(result.sequence, ["A", "10", "B"]);
});

run("LFU chooses the least-frequent resident and FIFO breaks ties", () => {
  const result = simulateLFU(["10", "20", "30"], 2);
  assert.equal(result.history[2].evicted, "10");
  assert.deepEqual(result.finalFrames.map((frame) => frame.page), ["30", "20"]);
  assert.match(result.history[2].reason, /FIFO/);
});

run("hits increase frequency and reloaded pages start at one", () => {
  const repeated = simulateLFU(["A", "A", "A"], 2);
  assert.equal(repeated.totals.faults, 1);
  assert.equal(repeated.totals.hits, 2);
  assert.equal(repeated.finalFrames[0].frequency, 3);

  const reload = simulateLFU(["A", "B", "C", "A"], 2);
  assert.equal(reload.history[3].frames.find((frame) => frame.page === "A").frequency, 1);
});

run("single-frame memory supports mixed page IDs", () => {
  const result = simulateLFU(["10", "B", "B"], 1);
  assert.equal(result.totals.hits, 1);
  assert.equal(result.totals.faults, 2);
  assert.equal(result.totals.replacements, 1);
  assert.deepEqual(result.finalFrames.map((frame) => [frame.page, frame.frequency]), [["B", 2]]);
});

run("empty comma entries and malformed references are rejected", () => {
  for (const sequence of ["", " \t\n", null, undefined, 123]) {
    assert.throws(() => parseReferenceSequence(sequence), /sequence/i);
  }
  for (const sequence of [",", "A,,B", "A, ,B", ",A", "A,", "A  B,,10"]) {
    assert.throws(() => parseReferenceSequence(sequence), /empty entries/i);
  }
  for (const sequence of ["A-1", "A1B", "10.5", "#", "A_B", "\u00e9", "10/2"]) {
    assert.throws(() => parseReferenceSequence(sequence), /special characters|whole number/i);
    assert.throws(() => simulateLFU(sequence, 3), /special characters|whole number/i);
  }
});

run("array page IDs are letters or whole numbers", () => {
  assert.deepEqual(simulateLFU(["a", 10, "B"], 2).sequence, ["A", "10", "B"]);
  for (const sequence of [[], [-1], [1.5], ["A", 2.5], ["10.5"], ["AB"], ["A B"], [""], ["?"], ["\u00e9"]]) {
    assert.throws(() => simulateLFU(sequence, 3), /letter A-Z or a whole number/i);
  }
});

run("reference limit counts parsed page IDs", () => {
  assert.equal(parseReferenceSequence(Array(100).fill("25").join(", ")).length, 100);
  assert.throws(() => parseReferenceSequence(Array(101).fill("10").join(" ")), /100 page references/);
});

run("frame count remains numeric and restricted to 1 through 10", () => {
  for (const frames of [1, 3, 10, "3"]) assert.equal(validateFrameCount(frames), Number(frames));
  for (const frames of [0, 11, 1.5, "", "abc", "A", NaN, Infinity]) {
    assert.throws(() => validateFrameCount(frames), /whole number from 1 to 10/);
  }
});

run("backward navigation can restore prior frame snapshots", () => {
  const result = simulateLFU(["A", "10", "A", "B"], 2);
  const afterStepThree = result.history[2].frames;
  const afterStepFour = result.history[3].frames;
  assert.deepEqual(afterStepThree.map((frame) => frame && [frame.page, frame.frequency]), [["A", 2], ["10", 1]]);
  assert.notDeepEqual(afterStepThree, afterStepFour);
  assert.deepEqual(result.history[2].frames, afterStepThree);
});

console.log("All LFU algorithm checks passed.");

