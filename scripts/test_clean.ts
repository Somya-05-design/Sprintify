import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { cleanTasks } from '../src/lib/clean';

function runTest() {
  console.log("Running cleanTasks unit test...");
  
  const seedPath = path.join(__dirname, '../src/data/tasks.json');
  const tasksRaw = fs.readFileSync(seedPath, 'utf8');
  const tasks = JSON.parse(tasksRaw);

  const result = cleanTasks(tasks);

  console.log(`- Issues Fixed: ${result.issuesFixed}`);
  console.log(`- Tasks Loaded: ${result.tasksLoaded}`);

  try {
    assert.strictEqual(result.issuesFixed, 13, "Expected exactly 13 issues fixed.");
    assert.strictEqual(result.tasksLoaded, 37, "Expected exactly 37 tasks loaded.");
    console.log("✅ test_clean passes successfully!");
    process.exit(0);
  } catch (err: any) {
    console.error("❌ test_clean failed!");
    console.error(err.message);
    process.exit(1);
  }
}

runTest();
