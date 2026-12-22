import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..');

async function read(relative: string): Promise<string> {
  return readFile(path.join(root, relative), 'utf8');
}

async function markdownFiles(directory: string): Promise<string[]> {
  const entries = await readdir(path.join(root, directory), { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const relative = `${directory}/${entry.name}`;
    if (entry.isDirectory()) files.push(...await markdownFiles(relative));
    else if (entry.name.endsWith('.md')) files.push(relative);
  }
  return files;
}

test('agent-facing instructions never reintroduce the old multimodal-first policy wording', async () => {
  const agentFacing = [
    'shared/game-contract.ts',
    'shared/capability-tools.ts',
    'shared/opendesign-kernel-tools.ts',
    'shared/workflow.ts',
    'game-projects.ts',
    'gateway/super-agent.ts',
    'studio/src/motion/mcpCapabilities.ts',
    ...await markdownFiles('skills/openmotion-game'),
    ...await markdownFiles('skills/opendesign/references/game'),
    ...await markdownFiles('skills-v2/game'),
  ];
  const forbidden = [
    /Multimodal-First/i,
    /default multimodal packs/i,
    /default multimodal asset packs/i,
    /Generate real assets first/i,
    /Multimodal-first honoured/i,
  ];
  for (const relative of agentFacing) {
    const content = await read(relative);
    for (const pattern of forbidden) {
      assert.doesNotMatch(content, pattern, `${relative} must not contain old policy wording ${pattern}`);
    }
  }
});

test('the single free-first decision chain appears across every key Game Studio entry point', async () => {
  const chainFiles = [
    'shared/game-contract.ts',
    'skills/opendesign/references/game/start.md',
    'skills/openmotion-game/SKILL.md',
    'skills/openmotion-game/references/game-model-sourcing.md',
    'skills-v2/game/SKILL.md',
    'skills-v2/game/references/game-model-sourcing.md',
  ];
  for (const relative of chainFiles) {
    const content = await read(relative);
    assert.match(content, /explicit user request/i, `${relative} must start the asset decision order with explicit user request`);
    assert.match(content, /safe external free assets/i, `${relative} must place safe external free assets before generation`);
    assert.ok(content.indexOf('explicit user request') < content.indexOf('safe external free assets'), `${relative} must order explicit user request before free assets`);
    assert.match(content, /free-first/i, `${relative} must state the free-first rule`);
  }
  const freeFirstEntryPoints = [
    'gateway/super-agent.ts',
    'studio/src/motion/mcpCapabilities.ts',
    'skills/openmotion-game/references/review-rubric.md',
    'skills-v2/game/references/review-rubric.md',
    'skills/openmotion-game/references/game-stylization.md',
    'skills-v2/game/references/game-stylization.md',
    'skills/openmotion-game/references/game-audio.md',
    'skills-v2/game/references/game-audio.md',
    'skills/openmotion-game/references/game-2d-animation.md',
    'skills-v2/game/references/game-2d-animation.md',
  ];
  for (const relative of freeFirstEntryPoints) {
    const content = await read(relative);
    assert.match(content, /free-first/i, `${relative} must align with the free-first decision order`);
  }
});

test('free-first workflow rules are present: art contract, scorecard, confirmation, auto-adopt gate, audio scope, real-game verification', async () => {
  const { gameAssetInstructions } = await import('../shared/game-contract.ts');
  const docs = [
    ['game-contract', gameAssetInstructions],
    ['game/start', await read('skills/opendesign/references/game/start.md')],
    ['openmotion-game/SKILL.md', await read('skills/openmotion-game/SKILL.md')],
    ['game-model-sourcing.md', await read('skills/openmotion-game/references/game-model-sourcing.md')],
    ['skills-v2/game/SKILL.md', await read('skills-v2/game/SKILL.md')],
    ['skills-v2 game-model-sourcing.md', await read('skills-v2/game/references/game-model-sourcing.md')],
  ] as const;
  for (const [name, content] of docs) {
    assert.match(content, /6-line art contract/i, `${name} must require the 6-line art contract`);
    assert.match(content, /scorecard|score 0–2|0–2 scorecard/i, `${name} must include the candidate scorecard`);
    assert.match(content, /one[- ]time batch confirmation|ONE batch confirmation/i, `${name} must require one-time batch confirmation`);
    assert.match(content, /auto-adopt|auto-adopt silently/i, `${name} must describe server-gated CC0 auto-adopt`);
    assert.match(content, /WebAudio/i, `${name} must state audio fallback stays local`);
    assert.match(content, /no live external audio search/i, `${name} must not claim live external audio search`);
  }
  assert.match(gameAssetInstructions, />=?7\/10/, 'contract must keep the >=7/10 scorecard threshold');
  assert.match(gameAssetInstructions, /1280×720 and 390×844/, 'contract must verify in the real game at both viewports');
  assert.match(gameAssetInstructions, /never claim visual\/audio validation from metadata/i, 'contract must forbid metadata-only visual claims');
  assert.match(gameAssetInstructions, /non-blocking/i, 'contract must treat upgrade prompts as non-blocking when free assets suffice');
  assert.match(gameAssetInstructions, /profile|provider discovery|capability discovery/i, 'contract must gate generation discovery behind actually needing generation');
  assert.match(await read('gateway/super-agent.ts'), /non-blocking/i, 'Super Agent must keep the upgrade prompt non-blocking when free assets suffice');
});

test('new-game first-asset-action gate and asset-sourcing.json audit record stay aligned across entry points', async () => {
  const { gameAssetInstructions, gameAssetSourcingGateInstruction } = await import('../shared/game-contract.ts');
  assert.match(gameAssetSourcingGateInstruction, /first-asset-action gate/i);
  assert.match(gameAssetSourcingGateInstruction, /opendesign_catalog\(kind="models_2d"\|"models_3d"\|"textures", action="search"/);
  assert.match(gameAssetSourcingGateInstruction, /asset-sourcing\.json/);
  assert.match(gameAssetSourcingGateInstruction, /requestedByUser/);
  assert.match(gameAssetSourcingGateInstruction, /Procedural\/Canvas\/WebAudio art is allowed only after the search/i);
  assert.ok(gameAssetInstructions.startsWith(gameAssetSourcingGateInstruction), 'gameAssetInstructions must lead with the first-asset-action gate');

  const gateEntryPoints = [
    ['shared/game-contract.ts', await read('shared/game-contract.ts')],
    ['game/start', await read('skills/opendesign/references/game/start.md')],
    ['openmotion-game/SKILL.md', await read('skills/openmotion-game/SKILL.md')],
    ['openmotion-game game-model-sourcing.md', await read('skills/openmotion-game/references/game-model-sourcing.md')],
    ['skills-v2/game/SKILL.md', await read('skills-v2/game/SKILL.md')],
    ['skills-v2 game-model-sourcing.md', await read('skills-v2/game/references/game-model-sourcing.md')],
    ['studio/src/motion/mcpCapabilities.ts', await read('studio/src/motion/mcpCapabilities.ts')],
    ['shared/opendesign-kernel-tools.ts', await read('shared/opendesign-kernel-tools.ts')],
  ] as const;
  for (const [name, content] of gateEntryPoints) {
    assert.match(content, /first[- ]asset[- ]action/i, `${name} must state the first asset action gate`);
    assert.match(content, /asset-sourcing\.json/, `${name} must name the asset-sourcing.json audit record`);
  }
  const superAgent = await read('gateway/super-agent.ts');
  assert.ok((superAgent.match(/\$\{gameAssetSourcingPromptGateInstruction\}/g) || []).length >= 2, 'both Super Agent system prompts must include the gate');
  assert.match(superAgent, /gameAssetSourcingPromptGateInstruction/, 'Super Agent prompts must import and interpolate the shared prompt gate');
  assert.match((await import('../shared/game-contract.ts')).gameAssetSourcingPromptGateInstruction, /first asset action.*opendesign_catalog\(kind="models_2d"\|"models_3d"\|"textures", action="search"\).*asset-sourcing\.json/);
  const gameSuperAgent = await read('studio/src/motion/game/gameSuperAgent.ts');
  assert.match(gameSuperAgent, /gameAssetSourcingGateInstruction/, 'Game hidden instructions must include the sourcing gate note');
  assert.match(gameSuperAgent, /first-asset-action gate/, 'Game hidden instructions must detect whether the instruction already carries the gate');
  assert.match(await read('game-projects.ts'), /has no recorded free-first sourcing basis/, 'validate must warn when procedural art lacks a sourcing record');
  assert.match(await read('skills/opendesign/references/game/start.md'), /verifier="validate"\)` warns when procedural art lacks a valid/, 'game/start must document the validate warning');
});
