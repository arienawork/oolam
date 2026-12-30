import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

// 1. Verify all assets referenced in AssetLoader exist on disk in public/
const loaderSrc = fs.readFileSync(path.resolve('src/engine/AssetLoader.ts'), 'utf8');
const assetPaths = [...loaderSrc.matchAll(/'\.\/(assets\/[^']+)'/g)].map((m) => m[1]);
assert.ok(assetPaths.length >= 50, `Expected >=50 assets in manifest, got ${assetPaths.length}`);
for (const rel of assetPaths) {
  const full = path.resolve('public', rel);
  assert.ok(fs.existsSync(full), `Missing asset file: ${full}`);
  assert.ok(fs.statSync(full).size > 100, `Asset file looks empty: ${full}`);
}
console.log(`✓ Verified all ${assetPaths.length} manifest assets exist and are non-empty.`);

// 2. Verify all asset URLs referenced in CSS and UI exist in public/
const cssSrc = fs.readFileSync(path.resolve('src/styles.css'), 'utf8');
const cssUrls = [...cssSrc.matchAll(/url\(['"]?\/?(assets\/[^'")]+)['"]?\)/g)].map((m) => m[1]);
for (const rel of cssUrls) {
  const full = path.resolve('public', rel);
  assert.ok(fs.existsSync(full), `Missing CSS asset: ${full}`);
}
const uiSrc = fs.readFileSync(path.resolve('src/ui/OverlayManager.ts'), 'utf8');
const uiUrls = [...uiSrc.matchAll(/src="\.\/(assets\/[^"]+)"/g)].map((m) => m[1]);
for (const rel of uiUrls) {
  const full = path.resolve('public', rel);
  assert.ok(fs.existsSync(full), `Missing UI asset: ${full}`);
}
console.log(`✓ Verified all ${cssUrls.length} CSS and ${uiUrls.length} UI image references.`);

// 3. Verify PRD data contracts via Vite SSR loader (tests actual TypeScript modules)
const { createServer } = await import('vite');
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
const plantsMod = await vite.ssrLoadModule('/src/data/plants.ts');
const levelsMod = await vite.ssrLoadModule('/src/data/levels.ts');
const storeMod = await vite.ssrLoadModule('/src/state/SessionStore.ts');

// Check exactly 5 ulam, 3 facts each, no prohibited medical cure claims
assert.equal(plantsMod.ULAM_ORDER.length, 5);
let totalFacts = 0;
for (const id of plantsMod.ULAM_ORDER) {
  const p = plantsMod.ULAM_PLANTS[id];
  assert.ok(p, `Missing plant ${id}`);
  assert.equal(p.facts.length, 3, `Plant ${id} must have exactly 3 facts`);
  totalFacts += p.facts.length;
  for (const fact of p.facts) {
    assert.ok(!/snake\s*bite|cure|treat\s+a\s+gastrointestinal/i.test(fact), `Disallowed medical claim in ${id}: ${fact}`);
  }
  assert.ok(fs.existsSync(path.resolve('public', p.image.replace('./', ''))), `Missing plant photo ${p.image}`);
}
assert.equal(totalFacts, 15, 'Total facts must be 15');
console.log('✓ Verified 5 ulam, 15 nutrition-focused facts, and all 5 species photos.');

// Check exactly 3 levels, 9 unique required items, 3 chests, 1+2+2 reward mapping, and pests
assert.equal(levelsMod.LEVELS.length, 3);
const expectedMapping = [
  { id: 1, items: ['water', 'pot'], rewards: ['sabah_snake_grass'], pests: ['snail'] },
  { id: 2, items: ['fire', 'pan', 'oil'], rewards: ['winged_bean', 'brazilian_spinach'], pests: ['whitefly'] },
  { id: 3, items: ['ladle', 'blender', 'star_anise', 'pestle_and_mortar'], rewards: ['vietnamese_coriander', 'kings_salad'], pests: ['snail', 'whitefly'] },
];

