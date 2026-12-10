import path from 'node:path';
process.env.PATH=path.dirname(process.execPath)+path.delimiter+process.env.PATH;
await import('file:///C:/Users/user/.codex/plugins/cache/openai-curated-remote/sites/1.2.5/scripts/build-site.mjs');

