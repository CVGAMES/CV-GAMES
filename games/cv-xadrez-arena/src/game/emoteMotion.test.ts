import test from 'node:test';
import assert from 'node:assert/strict';
import { EMOTE_DURATION_SECONDS } from './constants';
import {
  computeCharacterEmotePose,
  computePlantedPelvisY,
  getEmoteDurationSeconds,
  shouldCancelEmoteOnMovement,
  SKELETON_SHIELD_HIT_TIMES,
  type EmoteVariant,
} from './emoteMotion';

test('running cancels every emote while ordinary movement keeps the moonwalk active', () => {
  assert.equal(shouldCancelEmoteOnMovement(4, 1, 0), false);
  assert.equal(shouldCancelEmoteOnMovement(4, 1, 0, true), true);
  assert.equal(shouldCancelEmoteOnMovement(2, 0, 1, true), true);
  assert.equal(shouldCancelEmoteOnMovement(4, 0, 0, true), false);
});

function assertFinitePose(variant: EmoteVariant, t: number) {
  const pose = computeCharacterEmotePose(variant, t);
  const nums = [
    pose.bodyYawOffset,
    pose.hopY,
    pose.pelvisX,
    pose.pelvisY,
    pose.pelvisRotX,
    pose.pelvisRotY,
    pose.pelvisRotZ,
    pose.torsoRotX,
    pose.torsoRotY,
    pose.torsoRotZ,
    pose.chestRotX,
    pose.chestRotY,
    pose.chestRotZ,
    pose.headRotX,
    pose.headRotY,
    pose.headRotZ,
    pose.leftArm.shoulderX,
    pose.leftArm.shoulderZ,
    pose.leftArm.upperArmY,
    pose.leftArm.elbowX,
    pose.leftArm.wristX,
    pose.leftArm.wristY,
    pose.leftArm.wristZ,
    pose.rightArm.shoulderX,
    pose.rightArm.shoulderZ,
    pose.rightArm.upperArmY,
    pose.rightArm.elbowX,
    pose.rightArm.wristX,
    pose.rightArm.wristY,
    pose.rightArm.wristZ,
    pose.leftHip.hipX,
    pose.leftHip.hipZ,
    pose.leftHip.kneeX,
    pose.leftHip.ankleX,
    pose.rightHip.hipX,
    pose.rightHip.hipZ,
    pose.rightHip.kneeX,
    pose.rightHip.ankleX,
  ];
  for (const val of nums) {
    assert.ok(Number.isFinite(val), `Expected finite joint value for emote ${variant} at t=${t}`);
  }
  return pose;
}

test('Macarena (variant 1) progresses through distinct arm, wrist flip, shoulder cross, head, hip, shimmy, and hop stages', () => {
  const stepDur = getEmoteDurationSeconds(1) / 16;

  // Beat 0: right arm extended forward palm down, left arm relaxed
  const b0 = assertFinitePose(1, stepDur * 0.6);
  assert.ok(b0.rightArm.shoulderX < -1.2, 'Right arm should extend forward at beat 0');
  assert.ok(b0.leftArm.shoulderX > -0.5, 'Left arm should still be lowered at beat 0');
  assert.ok(b0.rightArm.wristY > 1.0, 'Right wrist should be pronated palm-down at beat 0');

  // Beat 2: right wrist flips to palm-up
  const b2 = assertFinitePose(1, stepDur * 2.7);
  assert.ok(b2.rightArm.wristY < -1.0, 'Right wrist should flip palm-up at beat 2');

  // Beat 4-5: arms cross in front of chest (tight elbow fold + inward upperArm twist)
  const b5 = assertFinitePose(1, stepDur * 5.7);
  assert.ok(b5.rightArm.elbowX < -1.3 && b5.leftArm.elbowX < -1.3, 'Both elbows must fold across chest');
  assert.ok(b5.rightArm.upperArmY > 0.4 && b5.leftArm.upperArmY < -0.4, 'Upper arms must cross inward');

  // Beat 6-7: hands behind head
  const b7 = assertFinitePose(1, stepDur * 7.7);
  assert.ok(b7.rightArm.shoulderX < -2.1 && b7.leftArm.shoulderX < -2.1, 'Both shoulders must raise behind head');

  // Beat 10-11: hands on hips
  const b11 = assertFinitePose(1, stepDur * 11.7);
  assert.ok(b11.rightArm.shoulderZ < -0.4 && b11.leftArm.shoulderZ > 0.4, 'Elbows should flare outward for hands on hips');
  assert.ok(b11.rightArm.upperArmY > 0.8 && b11.leftArm.upperArmY < -0.8, 'Forearms should fold inward onto hips');

  // Beat 12-14: hip shimmy creates meaningful pelvis sway and knee bends
  const sA = assertFinitePose(1, stepDur * 12.25);
  const sB = assertFinitePose(1, stepDur * 12.7);
  assert.ok(Math.abs(sA.pelvisRotY - sB.pelvisRotY) > 0.25, 'Hip shimmy must sway pelvis rotation');
  assert.ok(sA.leftHip.kneeX > 0.12 && sA.rightHip.kneeX > 0.12, 'Knees must bend during shimmy');

  // Beat 15: celebratory hop-turn lifts off the ground and completes a full 2*PI turn back to 0 mod 2*PI
  const hopMid = assertFinitePose(1, stepDur * 15.5);
  const hopEnd = assertFinitePose(1, getEmoteDurationSeconds(1) - 0.001);
  assert.ok(hopMid.hopY > 0.2, 'Macarena finale should hop upward');
  assert.ok(hopEnd.bodyYawOffset > Math.PI * 1.9, 'Macarena finale should return facing forward smoothly');
});

