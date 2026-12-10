// CI-compatible local entry: no media test or private backdrop.
process.argv[2] ||= '390';
process.argv[3] ||= '844';
process.argv.push('greetingOnly','publicSafe');
await import('./check-v32-portrait.mjs');