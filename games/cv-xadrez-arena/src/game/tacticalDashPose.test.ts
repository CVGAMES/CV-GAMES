import test from 'node:test';
import assert from 'node:assert/strict';
import { TACTICAL_DASH_DURATION_SECONDS } from './constants';
import { computeTacticalDashPose } from './tacticalDashPose';

const DURATION = TACTICAL_DASH_DURATION_SECONDS;

test('tactical dash pose is inactive when timer is zero or negative', () => {
  const inactive = computeTacticalDashPose(0, DURATION);
  assert.equal(inactive.blend, 0);
  assert.equal(inactive.bodyPitchX, 0);
  assert.equal(inactive.bodyLiftY, 0);
});

test('tactical dash starts diving forward with arms forward and legs trailing back', () => {
  // Shortly after launch (~0.06s into dash)
  const launch = computeTacticalDashPose(DURATION - 0.06, DURATION);
  assert.ok(launch.blend > 0.85, `Expected strong launch blend, got ${launch.blend}`);
  assert.ok(launch.bodyPitchX > 1.0, 'Torso should pitch strongly forward at launch');
  // Arms overhead along torso (+shoulderX negative) plus positive body pitch point straight forward (+Z)
  assert.ok(launch.leftShoulderX < -2.3 && launch.rightShoulderX < -2.3);
  assert.ok(Math.abs(launch.leftElbowX) < 0.25 && Math.abs(launch.rightElbowX) < 0.25);
  // Legs trail behind torso (positive hipX) with straight knees and pointed toes
  assert.ok(launch.leftHipX > 0.25 && launch.rightHipX > 0.25);
  assert.ok(launch.leftKneeX >= 0 && launch.leftKneeX < 0.2);
  assert.ok(launch.leftAnkleX > 0.5 && launch.rightAnkleX > 0.5);
});

test('mid-air pool dive glide stretches horizontally with hands aligned forward and clearance above board', () => {
  const mid = computeTacticalDashPose(DURATION * 0.52, DURATION);
  assert.equal(mid.blend, 1);
  assert.ok(mid.bodyPitchX > 1.25 && mid.bodyPitchX < 1.45, 'Body should be near horizontal pool-dive pitch');
  assert.ok(mid.bodyLiftY > 0.45, 'Dive posture should lift pelvis clear of floor');
  assert.ok(mid.headRotX < -0.35, 'Head should tilt up to look forward during dive');

  // Verify world-space forward direction of extended arms (+Z = -sin(bodyPitch + shoulderX))
  const worldArmAngle = mid.bodyPitchX + mid.leftShoulderX;
  const armForwardZ = -Math.sin(worldArmAngle);
  assert.ok(armForwardZ > 0.94, `Extended arms should point strongly forward (+Z), got ${armForwardZ}`);

  // Verify world-space backward direction of trailing legs (-Z = -sin(bodyPitch + hipX))
  const worldLegAngle = mid.bodyPitchX + mid.leftHipX;
  const legBackwardZ = -Math.sin(worldLegAngle);
  assert.ok(legBackwardZ < -0.94, `Trailing legs should point strongly backward (-Z), got ${legBackwardZ}`);

  // Both hands tuck slightly inward toward centerline
  assert.ok(mid.leftShoulderZ < 0 && mid.rightShoulderZ > 0);
});

test('tactical dash pose smoothly blends back to neutral at the end of the dash', () => {
  const recovering = computeTacticalDashPose(0.04, DURATION);
  const finished = computeTacticalDashPose(0.001, DURATION);
  assert.ok(recovering.blend < 0.6);
  assert.ok(finished.blend < 0.05);
  for (const val of Object.values(recovering)) {
    assert.ok(Number.isFinite(val), 'All pose fields must remain finite');
  }
});
