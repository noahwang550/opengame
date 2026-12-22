import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  ASSET_SOURCING_FILENAME,
  inspectGameAssetSourcingRecord,
  sourceHasProceduralArt,
} from '../shared/game-asset-sourcing.ts';
import { GameProjects } from '../game-projects.ts';

const validSearchRecord = JSON.stringify({
  version: 1,
  brief: 'pixel platformer with hero, enemy, and grass tiles',
  artContract: 'projection=side\nscale=16px tile\npalette=meadow\noutline=hard\nanimation=12fps\naudio=chiptune',
  slots: [{ id: 'hero', tier: 'P0', dimension: '2d' }, { id: 'grass', tier: 'P0', dimension: 'texture' }],
  searches: [
    { kind: 'models_2d', query: 'pixel platformer', provider: 'kenney', resultCount: 1, decision: 'adopted kenney:pixel-platformer' },
  ],
});

test('asset-sourcing record accepts complete search records and explicit user skips', () => {
  const complete = inspectGameAssetSourcingRecord(validSearchRecord);
  assert.equal(complete.ok, true, complete.issues.join('; '));
  assert.equal(complete.skipped, false);
  assert.equal(complete.searchCount, 1);

  const skip = inspectGameAssetSourcingRecord(JSON.stringify({
    version: 1,
    skip: { requestedByUser: true, reason: 'user asked for pure code procedural Canvas art' },
  }));
  assert.equal(skip.ok, true, skip.issues.join('; '));
  assert.equal(skip.skipped, true);

  const looseShape = inspectGameAssetSourcingRecord(JSON.stringify({
    version: 1,
    artContract: [
      'Projection/camera: side-view', 'Grid/scale: 16px', 'Palette: moss',
      'Outline/lighting: hard', 'Animation: 12fps', 'Audio: chiptune',
    ],
    searches: [{ kind: 'textures', query: 'pixel grass', resultCount: 0, decision: { action: 'skip', reason: 'no hits' } }],
  }));
  assert.equal(looseShape.ok, true, looseShape.issues.join('; '));
});

test('asset-sourcing record rejects unsearched procedural projects and invalid skips', () => {
  assert.equal(inspectGameAssetSourcingRecord('not json').ok, false);
  const emptySearches = inspectGameAssetSourcingRecord(JSON.stringify({ version: 1, artContract: 'six lines', searches: [] }));
  assert.equal(emptySearches.ok, false);
  assert.match(emptySearches.issues.join('; '), /at least one opendesign_catalog search/);

  const invalidKind = inspectGameAssetSourcingRecord(JSON.stringify({
    version: 1,
    artContract: 'six lines',
    searches: [{ kind: 'free_resources', query: 'kenney', decision: 'skipped' }],
  }));
  assert.equal(invalidKind.ok, false);
  assert.match(invalidKind.issues.join('; '), /kind must be one of models_2d, models_3d, textures/);

  const invalidSkip = inspectGameAssetSourcingRecord(JSON.stringify({ version: 1, skip: { requestedByUser: false, reason: '' } }));
  assert.equal(invalidSkip.ok, false);
  assert.match(invalidSkip.issues.join('; '), /requestedByUser must be true/);
  assert.match(invalidSkip.issues.join('; '), /skip.reason/);

  const missingDecision = inspectGameAssetSourcingRecord(JSON.stringify({
    version: 1,
    artContract: 'six lines',
    searches: [{ kind: 'models_2d', query: 'pixel hero', decision: {} }],
  }));
  assert.equal(missingDecision.ok, false);
  assert.match(missingDecision.issues.join('; '), /searches\[0\]\.decision/);
});

test('procedural art detection covers Canvas 2D and WebAudio authoring', () => {
  assert.equal(sourceHasProceduralArt('const ctx = canvas.getContext("2d"); ctx.fillRect(0, 0, 4, 4);'), true);
  assert.equal(sourceHasProceduralArt('const audio = new AudioContext(); const osc = audio.createOscillator();'), true);
  assert.equal(sourceHasProceduralArt('const hue = "meadow";'), false);
});

test('game validate warns when procedural art has no asset-sourcing.json and clears with a valid record', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'openmotion-sourcing-audit-'));
  try {
    const games = new GameProjects(dir, path.join(dir, 'templates'));
    const { game } = await games.create({
      prompt: '像素风平台跳跃，要有主角、敌人和草地贴图',
      genre: 'platformer',
      style: 'pixel',
      setting: 'fantasy',
      multiplayer: false,
    });
    await games.write(game.id, [
      { path: 'index.html', content: '<!doctype html><canvas id="c"></canvas><script type="module" src="./art.js"></script>' },
      { path: 'art.js', content: 'const ctx = document.getElementById("c").getContext("2d"); ctx.fillRect(0, 0, 16, 16);' },
    ]);
    const unrecorded = await games.validate(game.id);
    assert.equal(unrecorded.passed, true);
    assert.ok(unrecorded.warnings.some(warning => warning.includes('asset-sourcing.json') && warning.includes('free-first sourcing basis')));

    await games.write(game.id, [{ path: ASSET_SOURCING_FILENAME, content: validSearchRecord }]);
    const recorded = await games.validate(game.id);
    assert.equal(recorded.passed, true);
    assert.ok(!recorded.warnings.some(warning => warning.includes('asset-sourcing.json')));

    await games.write(game.id, [{ path: ASSET_SOURCING_FILENAME, content: JSON.stringify({ version: 1, artContract: 'six lines', searches: [] }) }]);
    const incomplete = await games.validate(game.id);
    assert.equal(incomplete.passed, true);
    assert.ok(incomplete.warnings.some(warning => warning.includes('asset-sourcing.json needs attention')));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