test('all 12 emote variants produce finite articulated poses with real knee/wrist/chest movement and distinct silhouettes', () => {
  const variants: EmoteVariant[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const signatures: number[][] = [];

  for (const v of variants) {
    let maxKnee = 0;
    let maxWristDelta = 0;
    let maxChestDelta = 0;
    const duration = getEmoteDurationSeconds(v);
    const sampleT = duration * 0.35;
    const sample = assertFinitePose(v, sampleT);
    signatures.push([
      sample.leftArm.shoulderX,
      sample.rightArm.shoulderX,
      sample.leftArm.elbowX,
      sample.rightArm.wristY,
      sample.chestRotY,
      sample.leftHip.kneeX,
    ]);

    for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * duration;
      const p = assertFinitePose(v, t);
      maxKnee = Math.max(maxKnee, p.leftHip.kneeX, p.rightHip.kneeX);
      maxWristDelta = Math.max(
        maxWristDelta,
        Math.abs(p.leftArm.wristX) + Math.abs(p.leftArm.wristY) + Math.abs(p.leftArm.wristZ),
        Math.abs(p.rightArm.wristX) + Math.abs(p.rightArm.wristY) + Math.abs(p.rightArm.wristZ),
      );
      maxChestDelta = Math.max(
        maxChestDelta,
        Math.abs(p.chestRotX) + Math.abs(p.chestRotY) + Math.abs(p.chestRotZ),
      );
    }

    assert.ok(maxKnee >= 0.4, `Emote ${v} must visibly bend knees (maxKnee=${maxKnee})`);
    assert.ok(maxWristDelta >= 0.3, `Emote ${v} must articulate wrists (maxWristDelta=${maxWristDelta})`);
    assert.ok(maxChestDelta >= 0.1, `Emote ${v} must articulate chest/spine (maxChestDelta=${maxChestDelta})`);
  }

  // Ensure no two emotes share the same pose signature
  for (let i = 0; i < signatures.length; i++) {
    for (let j = i + 1; j < signatures.length; j++) {
      const diff = signatures[i].reduce((sum, val, idx) => sum + Math.abs(val - signatures[j][idx]), 0);
      assert.ok(diff > 0.6, `Emotes ${i + 1} and ${j + 1} should look distinctly different (diff=${diff})`);
    }
  }
});

