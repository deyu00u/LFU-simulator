"use strict";

const assert = require("node:assert/strict");
const { parseReferenceSequence, validateFrameCount, simulateLFU } = require("./lfu.js");

function run(name, test) {
  test();
  console.log(`✓ ${name}`);
}

run("default letter sequence: totals, memory, and frequencies", () => {
  const result = simulateLFU("B, E, A, R, B, A, R, E, B, E, A, R, S", 3);
  assert.equal(result.totals.hits, 4);
  assert.equal(result.totals.faults, 9);
  assert.equal(result.totals.replacements, 6);
  assert.equal(result.totals.hitRatio, 4 / 13);
  assert.deepEqual(result.finalFrames.map((frame) => frame.page), ["R", "S", "A"]);
  assert.deepEqual(result.finalFrames.map((frame) => frame.frequency), [3, 1, 3]);
  assert.deepEqual(result.history.filter((step) => step.evicted !== null).map((step) => step.evicted), ["B", "E", "B", "E", "B", "E"]);
});

run("original algorithm example keeps its totals when pages use letters", () => {
  const result = simulateLFU("A B C A A B D B E A", 3);
  assert.equal(result.totals.hits, 5);
  assert.equal(result.totals.faults, 5);
  assert.equal(result.totals.replacements, 2);
  assert.equal(result.totals.hitRatio, 0.5);
  assert.deepEqual(result.finalFrames.map((frame) => frame.page), ["A", "B", "E"]);
  assert.deepEqual(result.finalFrames.map((frame) => frame.frequency), [4, 3, 1]);
});

run("FIFO breaks equal-frequency ties by earliest load", () => {
  const result = simulateLFU(["A", "B", "C"], 2);
  assert.equal(result.history[2].evicted, "A");
  assert.deepEqual(result.finalFrames.map((frame) => frame.page), ["C", "B"]);
});

run("hits do not change FIFO arrival order when frequencies tie", () => {
  const result = simulateLFU("ABBAC", 2);
  assert.deepEqual(result.history[3].frequencies, [2, 2]);
  assert.equal(result.history[4].evicted, "A");
  assert.match(result.history[4].reason, /FIFO/);
});

run("repeated page hits increment frequency", () => {
  const result = simulateLFU(["G", "G", "G", "G"], 2);
  assert.equal(result.totals.faults, 1);
  assert.equal(result.totals.hits, 3);
  assert.equal(result.finalFrames[0].frequency, 4);
});

run("a previously evicted page reloads with frequency one", () => {
  const result = simulateLFU("AABBCA", 2);
  assert.equal(result.history[3].frames[0].frequency, 2);
  assert.equal(result.history[4].evicted, "A");
  assert.equal(result.history[5].frames.find((frame) => frame.page === "A").frequency, 1);
});

run("single-frame memory counts faults, replacement, and hits", () => {
  const result = simulateLFU(["A", "B", "B"], 1);
  assert.equal(result.totals.hits, 1);
  assert.equal(result.totals.faults, 2);
  assert.equal(result.totals.replacements, 1);
  assert.deepEqual(result.finalFrames.map((frame) => [frame.page, frame.frequency]), [["B", 2]]);
});

run("backward navigation uses independent earlier memory snapshots", () => {
  const result = simulateLFU(["A", "B", "A", "C"], 2);
  let cursor = 4;
  const displayedAtFour = result.history[cursor - 1].frames;
  cursor -= 1;
  const displayedAfterPrevious = result.history[cursor - 1].frames;
  assert.deepEqual(displayedAfterPrevious.map((frame) => [frame.page, frame.frequency]), [["A", 2], ["B", 1]]);
  assert.notDeepEqual(displayedAfterPrevious, displayedAtFour);
  cursor += 1;
  assert.deepEqual(result.history[cursor - 1].frames, displayedAtFour);
  assert.equal(result.history[0].frames[0].frequency, 1);
  assert.notEqual(result.history[2].frames[0], result.history[3].frames[0]);
});