const allItems = new Set();
const allRewards = new Set();
for (let i = 0; i < 3; i++) {
  const lvl = levelsMod.LEVELS[i];
  const exp = expectedMapping[i];
  assert.equal(lvl.id, exp.id);
  assert.deepEqual(lvl.requiredItems, exp.items);
  assert.deepEqual(lvl.rewards, exp.rewards);
  assert.deepEqual(lvl.requiredPests, exp.pests);
  assert.equal(lvl.collectibles.length, exp.items.length);
  for (const item of exp.items) allItems.add(item);
  for (const r of exp.rewards) allRewards.add(r);
  for (const pType of exp.pests) {
    assert.ok(lvl.pests.some((p) => p.type === pType), `Level ${lvl.id} missing pest ${pType}`);
  }
  // Check chest sits within world bounds and on a platform
  assert.ok(lvl.chest.col > 0 && lvl.chest.col < lvl.worldCols);
  assert.ok(
    lvl.platforms.some((pl) => lvl.chest.col >= pl.col && lvl.chest.col <= pl.col + pl.width && pl.row === lvl.chest.row),
    `Level ${lvl.id} chest not resting on a platform!`
  );
  // Check every collectible is inside world bounds
  for (const c of lvl.collectibles) {
    assert.ok(c.col > 0 && c.col < lvl.worldCols && c.row > 0 && c.row < 11);
  }
}
assert.equal(allItems.size, 9, 'Exactly 9 unique required collectibles');
assert.equal(allRewards.size, 5, 'Exactly 5 unique ulam rewards');
console.log('✓ Verified 3 levels, 9 unique collectibles, 1+2+2 reward mapping, chests & pests.');

// 4. End-to-end SessionStore state-machine QA (AC-03 .. AC-21)
const store = new storeMod.SessionStore();

// Start adventure -> Level 1, health 5, quiz locked
store.startNewAdventure();
assert.equal(store.scene, 'adventure');
assert.equal(store.currentLevel, 1);
assert.equal(store.health, 5);
assert.equal(store.isQuizUnlocked(), false);

// AC-04: Collect same item twice -> only counts once
assert.equal(store.collectItem('water'), true);
assert.equal(store.collectItem('water'), false);
assert.equal(store.collectedItemIds.size, 1);

// AC-05: Reach chest with missing items -> cannot open
assert.equal(store.hasAllRequiredItems(), false);
assert.equal(store.triggerChestReward(), false);
assert.equal(store.scene, 'adventure');

// AC-10 & AC-12: Take 5 hits -> die -> respawn resets level items, restores health 5, preserves previous levels
for (let h = 4; h >= 1; h--) {
  const { died } = store.applyDamage();
  assert.equal(died, false);
  assert.equal(store.health, h);
}
assert.equal(store.applyDamage().died, true);
store.respawnCurrentLevel();
assert.equal(store.health, 5);
assert.equal(store.collectedItemIds.size, 0);

// AC-06: Complete Level 1 -> Sabah Snake Grass -> benefits -> Level 2
store.collectItem('water');
store.collectItem('pot');
assert.equal(store.triggerChestReward(), true);
// Duplicate trigger blocked!
assert.equal(store.triggerChestReward(), false);
assert.equal(store.scene, 'reward');
assert.equal(store.getCurrentRewardUlam(), 'sabah_snake_grass');
assert.deepEqual(store.unlockedUlamIds, ['sabah_snake_grass']);
store.proceedToBenefits();
assert.equal(store.scene, 'benefits');
assert.deepEqual(store.confirmBenefits(), { action: 'nextLevel' });
assert.equal(store.currentLevel, 2);
assert.equal(store.collectedItemIds.size, 0); // No items carried over

// AC-07 & AC-08: Complete Level 2 -> Winged Bean THEN Brazilian Spinach -> Level 3 (3/5 unlocked)
store.applyDamage(); // health becomes 4, verify it carries to Level 3!
store.collectItem('fire');
store.collectItem('pan');
store.collectItem('oil');
assert.equal(store.triggerChestReward(), true);
assert.equal(store.getCurrentRewardUlam(), 'winged_bean');
store.proceedToBenefits();
assert.deepEqual(store.confirmBenefits(), { action: 'nextReward' });
assert.equal(store.scene, 'reward');
assert.equal(store.getCurrentRewardUlam(), 'brazilian_spinach');
store.proceedToBenefits();
assert.deepEqual(store.confirmBenefits(), { action: 'nextLevel' });
assert.equal(store.currentLevel, 3);
assert.equal(store.health, 4); // Carried between levels!
assert.equal(store.unlockedUlamIds.length, 3);

