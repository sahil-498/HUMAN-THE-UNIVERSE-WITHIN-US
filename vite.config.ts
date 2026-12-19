import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  build: {
    copyPublicDir: mode !== 'pages',
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-rendering': ['react', 'react-dom/client', 'zustand', '@react-three/fiber'],
          'vendor-three': ['three'],
          'vendor-motion': ['motion/react'],
          'vendor-schema': ['zod'],
          'vendor-geometry': ['three-mesh-bvh', 'three/addons/loaders/GLTFLoader.js',
            'three/addons/libs/meshopt_decoder.module.js'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts', 'tests/unit/**/*.test.tsx'],
    globals: false,
  },
}));