run("sequence input accepts comma, whitespace, contiguous, and mixed letters", () => {
  const expected = ["B", "E", "A", "R"];
  for (const sequence of ["B,E,A,R", " B E  A R ", "B\tE\nA\r\nR", "BEAR", "BE, A R"]) {
    assert.deepEqual(parseReferenceSequence(sequence), expected);
  }
  assert.deepEqual(parseReferenceSequence("BEARBAREBEARS"), "BEARBAREBEARS".split(""));
});

run("all ASCII letters are accepted and lowercase becomes uppercase", () => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  assert.deepEqual(parseReferenceSequence(alphabet), alphabet.split(""));
  assert.deepEqual(parseReferenceSequence(alphabet.toLowerCase()), alphabet.split(""));
  assert.deepEqual(parseReferenceSequence("bE, a r"), ["B", "E", "A", "R"]);
});

run("string and array simulation normalize letters without changing caller input", () => {
  const pages = ["b", "E", "a", "R", "b"];
  const original = pages.slice();
  const fromArray = simulateLFU(pages, "3");
  const fromString = simulateLFU("bE a,Rb", 3);
  assert.deepEqual(fromArray, fromString);
  assert.deepEqual(fromArray.sequence, ["B", "E", "A", "R", "B"]);
  assert.deepEqual(pages, original);
  assert.notEqual(fromArray.sequence, pages);
  assert.equal(fromArray.frameCount, 3);
});

run("empty inputs and malformed comma separators are rejected", () => {
  for (const sequence of ["", " \t\n", null, undefined, 123]) {
    assert.throws(() => parseReferenceSequence(sequence), /sequence/i);
  }
  for (const sequence of [",", "A,,B", "A, ,B", ",A", "A,"]) {
    assert.throws(() => parseReferenceSequence(sequence), /letter/i);
  }
});

run("digits, punctuation, and non-ASCII characters are rejected before uppercase conversion", () => {
  for (const sequence of ["0", "123", "A1B", "A, 2", "-A", "A.B", "A;B", "A_B", "<script>", "ß", "ſ", "ı", "ﬀ", "é", "Ａ", "Α", "А", "😀"]) {
    assert.throws(() => parseReferenceSequence(sequence), /letter/i, sequence);
    assert.throws(() => simulateLFU(sequence, 3), /letter/i, sequence);
  }
});

run("array references must each contain exactly one ASCII letter", () => {
  for (const sequence of [[], Array(2), [1], ["A", 2], ["1"], ["AB"], ["A B"], ["A,B"], ["A\n"], [""], [" "], [null], [undefined], [true], ["ß"], ["ſ"], ["ı"], ["ﬀ"], ["é"], ["Ａ"], ["😀"]]) {
    assert.throws(() => simulateLFU(sequence, 3), /letter/i);
  }
});

run("reference limits count individual letters instead of groups or separators", () => {
  assert.equal(parseReferenceSequence("a".repeat(100)).length, 100);
  assert.equal(parseReferenceSequence(Array(100).fill("a").join(", ")).length, 100);
  assert.equal(simulateLFU(Array(100).fill("a"), 3).sequence.length, 100);
  for (const sequence of ["A".repeat(101), Array(101).fill("A").join(", ")]) {
    assert.throws(() => parseReferenceSequence(sequence), /100 page references/);
    assert.throws(() => simulateLFU(sequence, 3), /100 page references/);
  }
  assert.throws(() => simulateLFU(Array(101).fill("A"), 3), /100 page references/);
  assert.deepEqual(parseReferenceSequence("aB", 2), ["A", "B"]);
  assert.throws(() => parseReferenceSequence("abc", 2), /2 page references/);
});

run("memory frame counts remain numeric and keep their validation", () => {
  for (const frames of [1, 3, 10, "3"]) {
    assert.equal(validateFrameCount(frames), Number(frames));
  }
  for (const frames of [0, 11, 1.5, "", "abc", "A", NaN, Infinity]) {
    assert.throws(() => validateFrameCount(frames), /whole number from 1 to 10/);
  }
});

console.log("All LFU algorithm checks passed.");
