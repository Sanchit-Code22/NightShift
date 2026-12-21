// Used by "git bisect run": build the current commit and run the repro test.
// Usage: node test-commit.js   (the workspace is the current folder, which git bisect run sets; settings come from CREW_PROJECT_JSON and CREW_SPEC_JSON)
import { reproOnce } from './project.js';

const project = JSON.parse(process.env.CREW_PROJECT_JSON);
const spec = JSON.parse(process.env.CREW_SPEC_JSON);
process.exit(reproOnce(project, process.cwd(), spec).code);
