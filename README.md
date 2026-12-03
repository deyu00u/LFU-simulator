# LFU Visualizer · CSP108 Group 7

A browser-only Least Frequently Used (LFU) page replacement simulator. The interface follows the supplied Figma overview, simulator, and results screens. It uses vanilla HTML, CSS, and JavaScript, with no backend or runtime dependencies.

## Run locally

Open `index.html` in a modern browser. The default sequence is `B, E, A, R, B, A, R, E, B, E, A, R, S` with 3 memory frames.

To run the algorithm checks with Node.js:

```sh
node test.js
```

## Use the simulator

1. Enter individual ASCII letters A–Z separated by commas or spaces, or a continuous sequence such as `BEARBAREBEARS`, then choose 1–10 frames. Lowercase input is converted to uppercase. Digits, other special characters, and empty comma entries are rejected; the limit is 100 page references.
2. Select **Apply & reset** to validate the inputs and prepare a fresh run.
3. Use **Next step**, **Previous**, **Play/Pause**, or **Reset**. Choose 0.5×, 1×, or 2× playback speed.
4. Open **Results** to review the complete step history and final totals. **Run again** returns to step zero.

## Algorithm rules

- A page already in memory is a hit; its frequency increases by one.
- A missing page is a fault. If an empty frame exists, the page is loaded there.
- If memory is full, the resident page with the lowest frequency is evicted.
- Equal frequencies are resolved with FIFO: evict the page that entered memory earliest. A hit does not change its FIFO arrival order.
- Every newly loaded page, including a replacement page, starts at frequency 1.

The simulator precomputes each step and displays snapshots, making backward navigation deterministic. No real system memory is changed.

## Files

- `index.html` — page structure and interface
- `style.css` — responsive dark theme and state animations
- `script.js` — input handling, controls, rendering, history, and results
- `lfu.js` — standalone validation and LFU algorithm module
- `test.js` — Node.js assertion checks for the core algorithm
