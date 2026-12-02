const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'script.js'), 'utf8');
const start = script.indexOf('const antiCheatSystem = {');
const end = script.indexOf('\n};', start);
assert(start !== -1 && end !== -1, 'anti-cheat system definition should exist');
const antiCheatDefinition = script.slice(start, end + 3);

function createSystem(overrides = {}) {
    const context = {
        document: { visibilityState: 'visible' },
        examStarted: true,
        examSubmitted: false,
        setTimeout: () => 0,
        console,
        ...overrides
    };
    const system = vm.runInNewContext(`${antiCheatDefinition}; antiCheatSystem`, context);
    return { system, context };
}

async function run() {
    const warnings = [];
    const submissions = [];
    const { system, context } = createSystem();
    system.navigationPreventionActive = true;
    system.showCheatWarningModal = (...args) => warnings.push(args);
    system.autoSubmitExam = reason => submissions.push(reason);

    for (let attempt = 1; attempt <= 3; attempt++) {
        context.document.visibilityState = 'hidden';
        system.handleVisibilityChange();
        system.handleVisibilityChange();
        assert.strictEqual(system.navigationAttemptCount, attempt);
        assert.strictEqual(submissions.length, 0, 'leaving the page must not submit');
        context.document.visibilityState = 'visible';
        system.handleVisibilityChange();
        assert.strictEqual(system.navigationAttemptCount, attempt);
        assert.strictEqual(submissions.length, attempt === 3 ? 1 : 0);
    }

    assert.strictEqual(warnings.length, 2, 'the first two returns should only show warnings');
    assert.strictEqual(warnings[0][1], 2);
    assert.strictEqual(warnings[1][1], 1);
    assert.strictEqual(submissions[0], 'تم اكتشاف العديد من محاولات الغش');

    let finishCalls = 0;
    const pendingDocument = { visibilityState: 'hidden' };
    const pending = createSystem({
        document: pendingDocument,
        finishQuiz: async () => { finishCalls++; }
    });
    const pendingSystem = pending.system;
    await pendingSystem.performAutoSubmission(null);
    assert.strictEqual(finishCalls, 0, 'submission should wait while the page is hidden');
    assert.strictEqual(pendingSystem.autoSubmissionPending, true);
    pending.context.document.visibilityState = 'visible';
    pendingSystem.handleVisibilityChange();
    await Promise.resolve();
    assert.strictEqual(finishCalls, 1, 'submission should proceed after returning to the page');
    console.log('Anti-cheat navigation threshold and visibility behavior passed');
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
