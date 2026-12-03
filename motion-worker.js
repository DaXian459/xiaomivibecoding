"use strict";
importScripts("tank-motion.js");
const engines = new Map();
self.onmessage = ({ data }) => {
  if (data.config) {
    engines.set(data.engine, TankMotion.create(data.config));
    return;
  }
  const rows = engines.get(data.engine).steerBatch(data.state, data.pointer, data.start, data.end);
  self.postMessage({ id: data.id, rows });
};
