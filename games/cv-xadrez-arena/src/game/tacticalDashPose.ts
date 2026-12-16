export interface TacticalDashPose {
  /** 0 = inactive/neutral, 1 = full pool-dive posture */
  blend: number;
  /** Normalized progress across the dash (0 = launch, 1 = end) */
  progress: number;
  /** Vertical offset added to bodyPivot.y so horizontal torso & hands stay clear of the floor */
  bodyLiftY: number;
  /** Forward pitch (rad) on bodyPivot.rotation.x (+X pitches +Y forward toward +Z) */
  bodyPitchX: number;
  /** Spine arch pitch offsets */
  torsoRotX: number;
  chestRotX: number;
  /** Head tilt so diver looks ahead along the dive path */
  headRotX: number;
  /** Arms extended straight forward ahead of the head */
  leftShoulderX: number;
  leftShoulderZ: number;
  leftUpperArmY: number;
  leftElbowX: number;
  rightShoulderX: number;
  rightShoulderZ: number;
  rightUpperArmY: number;
  rightElbowX: number;
  /** Legs trailing straight back behind the torso */
  leftHipX: number;
  leftHipZ: number;
  leftKneeX: number;
  leftAnkleX: number;
  rightHipX: number;
  rightHipZ: number;
  rightKneeX: number;
  rightAnkleX: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes the articulated swimming-pool dive pose across the tactical dash:
 * - Launch (0.00..0.18): snaps into forward lunge with arms thrust straight forward & legs kicking back.
 * - Mid-air glide (0.18..0.72): horizontal dive silhouette with arms together overhead/forward & straight trailing legs.
 * - Recovery (0.72..1.00): tucks knees slightly and smoothly returns upright on touchdown.
 */
export function computeTacticalDashPose(
  tacticalDashTimer: number,
  durationSeconds: number,
): TacticalDashPose {
  if (!(tacticalDashTimer > 0) || !(durationSeconds > 0)) {
    return {
      blend: 0,
      progress: 0,
      bodyLiftY: 0,
      bodyPitchX: 0,
      torsoRotX: 0,
      chestRotX: 0,
      headRotX: 0,
      leftShoulderX: 0,
      leftShoulderZ: 0.18,
      leftUpperArmY: 0,
      leftElbowX: -0.28,
      rightShoulderX: 0,
      rightShoulderZ: -0.18,
      rightUpperArmY: 0,
      rightElbowX: -0.28,
      leftHipX: 0,
      leftHipZ: 0.06,
      leftKneeX: 0,
      leftAnkleX: 0,
      rightHipX: 0,
      rightHipZ: -0.06,
      rightKneeX: 0,
      rightAnkleX: 0,
    };
  }

  const p = clamp01(1 - tacticalDashTimer / durationSeconds);

  // Fast snap into dive right at launch (within first ~8% of dash), smooth ease-out over final ~26%.
  const launchIn = smoothstep(p / 0.08);
  const recoverOut = p > 0.74 ? 1 - smoothstep((p - 0.74) / 0.26) : 1;
  const blend = clamp01(launchIn * recoverOut);

  // Mid-dive arc weighting (peaks around p = 0.42..0.55)
  const glideCurve = Math.sin(clamp01(p / 0.88) * Math.PI);
  const entryCurve = smoothstep(p / 0.24);
  const landPhase = p > 0.68 ? smoothstep((p - 0.68) / 0.28) : 0;

  // Body leans strongly forward from launch (1.12 rad) to horizontal pool-dive glide (1.44 rad) then pulls upright.
  const divePitch = lerp(1.12, 1.44, entryCurve) * (1 - landPhase * 0.72);
  const bodyLiftY = (0.36 + glideCurve * 0.24) * blend;

  // Subtle athletic back arch while gliding forward, flexing forward slightly on landing catch.
  const torsoRotX = lerp(0.12, -0.16, landPhase);
  const chestRotX = lerp(0.10, -0.08, landPhase);
  const headRotX = lerp(-0.62, -0.18, landPhase);

  // Arms shoot straight forward from launch (-2.60 -> -2.96 rad) with hands tucked close together.
  // With YXZ order on bodyPivot: bodyPitchX (+1.44) + shoulderX (-2.96) = -1.52 rad -> straight +Z forward!
  const armReach = lerp(-2.60, -2.96, entryCurve);
  const shoulderX = lerp(armReach, -0.82, landPhase);
  const elbowX = lerp(-0.04, -0.34, landPhase);
  // In CharacterRig, leftArm sits at +X (sideSign = +1) and rightArm at -X (sideSign = -1);
  // negative Z rotation on +X leftArm pulls hand inward toward centerline.
  const armTuck = lerp(0.20, 0.06, landPhase);

  // Legs extend straight behind torso (+0.30..+0.36 rad behind horizontal body), then swing down to land.
  const hipBack = lerp(0.30, 0.36, glideCurve);
  const hipX = lerp(hipBack, -0.28, landPhase);
  const kneeX = lerp(0.04, 0.48, landPhase);
  const ankleX = lerp(0.90, 0.12, landPhase);

  return {
    blend,
    progress: p,
    bodyLiftY,
    bodyPitchX: divePitch,
    torsoRotX,
    chestRotX,
    headRotX,
    leftShoulderX: shoulderX,
    leftShoulderZ: -armTuck,
    leftUpperArmY: -0.18 * (1 - landPhase),
    leftElbowX: elbowX,
    rightShoulderX: shoulderX,
    rightShoulderZ: armTuck,
    rightUpperArmY: 0.18 * (1 - landPhase),
    rightElbowX: elbowX,
    leftHipX: hipX,
    leftHipZ: 0.05,
    leftKneeX: kneeX,
    leftAnkleX: ankleX,
    rightHipX: hipX,
    rightHipZ: -0.05,
    rightKneeX: kneeX,
    rightAnkleX: ankleX,
  };
}
