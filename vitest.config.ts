import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // 제타 DOM을 다루는 코드를 브라우저 없이 테스트하기 위해 jsdom을 쓴다
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
});
