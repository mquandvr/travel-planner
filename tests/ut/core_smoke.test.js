const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

test('Project has AGENTS.md with Gemini 4 roles, skills, and accessibility standards', () => {
    const agents = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
    assert.match(agents, /Hydrogen.*Neon.*Carbon.*Argon/);
    assert.match(agents, /outline:\s*2px solid transparent/);
    assert.ok(fs.existsSync(path.join(ROOT, '.agents/skills/project-engineering/SKILL.md')));
    assert.ok(fs.existsSync(path.join(ROOT, '.agents/skills/project-browser-qa/SKILL.md')));
});
