(function (root) {
  "use strict";

  function parseReferenceSequence(value, maxLength = 100) {
    if (typeof value !== "string" || !value.trim()) {
      throw new Error("Enter a page reference sequence.");
    }
    const input = value.trim();
    if (!/^\d+(?:\s*,\s*\d+|\s+\d+)*$/.test(input)) {
      throw new Error("Use positive whole page numbers separated by commas or spaces.");
    }
    const sequence = input.split(/[\s,]+/).map(Number);
    if (sequence.length > maxLength) {
      throw new Error(`Use no more than ${maxLength} page references.`);
    }
    if (sequence.some((page) => !Number.isSafeInteger(page) || page < 1 || page > 99999)) {
      throw new Error("Page numbers must be whole numbers from 1 to 99,999.");
    }
    return sequence;
  }

  function validateFrameCount(frameCount) {
    const frames = typeof frameCount === "number" ? frameCount : Number(frameCount);
    if (!Number.isInteger(frames) || frames < 1 || frames > 10) {
      throw new Error("Memory frames must be a whole number from 1 to 10.");
    }
    return frames;
  }

  function cloneFrames(frames) {
    return frames.map((frame) => frame ? { ...frame } : null);
  }

  function simulateLFU(sequence, frameCount) {
    const pages = Array.isArray(sequence) ? sequence.slice() : parseReferenceSequence(sequence);
    if (!pages.length || pages.some((page) => !Number.isSafeInteger(page) || page < 1 || page > 99999)) {
      throw new Error("The sequence must contain positive whole page numbers.");
    }
    if (pages.length > 100) throw new Error("Use no more than 100 page references.");

    const capacity = validateFrameCount(frameCount);
    const frames = Array(capacity).fill(null);
    const history = [];
    let hits = 0;
    let faults = 0;
    let replacements = 0;
    let loadOrder = 0;

    pages.forEach((request, index) => {
      const priorFrames = cloneFrames(frames);
      const residentIndex = frames.findIndex((frame) => frame && frame.page === request);
      let outcome;
      let evicted = null;
      let selectedFrame = -1;
      let reason;

      if (residentIndex !== -1) {
        outcome = "hit";
        hits += 1;
        selectedFrame = residentIndex;
        frames[residentIndex].frequency += 1;
        reason = `Page ${request} is already in memory, so its frequency increases to ${frames[residentIndex].frequency}.`;
      } else {
        outcome = "fault";
        faults += 1;
        selectedFrame = frames.findIndex((frame) => frame === null);
        if (selectedFrame === -1) {
          const candidates = frames
            .map((frame, frameIndex) => ({ frame, frameIndex }))
            .sort((a, b) => a.frame.frequency - b.frame.frequency || a.frame.loadOrder - b.frame.loadOrder);
          selectedFrame = candidates[0].frameIndex;
          evicted = { ...frames[selectedFrame] };
          replacements += 1;
          outcome = "replacement";
          reason = `Page ${request} is not in memory. Page ${evicted.page} has the lowest frequency (${evicted.frequency}) and is evicted${candidates.filter((item) => item.frame.frequency === evicted.frequency).length > 1 ? "; FIFO selects the page loaded earliest" : ""}.`;
        } else {
          reason = `Page ${request} is not in memory. It is loaded into empty frame ${selectedFrame + 1}.`;
        }
        frames[selectedFrame] = { page: request, frequency: 1, loadOrder: loadOrder++ };
      }

      history.push({
        step: index + 1,
        request,
        outcome,
        evicted: evicted ? evicted.page : null,
        selectedFrame,
        frames: cloneFrames(frames),
        priorFrames,
        frequencies: frames.map((frame) => frame ? frame.frequency : null),
        hits,
        faults,
        replacements,
        hitRatio: hits / (index + 1),
        reason
      });
    });

    return {
      sequence: pages,
      frameCount: capacity,
      history,
      totals: {
        hits,
        faults,
        replacements,
        hitRatio: hits / pages.length,
        faultRatio: faults / pages.length
      },
      finalFrames: cloneFrames(frames)
    };
  }

  const api = { parseReferenceSequence, validateFrameCount, simulateLFU };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.LFU = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

