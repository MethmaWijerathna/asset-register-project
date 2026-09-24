import {defineConfig} from 'vitest/config';

export default defineConfig({
 root:'src',
 test:{environment:'jsdom',include:['features/*.test.jsx']}
});