// Verify respawn on Level 3 keeps previously unlocked 3 ulam and completed levels 1 & 2!
store.collectItem('ladle');
store.respawnCurrentLevel();
assert.equal(store.health, 5);
assert.equal(store.collectedItemIds.size, 0);
assert.equal(store.unlockedUlamIds.length, 3);
assert.deepEqual(store.completedLevels, [1, 2]);

// AC-09 & AC-13 & AC-14: Complete Level 3 -> Vietnamese Coriander THEN King's Salad -> Finish (5/5)
store.collectItem('ladle');
store.collectItem('blender');
store.collectItem('star_anise');
store.collectItem('pestle_and_mortar');
assert.equal(store.triggerChestReward(), true);
assert.equal(store.getCurrentRewardUlam(), 'vietnamese_coriander');
store.proceedToBenefits();
assert.deepEqual(store.confirmBenefits(), { action: 'nextReward' });
assert.equal(store.getCurrentRewardUlam(), 'kings_salad');
store.proceedToBenefits();
assert.deepEqual(store.confirmBenefits(), { action: 'finish' });
assert.equal(store.scene, 'finish');
assert.equal(store.unlockedUlamIds.length, 5);
assert.equal(store.isQuizUnlocked(), true);

// AC-15..AC-19: Final Quiz (90s timer, 5 health, 0 score, 4 choices/question, +100 correct, -1 health wrong, double-tap guard)
assert.equal(store.startQuiz(), true);
assert.equal(store.scene, 'quiz');
assert.equal(store.quiz.timeRemaining, 90);
assert.equal(store.quiz.health, 5);
assert.equal(store.quiz.score, 0);
assert.equal(store.quiz.questions.length, 5);

// Q1: correct + double-tap blocked
const q1 = store.quiz.questions[0];
assert.equal(q1.choices.length, 4);
assert.equal(store.submitQuizAnswer(q1.correctAnswer).correct, true);
assert.equal(store.submitQuizAnswer(q1.correctAnswer).accepted, false); // double tap blocked!
assert.equal(store.quiz.score, 100);
store.advanceQuizQuestion();

// Q2: wrong -> score unchanged, health -1
const q2 = store.quiz.questions[1];
const wrongChoice = q2.choices.find((c) => c !== q2.correctAnswer);
assert.equal(store.submitQuizAnswer(wrongChoice).correct, false);
assert.equal(store.quiz.score, 100);
assert.equal(store.quiz.health, 4);
store.advanceQuizQuestion();

// Q3, Q4, Q5: correct -> final score 400, quizResult
for (let qi = 2; qi < 5; qi++) {
  const q = store.quiz.questions[qi];
  assert.equal(store.submitQuizAnswer(q.correctAnswer).correct, true);
  store.advanceQuizQuestion();
}
assert.equal(store.scene, 'quizResult');
assert.equal(store.quiz.score, 400);
assert.equal(store.quiz.correctCount, 4);
assert.equal(store.quiz.finishedReason, 'completed');

// AC-18: Timer expiry ends quiz immediately
assert.equal(store.startQuiz(), true);
for (let s = 0; s < 89; s++) {
  assert.equal(store.tickQuizTimer(), false);
}
assert.equal(store.tickQuizTimer(), true);
assert.equal(store.scene, 'quizResult');
assert.equal(store.quiz.finishedReason, 'timeout');

console.log('✓ Verified full SessionStore state machine (Levels 1–3, respawn, double-rewards, Quiz scoring/health/timer).');
console.log('\nALL AUTOMATED PRD VERIFICATION CHECKS PASSED!');
await vite.close();
