(function () {
  "use strict";

  const DEFAULT_SEQUENCE = "A, B, C, A, A, B, 10, B, 25, A";
  const $ = (selector) => document.querySelector(selector);
  const elements = {
    form: $("#setup-form"), sequence: $("#sequence-input"), frameCount: $("#frames-input"), error: $("#setup-error"),
    hits: $("#stat-hits"), hitDetail: $("#stat-hit-detail"), faults: $("#stat-faults"), replacements: $("#stat-replacements"),
    progress: $("#stat-progress"), current: $("#stat-current"), strip: $("#sequence-strip"), request: $("#current-request"),
    memory: $("#memory-grid"), event: $("#event-content"), stepLabel: $("#step-label"), previous: $("#previous-button"),
    play: $("#play-button"), next: $("#next-button"), reset: $("#reset-button"), speed: $("#speed-select"), history: $("#history-body")
  };

  let simulation = LFU.simulateLFU(LFU.parseReferenceSequence(DEFAULT_SEQUENCE), 3);
  let cursor = 0;
  let timer = null;

  function eventAtCursor() {
    return cursor > 0 ? simulation.history[cursor - 1] : null;
  }

  function currentFrames() {
    const event = eventAtCursor();
    return event ? event.frames : Array(simulation.frameCount).fill(null);
  }

  function setPlaying(playing) {
    if (timer) window.clearInterval(timer);
    timer = null;
    elements.play.textContent = playing ? "Pause" : "Play";
    elements.play.setAttribute("aria-pressed", String(playing));
    if (playing) {
      if (cursor >= simulation.sequence.length) cursor = 0;
      render();
      timer = window.setInterval(() => {
        if (cursor >= simulation.sequence.length) {
          setPlaying(false);
          return;
        }
        cursor += 1;
        render();
        if (cursor >= simulation.sequence.length) setPlaying(false);
      }, Number(elements.speed.value));
    }
  }

  function resetSimulation() {
    setPlaying(false);
    cursor = 0;
    render();
  }

  function formatPageList(values) {
    return values.map((value) => value === null ? "-" : value).join(" / ");
  }

  function renderStrip() {
    const activeIndex = cursor < simulation.sequence.length ? cursor : simulation.sequence.length - 1;
    elements.strip.innerHTML = simulation.sequence.map((page, index) => {
      const processed = index < cursor;
      const event = processed ? simulation.history[index] : null;
      const state = index === activeIndex ? "active" : processed ? "processed" : "future";
      const outcome = event ? ` ${event.outcome}` : "";
      const label = `Reference ${index + 1}: page ${page}${event ? `, ${event.outcome}` : ""}${index === activeIndex ? ", current" : ""}`;
      return `<span class="sequence-cell ${state}${outcome}" aria-label="${label}" title="${label}">${page}</span>`;
    }).join("");
    if (cursor === 0) elements.request.textContent = `NEXT REQUEST: PAGE ${simulation.sequence[0]}`;
    else if (cursor < simulation.sequence.length) elements.request.textContent = `CURRENT REQUEST: PAGE ${simulation.sequence[cursor - 1]}  -  STEP ${String(cursor).padStart(2, "0")}`;
    else elements.request.textContent = "SIMULATION COMPLETE";
    elements.stepLabel.textContent = cursor === 0 ? "READY" : `STEP ${String(cursor).padStart(2, "0")} / ${simulation.sequence.length}`;
  }

  function renderMemory() {
    const event = eventAtCursor();
    elements.memory.innerHTML = currentFrames().map((frame, index) => {
      const selected = event && event.selectedFrame === index;
      const classes = ["frame-card", frame ? "occupied" : "empty"];
      if (selected && event.outcome === "hit") classes.push("is-hit");
      if (selected && event.outcome === "fault") classes.push("is-fault", "is-entering");
      if (selected && event.outcome === "replacement") classes.push("is-replacement", "is-entering");
      const state = !frame ? "Empty" : !selected ? "Retained" : event.outcome === "hit" ? "Hit - frequency +1" : event.outcome === "replacement" ? `Loaded - replaced ${event.evicted}` : "Loaded into empty frame";
      const evictedAttr = selected && event.outcome === "replacement" ? ` data-evicted="${event.evicted}"` : "";
      return `<article class="${classes.join(" ")}"${evictedAttr} aria-label="Frame ${index + 1}${frame ? `, page ${frame.page}, frequency ${frame.frequency}` : ", empty"}">
        <span class="frame-name">FRAME ${String(index + 1).padStart(2, "0")}</span>
        <strong class="page-number">${frame ? frame.page : "-"}</strong>
        <span class="frequency">${frame ? `Frequency: ${frame.frequency}` : "No page loaded"}</span>
        <span class="frame-state">${state}</span>
      </article>`;
    }).join("");
  }

  function renderLiveStats() {
    const event = eventAtCursor();
    const totals = event || { hits: 0, faults: 0, replacements: 0 };
    const processed = cursor;
    const hitPercent = processed ? (totals.hits / processed * 100).toFixed(1).replace(/\.0$/, "") : "0";
    elements.hits.textContent = totals.hits;
    elements.hitDetail.textContent = `${hitPercent}% of processed pages`;
    elements.faults.textContent = totals.faults;
    elements.replacements.textContent = totals.replacements;
    elements.progress.textContent = `${processed} / ${simulation.sequence.length}`;
    elements.current.textContent = processed ? (cursor < simulation.sequence.length ? `Next reference: ${simulation.sequence[cursor]}` : "Simulation complete") : "Ready to start";
    elements.previous.disabled = cursor === 0;
    elements.next.disabled = cursor >= simulation.sequence.length;
  }

  function renderEvent() {
    const event = eventAtCursor();
    if (!event) {
      elements.event.innerHTML = `<div class="event-type">READY TO SIMULATE</div><p class="event-strong">The first request is page ${simulation.sequence[0]}.</p><p>Memory starts empty with ${simulation.frameCount} ${simulation.frameCount === 1 ? "frame" : "frames"}.</p><h3>Rule</h3><p>Hits increase frequency. Faults load a page with frequency 1.</p>`;
      return;
    }

    const title = event.outcome === "hit" ? "PAGE HIT" : event.outcome === "replacement" ? "PAGE FAULT + REPLACEMENT" : "PAGE FAULT";
    const candidates = event.priorFrames.filter(Boolean).map((frame) => {
      const isVictim = event.evicted === frame.page;
      return `<div class="${isVictim ? "victim" : ""}">Page ${frame.page}  -  frequency ${frame.frequency}${isVictim ? "  (lowest frequency)" : ""}</div>`;
    }).join("");
    elements.event.innerHTML = `<div class="event-type ${event.outcome}">${title}</div>
      <p class="event-strong">${event.outcome === "hit" ? `Page ${event.request} is already in memory.` : `Page ${event.request} is not in memory.`}</p>
      <p>${event.outcome === "hit" ? "Record a hit and increase its access frequency by one." : event.evicted === null ? "An empty frame is available, so no page needs to leave." : "All memory frames are occupied."}</p>
      ${event.priorFrames.some(Boolean) ? `<h3>${event.evicted === null && event.outcome !== "hit" ? "Before loading" : "Before replacement"}</h3><div class="victim-list">${candidates}</div>` : ""}
      <h3>${event.outcome === "hit" ? "Updated frequency" : event.evicted === null ? "Load page" : "Replacement decision"}</h3>
      <p class="event-strong">${event.reason}</p>
      ${event.outcome === "hit" ? `<p>Page ${event.request} now has frequency ${event.frames[event.selectedFrame].frequency}.</p>` : `<p>New pages always start at frequency 1.</p>`}`;
  }

  function renderResultStats() {
    const totals = simulation.totals;
    const evicted = simulation.history.filter((item) => item.evicted !== null).map((item) => item.evicted);
    const hitPercent = (totals.hitRatio * 100).toFixed(0);
    const faultPercent = (totals.faultRatio * 100).toFixed(0);
    $("#results-subtitle").textContent = `${simulation.sequence.length} page references - ${simulation.frameCount} memory ${simulation.frameCount === 1 ? "frame" : "frames"} - LFU + FIFO tie-breaker`;
    $("#result-hits").textContent = totals.hits;
    $("#result-hit-ratio").textContent = `${hitPercent}% hit ratio`;
    $("#result-faults").textContent = totals.faults;
    $("#result-fault-ratio").textContent = `${faultPercent}% fault ratio`;
    $("#result-replacements").textContent = totals.replacements;
    $("#result-evicted").textContent = evicted.length ? `Pages ${evicted.join(" and ")} evicted` : "No pages evicted";
    $("#result-references").textContent = `${cursor} / ${simulation.sequence.length}`;
    $("#result-complete").textContent = cursor === simulation.sequence.length ? "Simulation complete" : "Full run totals";
    elements.history.innerHTML = simulation.history.map((item, index) => {
      const frames = formatPageList(item.frames.map((frame) => frame ? frame.page : null));
      const frequencies = formatPageList(item.frames.map((frame) => frame ? frame.frequency : null));
      const outcome = item.outcome === "replacement" ? "Fault - replace" : item.outcome === "fault" ? "Fault" : "Hit";
      const eventClass = item.outcome === "hit" ? "event-hit" : item.outcome === "replacement" ? "event-replacement" : "event-fault";
      return `<tr class="${index + 1 === cursor ? "current-row" : ""}"><td>${String(item.step).padStart(2, "0")}</td><td>${item.request}</td><td>${frames}</td><td>${frequencies}</td><td class="${eventClass}">${outcome}</td><td>${item.evicted === null ? "-" : item.evicted}</td></tr>`;
    }).join("");
  }

  function renderNavigation() {
    const hash = window.location.hash.slice(1) || "overview";
    document.querySelectorAll("[data-nav]").forEach((link) => {
      if (link.dataset.nav === hash) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }

  function render() {
    renderStrip();
    renderMemory();
    renderLiveStats();
    renderEvent();
    renderResultStats();
    renderNavigation();
  }

  elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      const sequence = LFU.parseReferenceSequence(elements.sequence.value);
      const frameCount = LFU.validateFrameCount(elements.frameCount.value);
      simulation = LFU.simulateLFU(sequence, frameCount);
      elements.sequence.value = sequence.join(", ");
      elements.error.textContent = "";
      elements.sequence.removeAttribute("aria-invalid");
      elements.frameCount.removeAttribute("aria-invalid");
      resetSimulation();
    } catch (error) {
      elements.error.textContent = error.message;
      elements.sequence.setAttribute("aria-invalid", "true");
      elements.frameCount.setAttribute("aria-invalid", "true");
    }
  });

  elements.next.addEventListener("click", () => {
    setPlaying(false);
    if (cursor < simulation.sequence.length) {
      cursor += 1;
      render();
    }
  });
  elements.previous.addEventListener("click", () => {
    setPlaying(false);
    if (cursor > 0) {
      cursor -= 1;
      render();
    }
  });
  elements.reset.addEventListener("click", resetSimulation);
  elements.play.addEventListener("click", () => {
    if (timer) setPlaying(false);
    else setPlaying(true);
  });
  elements.speed.addEventListener("change", () => {
    if (timer) setPlaying(true);
  });
  $("#run-again-button").addEventListener("click", () => {
    resetSimulation();
    window.location.hash = "simulator";
    $("#simulator").scrollIntoView({ behavior: "smooth" });
  });
  window.addEventListener("hashchange", renderNavigation);

  render();
})();