test('computePlantedPelvisY lowers pelvis when knees bend so planted foot stays flush on ground', () => {
  const straightY = computePlantedPelvisY({ hipX: 0, kneeX: 0 }, { hipX: 0, kneeX: 0 }, 0);
  assert.ok(Math.abs(straightY - 1.05) < 1e-6);

  const bentY = computePlantedPelvisY({ hipX: -0.45, kneeX: 0.9 }, { hipX: -0.45, kneeX: 0.9 }, 0);
  assert.ok(bentY < straightY - 0.05, `Pelvis should lower on squat (straight=${straightY}, bent=${bentY})`);

  const hopY = computePlantedPelvisY({ hipX: -0.2, kneeX: 0.4 }, { hipX: -0.2, kneeX: 0.4 }, 0.35);
  assert.ok(hopY > straightY, 'Hop offset should raise pelvis above standing height');
});

test('Six Seven (variant 6) brings both hands inward in front of torso with alternating palms-up pumps', () => {
  const poseA = assertFinitePose(6, 0.25);
  const poseB = assertFinitePose(6, 0.75);
  assert.ok(poseA.leftArm.elbowX < -0.8 && poseA.rightArm.elbowX < -0.8, 'Elbows should bend forward in front of torso');
  assert.ok(poseA.leftArm.upperArmY < -0.1 && poseA.rightArm.upperArmY > 0.1, 'Forearms should angle slightly inward together');
  assert.ok(poseA.leftArm.wristY < -1.0 && poseA.rightArm.wristY > 1.0, 'Palms should face upward');
  assert.ok(
    Math.abs(poseA.leftArm.elbowX - poseB.leftArm.elbowX) > 0.25,
    'Left/right hands should pump alternately up and down',
  );
});

test('Skeleton Shield Bash (variant 7) syncs hits to escalating slow-to-fast audio beat schedule', () => {
  // Initial windup before first clang (t=0.14s): right sword arm swung wide open, left shield arm braced
  const windup = assertFinitePose(7, 0.14);
  assert.ok(windup.rightArm.shoulderZ < -0.5, `Sword arm should open wide on windup (got ${windup.rightArm.shoulderZ})`);
  assert.ok(windup.leftArm.shoulderX < -0.7 && windup.leftArm.elbowX < -1.0, 'Left shield arm should brace forward');

  // Verify every audio clang timestamp hits peak strike + shield impact pulse
  for (const hitT of SKELETON_SHIELD_HIT_TIMES) {
    const p = assertFinitePose(7, hitT);
    assert.ok(
      p.rightArm.upperArmY > 0.75,
      `Sword arm must connect across chest onto shield at clang ${hitT}s (got ${p.rightArm.upperArmY})`,
    );
    assert.ok(
      p.rightArm.shoulderZ > 0.2,
      `Sword shoulder must drive inward on shield at clang ${hitT}s (got ${p.rightArm.shoulderZ})`,
    );
    assert.ok(
      p.shieldImpact > 0.85,
      `Shield impact pulse must peak right at clang ${hitT}s (got ${p.shieldImpact})`,
    );
  }

  // Slow Phase 1 pulls all the way wide open between hits (midpoint between 1.03s and 1.52s)
  const slowPullback = assertFinitePose(7, 1.31);
  assert.ok(slowPullback.rightArm.shoulderZ < -0.7, 'Slow phase should pull sword arm wide open between hits');
  assert.ok(slowPullback.jawOpen > 0.45, 'Skull jaw should remain wide open during scream');

  // Accelerating tempo: Phase 1 spacing (~0.49s) > Phase 2 spacing (~0.24s) > Phase 3 spacing (~0.12s)
  const slowGap = SKELETON_SHIELD_HIT_TIMES[3] - SKELETON_SHIELD_HIT_TIMES[2];
  const medGap = SKELETON_SHIELD_HIT_TIMES[8] - SKELETON_SHIELD_HIT_TIMES[7];
  const fastGap = SKELETON_SHIELD_HIT_TIMES[13] - SKELETON_SHIELD_HIT_TIMES[12];
  assert.ok(slowGap > medGap * 1.6 && medGap > fastGap * 1.5, 'Bash tempo must accelerate from slow to medium to rapid-fire');

  // Emote duration matches the ~5.95s audio track
  const endPose = assertFinitePose(7, getEmoteDurationSeconds(7));
  assert.ok(endPose.rightArm.upperArmY > 0.7, 'Emote should finish on final slam');
});

