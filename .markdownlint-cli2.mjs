import { createJiti } from 'jiti';
const jiti = createJiti(import.meta.url);
const { config } = await jiti.import('./.markdownlint-cli2.mts');
export default config;
