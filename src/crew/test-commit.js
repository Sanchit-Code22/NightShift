// Used by "git bisect run": build the current commit and run the repro test.
// Usage: node test-commit.js <workspace>   (settings come from CREW_PROJECT_JSON and CREW_SPEC_JSON)
import { reproOnce } from './project.js';

const project = JSON.parse(process.env.CREW_PROJECT_JSON);
const spec = JSON.parse(process.env.CREW_SPEC_JSON);
process.exit(reproOnce(project, process.argv[2], spec).code);
