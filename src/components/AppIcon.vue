<template>
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="paths[name]" /></svg>
</template>

<script>
const paths = {
  overview: 'M4 19V9M10 19V5M16 19v-7M21 19H3',
  analytics: 'M3 17l5-6 4 3 8-9M15 5h5v5',
  trades: 'M4 6h16M4 12h16M4 18h10',
  calendar: 'M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM4 10h16M9 3v4M15 3v4',
  sun: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z',
  copy: 'M10 8h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2',
  edit: 'M4 20h4L19 9l-4-4L4 16z',
  close: 'M6 6l12 12M18 6 6 18',
  prev: 'm14 6-6 6 6 6',
  next: 'm10 6 6 6-6 6',
  filter: 'M4 7h16M7 12h10M10 17h4',
  play: 'M8 5l11 7-11 7z',
  pause: 'M9 5v14M15 5v14',
};

export default {
  name: 'AppIcon',
  props: {
    name: { type: String, required: true },
  },
  setup: () => ({ paths }),
};
</script>
