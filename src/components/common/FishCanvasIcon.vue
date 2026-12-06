<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import type { GlowColor, SpeciesProfile } from '@/domain/types';
import { atlas } from '@/stores/useAquariumStore';

const props = withDefaults(
  defineProps<{
    species: SpeciesProfile;
    variant?: number;
    colorVariant?: number;
    glowColor?: GlowColor;
  }>(),
  {
    variant: 2,
    colorVariant: 0,
    glowColor: undefined,
  },
);

const canvasRef = ref<HTMLCanvasElement | null>(null);

function paint() {
  if (!canvasRef.value) return;
  atlas.drawFishIcon(canvasRef.value, props.species, props.variant, props.colorVariant, props.glowColor);
}

onMounted(paint);
watch(() => [props.species.id, props.variant, props.colorVariant, props.glowColor], paint);
</script>

<template>
  <canvas
    ref="canvasRef"
    class="fish-icon"
    :class="{ glowing: Boolean(glowColor) }"
    :data-glow-color="glowColor || undefined"
    width="120"
    height="84"
    aria-hidden="true"
  />
</template>