test('Chicken Taunt (variant 8) flaps tucked wings and pecks head forward', () => {
  let minShoulderZ = Infinity;
  let maxShoulderZ = -Infinity;
  let minHeadX = Infinity;
  let maxHeadX = -Infinity;
  for (let i = 0; i <= 40; i++) {
    const p = assertFinitePose(8, (i / 40) * 1.2);
    assert.ok(p.leftArm.elbowX < -1.8 && p.rightArm.elbowX < -1.8, 'Chicken wings should keep elbows tightly folded');
    minShoulderZ = Math.min(minShoulderZ, p.leftArm.shoulderZ);
    maxShoulderZ = Math.max(maxShoulderZ, p.leftArm.shoulderZ);
    minHeadX = Math.min(minHeadX, p.headRotX);
    maxHeadX = Math.max(maxHeadX, p.headRotX);
  }
  assert.ok(maxShoulderZ - minShoulderZ > 0.7, 'Wings should flap widely up and down');
  assert.ok(maxHeadX - minHeadX > 0.4, 'Head should peck forward and back');
});

test('Laugh Taunt (variant 9) points forward with right arm while holding belly and leaning head back', () => {
  const pose = assertFinitePose(9, 1.0);
  assert.ok(pose.rightArm.shoulderX < -1.2 && pose.rightArm.elbowX > -0.4, 'Right arm should point forward at opponent');
  assert.ok(pose.leftArm.elbowX < -1.3 && pose.leftArm.upperArmY < -0.5, 'Left arm should clutch belly');
  assert.ok(pose.headRotX < -0.3, 'Head should tilt back laughing');
});

test('Crybaby Taunt (variant 10) scrubs eyes alternately then finishes with an open shrug', () => {
  const cryA = assertFinitePose(10, 0.45);
  const cryB = assertFinitePose(10, 0.75);
  assert.ok(cryA.leftArm.shoulderX < -1.4 && cryA.leftArm.elbowX < -1.4, 'Hands should raise near eyes');
  assert.ok(Math.abs(cryA.leftArm.shoulderX - cryB.leftArm.shoulderX) > 0.18, 'Hands should scrub up and down');
  const shrug = assertFinitePose(10, EMOTE_DURATION_SECONDS - 0.1);
  assert.ok(shrug.leftArm.shoulderZ > 0.7 && shrug.rightArm.shoulderZ < -0.7, 'Should finish with open-arms shrug');
});

test('Cossack Dance (variant 11) crosses arms over chest and alternates high forward squat kicks', () => {
  let maxLeftKick = -Infinity;
  let maxRightKick = -Infinity;
  for (let i = 0; i <= 40; i++) {
    const p = assertFinitePose(11, (i / 40) * 1.6);
    assert.ok(p.leftArm.elbowX < -1.5 && p.rightArm.elbowX < -1.5, 'Arms stay crossed over chest');
    maxLeftKick = Math.max(maxLeftKick, -p.leftHip.hipX);
    maxRightKick = Math.max(maxRightKick, -p.rightHip.hipX);
  }
  assert.ok(maxLeftKick > 1.2 && maxRightKick > 1.2, 'Both legs should kick high forward alternately');
});

test('Dizzy Spin (variant 12) rotates multiple revolutions with outstretched arms then wobbles dizzy', () => {
  const duration = getEmoteDurationSeconds(12);
  const midSpin = assertFinitePose(12, duration * 0.3);
  assert.ok(midSpin.leftArm.shoulderZ > 1.3 && midSpin.rightArm.shoulderZ < -1.3, 'Arms should stretch out like rotor blades during spin');
  assert.ok(midSpin.bodyYawOffset > Math.PI * 3, 'Character should spin through multiple revolutions');

  let maxDizzyTilt = 0;
  for (let i = 0; i <= 20; i++) {
    const p = assertFinitePose(12, duration * (0.52 + (i / 20) * 0.12));
    maxDizzyTilt = Math.max(maxDizzyTilt, Math.abs(p.headRotZ) + Math.abs(p.torsoRotZ));
  }
  assert.ok(maxDizzyTilt > 0.3, 'Character should wobble dizzily after stopping the spin');
});
