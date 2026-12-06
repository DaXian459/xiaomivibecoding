import { cpSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// These classic scripts share global bindings. The worker and runtime-loaded
// media also depend on their original relative paths.
const runtimeFiles = [
  'economy.js', 'species-data.js', 'tank-motion.js', 'motion-runtime.js', 'motion-worker.js',
  'sound.js', 'marine.js', 'freshwater-gl.js', 'tank-scenery.js', 'app.js',
  'assets', 'fish-sprites.svg', 'water-plants.svg',
]

export default defineConfig({
  base: './',
  plugins: [{
    name: 'aquarium-runtime-files',
    writeBundle({ dir }) {
      for (const file of runtimeFiles) {
        cpSync(file, resolve(dir, file), { recursive: true })
      }
    },
  }],
})
