import {
  COSSACK_DANCE_EMOTE_DURATION_SECONDS,
  CRYBABY_TAUNT_EMOTE_DURATION_SECONDS,
  DIZZY_SPIN_EMOTE_DURATION_SECONDS,
  EMOTE_DURATION_SECONDS,
  LAUGH_TAUNT_EMOTE_DURATION_SECONDS,
  MACARENA_EMOTE_DURATION_SECONDS,
  MOONWALK_EMOTE_DURATION_SECONDS,
  SKELETON_SHIELD_EMOTE_DURATION_SECONDS,
} from './constants';

export type EmoteVariant = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export function getEmoteDurationSeconds(variant: EmoteVariant | number): number {
  if (variant === 1) return MACARENA_EMOTE_DURATION_SECONDS;
  if (variant === 4) return MOONWALK_EMOTE_DURATION_SECONDS;
  if (variant === 9) return LAUGH_TAUNT_EMOTE_DURATION_SECONDS;
  if (variant === 10) return CRYBABY_TAUNT_EMOTE_DURATION_SECONDS;
  if (variant === 11) return COSSACK_DANCE_EMOTE_DURATION_SECONDS;
  if (variant === 12) return DIZZY_SPIN_EMOTE_DURATION_SECONDS;
  return variant === 7 ? SKELETON_SHIELD_EMOTE_DURATION_SECONDS : EMOTE_DURATION_SECONDS;
}

export function shouldCancelEmoteOnMovement(
  variant: EmoteVariant,
  moveForward: number,
  moveRight: number,
  sprintHeld = false,
): boolean {
  const hasMovement = Math.hypot(moveForward, moveRight) > 0.08;
  return hasMovement && (sprintHeld || variant === 1 || variant === 7 || variant === 9 || variant === 10);
}

/**
 * Exact metallic sword-on-shield impact timestamps (in seconds) measured from
 * /assets/aistudio/skeleton-with-shield_5533991a.mp3 (5.93s):
 * - Phase 1 (0.34s-1.98s): slow heavy swings (~0.49s interval) + scream
 * - Phase 2 (3.54s-4.36s): medium-fast escalation (~0.24s interval)
 * - Phase 3 (5.48s-5.89s): rapid-fire shield drumming (~0.11s interval)
 */
export const SKELETON_SHIELD_HIT_TIMES: readonly number[] = [
  0.34,
  0.53,
  1.03,
  1.52,
  1.98,
  3.54,
  3.64,
  3.89,
  4.14,
  4.36,
  5.48,
  5.53,
  5.65,
  5.78,
  5.89,
];

export interface ArmEmotePose {
  shoulderX: number;
  shoulderZ: number;
  upperArmY: number;
  elbowX: number;
  wristX: number;
  wristY: number;
  wristZ: number;
  handScale: number;
}

export interface LegEmotePose {
  hipX: number;
  hipZ: number;
  kneeX: number;
  ankleX: number;
  ankleZ: number;
}

export interface CharacterEmotePose {
  bodyYawOffset: number;
  hopY: number;
  pelvisX: number;
  pelvisY: number;
  pelvisRotX: number;
  pelvisRotY: number;
  pelvisRotZ: number;
  torsoRotX: number;
  torsoRotY: number;
  torsoRotZ: number;
  chestRotX: number;
  chestRotY: number;
  chestRotZ: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  leftArm: ArmEmotePose;
  rightArm: ArmEmotePose;
  /** Note: in CharacterRig, leftHip is on -X (character right side) and rightHip is on +X (character left side). */
  leftHip: LegEmotePose;
  rightHip: LegEmotePose;
  badgePulse: number;
  jawOpen: number;
  shieldImpact: number;
}

const LEG_SEGMENT_LENGTH = 0.41;
const REST_LEG_SPAN = LEG_SEGMENT_LENGTH * 2; // 0.82
const BASE_PELVIS_Y = 1.05;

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

function lerpArm(a: ArmEmotePose, b: ArmEmotePose, t: number): ArmEmotePose {
  return {
    shoulderX: lerp(a.shoulderX, b.shoulderX, t),
    shoulderZ: lerp(a.shoulderZ, b.shoulderZ, t),
    upperArmY: lerp(a.upperArmY, b.upperArmY, t),
    elbowX: lerp(a.elbowX, b.elbowX, t),
    wristX: lerp(a.wristX, b.wristX, t),
    wristY: lerp(a.wristY, b.wristY, t),
    wristZ: lerp(a.wristZ, b.wristZ, t),
    handScale: lerp(a.handScale, b.handScale, t),
  };
}

export function computePlantedPelvisY(
  leftLeg: Pick<LegEmotePose, 'hipX' | 'kneeX'>,
  rightLeg: Pick<LegEmotePose, 'hipX' | 'kneeX'>,
  hopY = 0,
): number {
  const ankleY = (hipX: number, kneeX: number) =>
    -LEG_SEGMENT_LENGTH * Math.cos(hipX) - LEG_SEGMENT_LENGTH * Math.cos(hipX + kneeX);
  const lowestAnkleY = Math.min(
    ankleY(leftLeg.hipX, leftLeg.kneeX),
    ankleY(rightLeg.hipX, rightLeg.kneeX),
  );
  // Rest lowestAnkleY is -0.82; when knees bend, lowestAnkleY becomes less negative,
  // so pelvis lowers proportionally to keep the planted shoe flush on the floor.
  const crouchDrop = -REST_LEG_SPAN - lowestAnkleY;
  return BASE_PELVIS_Y + Math.min(0, crouchDrop) + Math.max(0, hopY);
}

interface MacarenaArmPair {
  left: ArmEmotePose;
  right: ArmEmotePose;
}

const MACARENA_REST_LEFT: ArmEmotePose = {
  shoulderX: -0.18,
  shoulderZ: 0.22,
  upperArmY: 0,
  elbowX: -0.35,
  wristX: 0,
  wristY: 0,
  wristZ: 0,
  handScale: 1.0,
};

const MACARENA_REST_RIGHT: ArmEmotePose = {
  shoulderX: -0.18,
  shoulderZ: -0.22,
  upperArmY: 0,
  elbowX: -0.35,
  wristX: 0,
  wristY: 0,
  wristZ: 0,
  handScale: 1.0,
};

const MACARENA_KEYFRAMES: MacarenaArmPair[] = [
  // 0: Right arm out forward, palm DOWN
  {
    right: { shoulderX: -1.55, shoulderZ: -0.08, upperArmY: 0, elbowX: -0.08, wristX: 0.08, wristY: Math.PI * 0.5, wristZ: 0, handScale: 1.06 },
    left: MACARENA_REST_LEFT,
  },
  // 1: Left arm out forward, palm DOWN
  {
    right: { shoulderX: -1.55, shoulderZ: -0.08, upperArmY: 0, elbowX: -0.08, wristX: 0.08, wristY: Math.PI * 0.5, wristZ: 0, handScale: 1.06 },
    left: { shoulderX: -1.55, shoulderZ: 0.08, upperArmY: 0, elbowX: -0.08, wristX: 0.08, wristY: -Math.PI * 0.5, wristZ: 0, handScale: 1.06 },
  },
  // 2: Right arm flips palm UP
  {
    right: { shoulderX: -1.55, shoulderZ: -0.08, upperArmY: 0, elbowX: -0.16, wristX: -0.16, wristY: -Math.PI * 0.5, wristZ: 0, handScale: 1.1 },
    left: { shoulderX: -1.55, shoulderZ: 0.08, upperArmY: 0, elbowX: -0.08, wristX: 0.08, wristY: -Math.PI * 0.5, wristZ: 0, handScale: 1.06 },
  },
  // 3: Left arm flips palm UP
  {
    right: { shoulderX: -1.55, shoulderZ: -0.08, upperArmY: 0, elbowX: -0.16, wristX: -0.16, wristY: -Math.PI * 0.5, wristZ: 0, handScale: 1.1 },
    left: { shoulderX: -1.55, shoulderZ: 0.08, upperArmY: 0, elbowX: -0.16, wristX: -0.16, wristY: Math.PI * 0.5, wristZ: 0, handScale: 1.1 },
  },
  // 4: Right hand crosses chest to LEFT shoulder
  {
    right: { shoulderX: -1.26, shoulderZ: 0.38, upperArmY: 0.84, elbowX: -1.74, wristX: 0.28, wristY: 0.25, wristZ: -0.15, handScale: 1.08 },
    left: { shoulderX: -1.55, shoulderZ: 0.08, upperArmY: 0, elbowX: -0.16, wristX: -0.16, wristY: Math.PI * 0.5, wristZ: 0, handScale: 1.1 },
  },
  // 5: Left hand crosses chest to RIGHT shoulder (X across chest)
  {
    right: { shoulderX: -1.26, shoulderZ: 0.38, upperArmY: 0.84, elbowX: -1.74, wristX: 0.28, wristY: 0.25, wristZ: -0.15, handScale: 1.08 },
    left: { shoulderX: -1.34, shoulderZ: -0.38, upperArmY: -0.84, elbowX: -1.74, wristX: 0.28, wristY: -0.25, wristZ: 0.15, handScale: 1.08 },
  },
  // 6: Right hand tucked behind right side/back of head
  {
    right: { shoulderX: -2.52, shoulderZ: -0.36, upperArmY: 0.32, elbowX: -1.92, wristX: 0.32, wristY: -0.3, wristZ: 0.18, handScale: 1.08 },
    left: { shoulderX: -1.34, shoulderZ: -0.38, upperArmY: -0.84, elbowX: -1.74, wristX: 0.28, wristY: -0.25, wristZ: 0.15, handScale: 1.08 },
  },
  // 7: Left hand tucked behind left side/back of head
  {
    right: { shoulderX: -2.52, shoulderZ: -0.36, upperArmY: 0.32, elbowX: -1.92, wristX: 0.32, wristY: -0.3, wristZ: 0.18, handScale: 1.08 },
    left: { shoulderX: -2.52, shoulderZ: 0.36, upperArmY: -0.32, elbowX: -1.92, wristX: 0.32, wristY: 0.3, wristZ: -0.18, handScale: 1.08 },
  },
  // 8: Right hand crosses down to LEFT hip
  {
    right: { shoulderX: -0.72, shoulderZ: 0.46, upperArmY: 0.72, elbowX: -1.18, wristX: -0.22, wristY: 0.25, wristZ: 0.18, handScale: 1.08 },
    left: { shoulderX: -2.52, shoulderZ: 0.36, upperArmY: -0.32, elbowX: -1.92, wristX: 0.32, wristY: 0.3, wristZ: -0.18, handScale: 1.08 },
  },
  // 9: Left hand crosses down to RIGHT hip
  {
    right: { shoulderX: -0.72, shoulderZ: 0.46, upperArmY: 0.72, elbowX: -1.18, wristX: -0.22, wristY: 0.25, wristZ: 0.18, handScale: 1.08 },
    left: { shoulderX: -0.78, shoulderZ: -0.46, upperArmY: -0.72, elbowX: -1.18, wristX: -0.22, wristY: -0.25, wristZ: -0.18, handScale: 1.08 },
  },
  // 10: Right hand moves to RIGHT hip (elbow flared out, forearm folded inward)
  {
    right: { shoulderX: -0.08, shoulderZ: -0.74, upperArmY: 1.18, elbowX: -1.5, wristX: 0.12, wristY: -0.35, wristZ: -0.28, handScale: 1.08 },
    left: { shoulderX: -0.78, shoulderZ: -0.46, upperArmY: -0.72, elbowX: -1.18, wristX: -0.22, wristY: -0.25, wristZ: -0.18, handScale: 1.08 },
  },
  // 11: Left hand moves to LEFT hip (classic diamond arms on hips)
  {
    right: { shoulderX: -0.08, shoulderZ: -0.74, upperArmY: 1.18, elbowX: -1.5, wristX: 0.12, wristY: -0.35, wristZ: -0.28, handScale: 1.08 },
    left: { shoulderX: -0.08, shoulderZ: 0.74, upperArmY: -1.18, elbowX: -1.5, wristX: 0.12, wristY: 0.35, wristZ: 0.28, handScale: 1.08 },
  },
  // 12–14: Hey Macarena hip shimmy (hands planted cleanly on hips)
  {
    right: { shoulderX: -0.08, shoulderZ: -0.78, upperArmY: 1.2, elbowX: -1.52, wristX: 0.14, wristY: -0.35, wristZ: -0.3, handScale: 1.08 },
    left: { shoulderX: -0.08, shoulderZ: 0.78, upperArmY: -1.2, elbowX: -1.52, wristX: 0.14, wristY: 0.35, wristZ: 0.3, handScale: 1.08 },
  },
  {
    right: { shoulderX: -0.08, shoulderZ: -0.78, upperArmY: 1.2, elbowX: -1.52, wristX: 0.14, wristY: -0.35, wristZ: -0.3, handScale: 1.08 },
    left: { shoulderX: -0.08, shoulderZ: 0.78, upperArmY: -1.2, elbowX: -1.52, wristX: 0.14, wristY: 0.35, wristZ: 0.3, handScale: 1.08 },
  },
  {
    right: { shoulderX: -0.08, shoulderZ: -0.78, upperArmY: 1.2, elbowX: -1.52, wristX: 0.14, wristY: -0.35, wristZ: -0.3, handScale: 1.08 },
    left: { shoulderX: -0.08, shoulderZ: 0.78, upperArmY: -1.2, elbowX: -1.52, wristX: 0.14, wristY: 0.35, wristZ: 0.3, handScale: 1.08 },
  },
  // 15: Celebratory "Aaaay!" V-arms hop-turn
  {
    right: { shoulderX: -2.25, shoulderZ: -0.62, upperArmY: -0.22, elbowX: -0.32, wristX: -0.2, wristY: -0.4, wristZ: -0.25, handScale: 1.14 },
    left: { shoulderX: -2.25, shoulderZ: 0.62, upperArmY: 0.22, elbowX: -0.32, wristX: -0.2, wristY: 0.4, wristZ: 0.25, handScale: 1.14 },
  },
];

function evaluateMacarena(danceTime: number): CharacterEmotePose {
  // Fit all 16 Macarena moves evenly across the supplied song clip.
  const stepDuration = MACARENA_EMOTE_DURATION_SECONDS / 16;
  const rawStep = Math.max(0, Math.min(15.999, danceTime / stepDuration));
  const stepIdx = Math.floor(rawStep);
  const stepFrac = rawStep - stepIdx;

  // Quick crisp transition during the first 48% of each beat, then hold cleanly on the beat.
  const blend = smoothstep(stepFrac / 0.48);
  const prevPose = stepIdx === 0
    ? { left: MACARENA_REST_LEFT, right: MACARENA_REST_RIGHT }
    : MACARENA_KEYFRAMES[stepIdx - 1];
  const currPose = MACARENA_KEYFRAMES[stepIdx];

  const leftArm = lerpArm(prevPose.left, currPose.left, blend);
  const rightArm = lerpArm(prevPose.right, currPose.right, blend);

  // Rhythmic knee bounce on every single beat + extra dip before the hop
  const beatAngle = rawStep * Math.PI * 2;
  const bounce = (1 - Math.cos(beatAngle)) * 0.5; // 0 at beat peak, 1 mid-beat
  const isShimmy = stepIdx >= 12 && stepIdx <= 14;
  const isHop = stepIdx === 15;

  const shimmyPhase = isShimmy ? Math.sin((rawStep - 12) * Math.PI * 2.2) : Math.sin(rawStep * Math.PI) * 0.35;
  const hopCurve = isHop ? Math.sin(clamp01((stepFrac - 0.12) / 0.78) * Math.PI) : 0;
  const hopY = isHop && stepFrac > 0.12 && stepFrac < 0.9 ? hopCurve * 0.52 : 0;
  const bodyYawOffset = isHop ? smoothstep((stepFrac - 0.1) / 0.8) * Math.PI * 2 : shimmyPhase * 0.08;

  const baseKnee = isHop ? 0.22 + (1 - hopCurve) * 0.55 : 0.26 + bounce * 0.36;
  const leftKneeShift = isShimmy ? Math.max(0, shimmyPhase) * 0.28 : (stepIdx % 2 === 0 ? 0.1 : -0.04);
  const rightKneeShift = isShimmy ? Math.max(0, -shimmyPhase) * 0.28 : (stepIdx % 2 === 1 ? 0.1 : -0.04);

  const leftKneeX = Math.max(0.12, baseKnee + leftKneeShift);
  const rightKneeX = Math.max(0.12, baseKnee + rightKneeShift);
  const leftHipX = -leftKneeX * 0.54;
  const rightHipX = -rightKneeX * 0.54;

  const leftHip: LegEmotePose = {
    hipX: leftHipX,
    hipZ: isShimmy ? -0.1 - shimmyPhase * 0.12 : -0.1,
    kneeX: leftKneeX,
    ankleX: isHop && hopY > 0.05 ? 0.38 : -(leftHipX + leftKneeX),
    ankleZ: isShimmy ? shimmyPhase * 0.08 : 0.05,
  };
  const rightHip: LegEmotePose = {
    hipX: rightHipX,
    hipZ: isShimmy ? 0.1 - shimmyPhase * 0.12 : 0.1,
    kneeX: rightKneeX,
    ankleX: isHop && hopY > 0.05 ? 0.38 : -(rightHipX + rightKneeX),
    ankleZ: isShimmy ? shimmyPhase * 0.08 : -0.05,
  };

  const pelvisY = computePlantedPelvisY(leftHip, rightHip, hopY);

  // Latin hip figure-8 sway during the shimmy and subtle groove during arm steps
  const hipSway = isShimmy ? shimmyPhase : Math.sin(rawStep * Math.PI) * 0.32;
  const sidePulse = isShimmy ? Math.cos((rawStep - 12) * Math.PI * 2.2) : Math.cos(rawStep * Math.PI);

  return {
    bodyYawOffset,
    hopY,
    pelvisX: hipSway * (isShimmy ? 0.13 : 0.045),
    pelvisY,
    pelvisRotX: isShimmy ? -0.06 + sidePulse * 0.1 : -0.04 + bounce * 0.08,
    pelvisRotY: hipSway * (isShimmy ? 0.36 : 0.14),
    pelvisRotZ: hipSway * (isShimmy ? 0.2 : 0.08),
    torsoRotX: isHop ? -0.16 : 0.05 + bounce * 0.06,
    torsoRotY: -hipSway * (isShimmy ? 0.24 : 0.08),
    torsoRotZ: -hipSway * (isShimmy ? 0.14 : 0.05),
    chestRotX: stepIdx >= 6 && stepIdx <= 7 ? -0.14 : 0.04 + sidePulse * 0.05,
    chestRotY: -hipSway * (isShimmy ? 0.16 : 0.08),
    chestRotZ: -hipSway * (isShimmy ? 0.12 : 0.06),
    headRotX: isHop ? -0.2 : 0.04 + bounce * 0.09,
    headRotY: stepIdx === 4 ? -0.18 : stepIdx === 5 ? 0.18 : hipSway * 0.14,
    headRotZ: -hipSway * 0.12,
    leftArm,
    rightArm,
    leftHip,
    rightHip,
    badgePulse: 1,
    jawOpen: 0,
    shieldImpact: 0,
  };
}

export function computeCharacterEmotePose(
  variant: EmoteVariant,
  danceTime: number,
): CharacterEmotePose {
  if (variant === 1) {
    return evaluateMacarena(danceTime);
  }

  const beat = danceTime * 5.4;
  const pulse = Math.sin(beat * Math.PI);
  const sway = Math.sin(beat * 0.5);

  if (variant === 2) {
    // 2: Robot pop-and-lock with sharp 90-deg elbow/wrist locks and knee pops
    const stepRaw = danceTime * 2.4;
    const step = Math.floor(stepRaw) % 4;
    const frac = stepRaw - Math.floor(stepRaw);
    const snap = smoothstep(Math.min(1, frac * 2.6));
    const leadingSide = step % 2 === 0 ? 1 : -1;
    const robotBounce = Math.sin(frac * Math.PI) * 0.18;

    const lKnee = step % 2 === 0 ? 0.72 * snap + 0.15 : 0.16;
    const rKnee = step % 2 === 1 ? 0.72 * snap + 0.15 : 0.16;
    const leftHip: LegEmotePose = {
      hipX: -lKnee * 0.55 - (step % 2 === 0 ? 0.15 : 0),
      hipZ: -0.12,
      kneeX: lKnee,
      ankleX: -(lKnee * 0.45) + (step % 2 === 0 ? 0.25 : 0),
      ankleZ: 0,
    };
    const rightHip: LegEmotePose = {
      hipX: -rKnee * 0.55 - (step % 2 === 1 ? 0.15 : 0),
      hipZ: 0.12,
      kneeX: rKnee,
      ankleX: -(rKnee * 0.45) + (step % 2 === 1 ? 0.25 : 0),
      ankleZ: 0,
    };
    const makeRobotArm = (side: -1 | 1): ArmEmotePose => {
      const lead = side === leadingSide;
      const alt = step >= 2;
      return {
        shoulderX: lead ? (alt ? -1.65 : -1.55) : -0.78,
        shoulderZ: side * (lead ? (alt ? 0.95 : 0.35) : 0.24),
        upperArmY: side * (lead ? (alt ? 0.15 : 0.65) : -0.25),
        elbowX: lead ? -1.52 + robotBounce * 0.2 : -1.25,
        wristX: lead ? 0.55 * snap : -0.35,
        wristY: side * (lead ? 0.9 : -0.4),
        wristZ: side * 0.35,
        handScale: 1.04,
      };
    };

    return {
      bodyYawOffset: leadingSide * 0.22 * snap,
      hopY: 0,
      pelvisX: leadingSide * 0.06 * snap,
      pelvisY: computePlantedPelvisY(leftHip, rightHip, 0),
      pelvisRotX: -0.05,
      pelvisRotY: leadingSide * 0.22 * snap,
      pelvisRotZ: -leadingSide * 0.08 * snap,
      torsoRotX: -0.04 + robotBounce * 0.2,
      torsoRotY: -leadingSide * 0.26 * snap,
      torsoRotZ: -leadingSide * 0.12 * snap,
      chestRotX: 0.08 * snap,
      chestRotY: leadingSide * 0.38 * snap,
      chestRotZ: leadingSide * 0.16 * snap,
      headRotX: step % 2 === 0 ? -0.14 : 0.12,
      headRotY: -leadingSide * 0.32 * snap,
      headRotZ: leadingSide * 0.15 * snap,
      leftArm: makeRobotArm(1),
      rightArm: makeRobotArm(-1),
      leftHip,
      rightHip,
      badgePulse: 1,
      jawOpen: 0,
      shieldImpact: 0,
    };
  }

  if (variant === 3) {
    // 3: Salsa espacial — Cuban hip figure-8, quick alternating knee weight shifts, wrist flourishes
    const sBeat = danceTime * 6.8;
    const cuban = Math.sin(sBeat * 0.5);
    const stepWave = Math.sin(sBeat);
    const lKnee = 0.22 + Math.max(0, stepWave) * 0.68;
    const rKnee = 0.22 + Math.max(0, -stepWave) * 0.68;
    const leftHip: LegEmotePose = {
      hipX: -lKnee * 0.56,
      hipZ: -0.14 - cuban * 0.08,
      kneeX: lKnee,
      ankleX: -(lKnee * 0.44) + Math.max(0, stepWave) * 0.32,
      ankleZ: 0.08 * cuban,
    };
    const rightHip: LegEmotePose = {
      hipX: -rKnee * 0.56,
      hipZ: 0.14 - cuban * 0.08,
      kneeX: rKnee,
      ankleX: -(rKnee * 0.44) + Math.max(0, -stepWave) * 0.32,
      ankleZ: 0.08 * cuban,
    };
    return {
      bodyYawOffset: cuban * 0.26,
      hopY: 0,
      pelvisX: cuban * 0.12,
      pelvisY: computePlantedPelvisY(leftHip, rightHip, 0),
      pelvisRotX: -0.06,
      pelvisRotY: cuban * 0.46,
      pelvisRotZ: -cuban * 0.22,
      torsoRotX: 0.05 + Math.cos(sBeat) * 0.06,
      torsoRotY: -cuban * 0.3,
      torsoRotZ: cuban * 0.16,
      chestRotX: -0.08,
      chestRotY: -cuban * 0.22,
      chestRotZ: cuban * 0.14,
      headRotX: 0.04,
      headRotY: cuban * 0.24,
      headRotZ: -cuban * 0.12,
      leftArm: {
        shoulderX: -1.48 + Math.sin(sBeat + 0.6) * 0.32,
        shoulderZ: 0.68 + Math.cos(sBeat * 0.5) * 0.22,
        upperArmY: 0.35 + cuban * 0.25,
        elbowX: -1.25 + Math.sin(sBeat) * 0.32,
        wristX: Math.sin(sBeat * 1.5) * 0.35,
        wristY: -0.65 + Math.cos(sBeat) * 0.45,
        wristZ: -0.25,
        handScale: 1.08,
      },
      rightArm: {
        shoulderX: -1.32 + Math.sin(sBeat + Math.PI + 0.6) * 0.32,
        shoulderZ: -0.68 - Math.cos(sBeat * 0.5) * 0.22,
        upperArmY: -0.35 + cuban * 0.25,
        elbowX: -1.25 + Math.sin(sBeat + Math.PI) * 0.32,
        wristX: Math.sin(sBeat * 1.5 + Math.PI) * 0.35,
        wristY: 0.65 + Math.cos(sBeat) * 0.45,
        wristZ: 0.25,
        handScale: 1.08,
      },
      leftHip,
      rightHip,
      badgePulse: 1,
      jawOpen: 0,
      shieldImpact: 0,
    };
  }

  if (variant === 4) {
    // 4: Moonwalk — sharp knee pop with pointed toe alternating with flat-footed glide, hat-brim hand
    const mBeat = danceTime * 4.4;
    const cycle = Math.sin(mBeat);
    const leftPop = Math.max(0, cycle);
    const rightPop = Math.max(0, -cycle);
    const glideSlide = Math.cos(mBeat);

    const lKnee = 0.14 + leftPop * 0.88;
    const rKnee = 0.14 + rightPop * 0.88;
    const leftHip: LegEmotePose = {
      hipX: -0.45 * leftPop + 0.26 * glideSlide,
      hipZ: -0.08,
      kneeX: lKnee,
      // Pointed toe when knee bends, flat glide when extended
      ankleX: leftPop > 0.2 ? 0.52 * leftPop : -(-0.45 * leftPop + 0.26 * glideSlide + lKnee),
      ankleZ: 0,
    };
    const rightHip: LegEmotePose = {
      hipX: -0.45 * rightPop - 0.26 * glideSlide,
      hipZ: 0.08,
      kneeX: rKnee,
      ankleX: rightPop > 0.2 ? 0.52 * rightPop : -(-0.45 * rightPop - 0.26 * glideSlide + rKnee),
      ankleZ: 0,
    };
    return {
      bodyYawOffset: Math.sin(mBeat * 0.5) * 0.14,
      hopY: 0,
      pelvisX: Math.sin(mBeat * 0.5) * 0.05,
      pelvisY: computePlantedPelvisY(leftHip, rightHip, 0),
      pelvisRotX: -0.1,
      pelvisRotY: Math.sin(mBeat * 0.5) * 0.18,
      pelvisRotZ: cycle * 0.08,
      torsoRotX: -0.16,
      torsoRotY: -Math.sin(mBeat * 0.5) * 0.14,
      torsoRotZ: -cycle * 0.07,
      chestRotX: -0.14,
      chestRotY: 0,
      chestRotZ: 0.06 * Math.sin(mBeat * 0.5),
      headRotX: 0.22,
      headRotY: -Math.sin(mBeat * 0.5) * 0.22,
      headRotZ: 0.08,
      // Right hand up near hat brim, left arm swinging smoothly at hip
      rightArm: {
        shoulderX: -2.05,
        shoulderZ: -0.34,
        upperArmY: 0.28,
        elbowX: -1.78,
        wristX: 0.25,
        wristY: 0.3,
        wristZ: 0.2,
        handScale: 1.06,
      },
      leftArm: {
        shoulderX: -0.35 + glideSlide * 0.45,
        shoulderZ: 0.28,
        upperArmY: 0.15,
        elbowX: -0.62 - Math.abs(glideSlide) * 0.28,
        wristX: -0.25,
        wristY: -0.3,
        wristZ: -0.15,
        handScale: 1.04,
      },
      leftHip,
      rightHip,
      badgePulse: 1,
      jawOpen: 0,
      shieldImpact: 0,
    };
  }

  if (variant === 5) {
    // 5: Dança da vitória — deep squat launch into high celebratory hops & alternating sky fist pumps
    const vBeat = danceTime * 5.2;
    const hopSine = Math.sin(vBeat);
    const airPhase = Math.max(0, hopSine);
    const crouchPhase = Math.max(0, -hopSine);
    const raisedSide = Math.sin(vBeat * 0.5) >= 0 ? 1 : -1;

    const kneeBend = 0.22 + crouchPhase * 0.78 + airPhase * 0.34;
    const leftHip: LegEmotePose = {
      hipX: -kneeBend * 0.55 + Math.sin(vBeat * 0.5) * 0.18,
      hipZ: -0.16,
      kneeX: kneeBend,
      ankleX: airPhase > 0.2 ? 0.42 * airPhase : -(kneeBend * 0.45),
      ankleZ: 0.06,
    };
    const rightHip: LegEmotePose = {
      hipX: -kneeBend * 0.55 - Math.sin(vBeat * 0.5) * 0.18,
      hipZ: 0.16,
      kneeX: kneeBend,
      ankleX: airPhase > 0.2 ? 0.42 * airPhase : -(kneeBend * 0.45),
      ankleZ: -0.06,
    };
    const makeVictoryArm = (side: -1 | 1): ArmEmotePose => {
      const raised = side === raisedSide;
      return {
        shoulderX: raised ? -2.45 - airPhase * 0.22 : -1.15 - crouchPhase * 0.2,
        shoulderZ: side * (raised ? 0.48 : 0.34),
        upperArmY: side * 0.22,
        elbowX: raised ? -0.48 + crouchPhase * 0.35 : -1.45,
        wristX: -0.18,
        wristY: side * 0.45,
        wristZ: side * 0.2,
        handScale: raised ? 1.15 : 1.04,
      };
    };

    return {
      bodyYawOffset: Math.sin(vBeat * 0.5) * 0.2,
      hopY: airPhase * 0.42,
      pelvisX: 0,
      pelvisY: computePlantedPelvisY(leftHip, rightHip, airPhase * 0.42),
      pelvisRotX: crouchPhase * 0.16 - airPhase * 0.1,
      pelvisRotY: Math.sin(vBeat * 0.5) * 0.25,
      pelvisRotZ: -Math.sin(vBeat * 0.5) * 0.09,
      torsoRotX: crouchPhase * 0.18 - airPhase * 0.16,
      torsoRotY: -Math.sin(vBeat * 0.5) * 0.18,
      torsoRotZ: Math.sin(vBeat * 0.5) * 0.14,
      chestRotX: -airPhase * 0.16 + crouchPhase * 0.1,
      chestRotY: Math.sin(vBeat * 0.5) * 0.12,
      chestRotZ: Math.sin(vBeat * 0.5) * 0.1,
      headRotX: -0.16 * airPhase + 0.08 * crouchPhase,
      headRotY: -Math.sin(vBeat * 0.5) * 0.16,
      headRotZ: -Math.sin(vBeat * 0.5) * 0.1,
      leftArm: makeVictoryArm(1),
      rightArm: makeVictoryArm(-1),
      leftHip,
      rightHip,
      badgePulse: 1,
      jawOpen: 0,
      shieldImpact: 0,
    };
  }

  if (variant === 6) {
    // 6: Six Seven — signature palm-up balancing gesture ("6-7") with deep knee bounce & shoulder sway
    const s67Beat = danceTime * 6.2;
    const weigh = Math.sin(s67Beat); // alternates left vs right palm up/down
    const groove = Math.sin(s67Beat * 0.5);
    const kneeDip = 0.34 + (1 - Math.cos(s67Beat * 2)) * 0.22;

    const leftHip: LegEmotePose = {
      hipX: -kneeDip * 0.56 - Math.max(0, groove) * 0.14,
      hipZ: -0.14,
      kneeX: kneeDip + Math.max(0, groove) * 0.22,
      ankleX: -(kneeDip * 0.44),
      ankleZ: groove * 0.06,
    };
    const rightHip: LegEmotePose = {
      hipX: -kneeDip * 0.56 - Math.max(0, -groove) * 0.14,
      hipZ: 0.14,
      kneeX: kneeDip + Math.max(0, -groove) * 0.22,
      ankleX: -(kneeDip * 0.44),
      ankleZ: groove * 0.06,
    };

    const makeSixSevenArm = (side: -1 | 1): ArmEmotePose => {
      const phaseVal = side > 0 ? weigh : -weigh;
      return {
        // Arms angled forward & slightly outward so both palms sit clearly in front of chest
        shoulderX: -0.62 + phaseVal * 0.24,
        shoulderZ: side * (0.28 + Math.abs(phaseVal) * 0.06),
        upperArmY: -side * 0.14,
        elbowX: -1.12 + phaseVal * 0.26,
        // Palms rotated upward in alternating weighing-scale pumps
        wristX: -0.34 + phaseVal * 0.16,
        wristY: -side * Math.PI * 0.48,
        wristZ: -side * 0.12,
        handScale: 1.12 + Math.max(0, phaseVal) * 0.08,
      };
    };

    return {
      bodyYawOffset: sway * 0.12,
      hopY: Math.max(0, pulse) * 0.06,
      pelvisX: groove * 0.07,
      pelvisY: computePlantedPelvisY(leftHip, rightHip, Math.max(0, pulse) * 0.06),
      pelvisRotX: -0.05,
      pelvisRotY: groove * 0.18,
      pelvisRotZ: -groove * 0.1,
      torsoRotX: 0.08 + Math.abs(weigh) * 0.05,
      torsoRotY: groove * 0.12,
      torsoRotZ: groove * 0.1,
      chestRotX: 0.04,
      chestRotY: -groove * 0.1,
      chestRotZ: groove * 0.1,
      headRotX: 0.05 + Math.sin(s67Beat * 2) * 0.09,
      headRotY: groove * 0.14,
      headRotZ: -groove * 0.1,
      leftArm: makeSixSevenArm(1),
      rightArm: makeSixSevenArm(-1),
      leftHip,
      rightHip,
      badgePulse: 1 + Math.max(0, Math.sin(danceTime * 13)) * 0.12,
      jawOpen: 0,
      shieldImpact: 0,
    };
  }

  if (variant === 7) {
    // 7: Caveira batendo no escudo — viral screaming skeleton warrior banging sword on round shield
    return evaluateSkeletonShieldBash(danceTime);
  }

  if (variant === 8) {
    return evaluateChickenTaunt(danceTime);
  }

  if (variant === 9) {
    return evaluateLaughTaunt(danceTime);
  }

  if (variant === 10) {
    return evaluateCrybabyTaunt(danceTime);
  }

  if (variant === 11) {
    return evaluateCossackDance(danceTime);
  }

  return evaluateDizzySpin(danceTime);
}

function evaluateSkeletonShieldBash(danceTime: number): CharacterEmotePose {
  const duration = SKELETON_SHIELD_EMOTE_DURATION_SECONDS;
  const clampedTime = Math.max(0, Math.min(duration, danceTime));
  const hits = SKELETON_SHIELD_HIT_TIMES;

  // Evaluate strike (0 = wide-open sword windup, 1 = slammed onto shield front face)
  // locked 1:1 to every metallic clang timestamp in skeleton-with-shield_5533991a.mp3.
  let strike = 0;
  let tempoIntensity = 0;

  if (clampedTime < hits[0]) {
    // 0.00s..0.34s: raise shield & fling sword wide open, then whip into first clang at 0.34s
    const prepEnd = 0.16;
    if (clampedTime < prepEnd) {
      strike = 0.04 * (1 - smoothstep(clampedTime / prepEnd));
    } else {
      const swingT = (clampedTime - prepEnd) / (hits[0] - prepEnd);
      strike = Math.pow(smoothstep(swingT), 1.35);
    }
    tempoIntensity = 0.15;
  } else if (clampedTime >= hits[hits.length - 1]) {
    // Final clang hold (5.89s..5.95s)
    const tailT = clamp01((clampedTime - hits[hits.length - 1]) / Math.max(0.02, duration - hits[hits.length - 1]));
    strike = 1 - Math.sin(tailT * Math.PI * 0.5) * 0.06;
    tempoIntensity = 1.0;
  } else {
    let segIdx = 0;
    for (let i = 0; i < hits.length - 1; i++) {
      if (clampedTime >= hits[i] && clampedTime < hits[i + 1]) {
        segIdx = i;
        break;
      }
    }
    const prevHit = hits[segIdx];
    const nextHit = hits[segIdx + 1];
    const gap = nextHit - prevHit;
    const localT = clampedTime - prevHit;
    const u = localT / gap;

    if (gap > 0.65) {
      // Quiet breath/pullback pauses (1.98s->3.54s and 4.36s->5.48s):
      // crisp recoil & wide pullback, menacing hold, then fierce whip into next burst
      const pullbackDur = 0.34;
      const windupSwingDur = 0.2;
      const swingStart = gap - windupSwingDur;
      if (localT < pullbackDur) {
        strike = 1 - smoothstep(localT / pullbackDur);
      } else if (localT < swingStart) {
        strike = 0;
      } else {
        strike = Math.pow(smoothstep((localT - swingStart) / windupSwingDur), 1.3);
      }
      tempoIntensity = clampedTime > 4.36 ? 0.65 : 0.25;
    } else if (gap >= 0.4) {
      // Phase 1 slow heavy hits (0.53->1.03->1.52->1.98): full 100% wide-open pullback
      const split = 0.58;
      if (u < split) {
        strike = 1 - smoothstep(u / split);
      } else {
        strike = Math.pow(smoothstep((u - split) / (1 - split)), 1.35);
      }
      tempoIntensity = 0.3;
    } else if (gap >= 0.18) {
      // Phase 2 medium-fast escalation (3.64->3.89->4.14->4.36) & opening double (0.34->0.53)
      const pullbackFloor = clamp01(0.28 - (gap - 0.18) * 0.9);
      const split = 0.52;
      if (u < split) {
        strike = 1 - smoothstep(u / split) * (1 - pullbackFloor);
      } else {
        strike = pullbackFloor + Math.pow(smoothstep((u - split) / (1 - split)), 1.2) * (1 - pullbackFloor);
      }
      tempoIntensity = clampedTime > 3.4 ? 0.72 : 0.45;
    } else {
      // Phase 3 rapid-fire shield drumming (5.48->5.53->5.65->5.78->5.89) & 3.54->3.64 double
      const pullbackFloor = clamp01(0.46 + (0.18 - gap) * 1.85);
      const split = 0.5;
      if (u < split) {
        strike = 1 - smoothstep(u / split) * (1 - pullbackFloor);
      } else {
        strike = pullbackFloor + smoothstep((u - split) / (1 - split)) * (1 - pullbackFloor);
      }
      tempoIntensity = clampedTime > 5.0 ? 1.0 : 0.75;
    }
  }

  // Sharp shield-impact recoil pulse peaking at 1.0 on each exact hit timestamp
  let impactPulse = 0;
  for (const hitT of hits) {
    const dtAfter = clampedTime - hitT;
    if (dtAfter >= -0.014 && dtAfter < 0.095) {
      const val = dtAfter < 0
        ? 1 + dtAfter / 0.014
        : Math.pow(1 - dtAfter / 0.095, 1.5);
      if (val > impactPulse) impactPulse = val;
    }
  }

  // Vocal scream envelope matches the 3 audio bursts:
  // Burst 1 scream (0.36..2.55s), quiet breath, Burst 2 (3.56..4.52s), breath, Burst 3 (5.48..5.95s)
  const inBurst1 = clampedTime >= 0.34 && clampedTime <= 2.68;
  const inBurst2 = clampedTime >= 3.52 && clampedTime <= 4.55;
  const inBurst3 = clampedTime >= 5.42;
  const screamingNow = inBurst1 || inBurst2 || inBurst3;
  const breathEase = screamingNow ? 1 : 0.32;

  // Sturdy warrior squat that pumps with every clang
  const stanceKnee = 0.44 + strike * 0.12 + impactPulse * 0.1;
  const weightSway = Math.sin(clampedTime * (5.5 + tempoIntensity * 4.5)) * 0.055;
  const leftHip: LegEmotePose = {
    hipX: -stanceKnee * 0.54,
    hipZ: -0.22,
    kneeX: stanceKnee,
    ankleX: -(stanceKnee * 0.46),
    ankleZ: 0.08,
  };
  const rightHip: LegEmotePose = {
    hipX: -stanceKnee * 0.54,
    hipZ: 0.22,
    kneeX: stanceKnee,
    ankleX: -(stanceKnee * 0.46),
    ankleZ: -0.08,
  };

  // Left arm braces the round shield centered squarely over the chest, below the screaming skull jaw
  const leftArm: ArmEmotePose = {
    shoulderX: -0.76 - impactPulse * 0.08,
    shoulderZ: 0.16 + impactPulse * 0.04,
    upperArmY: -1.16 - strike * 0.08,
    elbowX: -1.24 + impactPulse * 0.13,
    wristX: 0.14 - impactPulse * 0.09,
    wristY: 0.24,
    wristZ: 0.1,
    handScale: 1.02,
  };

  // Right arm swings between wide-open sword windup and cross-chest shield bash
  const rightWindup: ArmEmotePose = {
    shoulderX: -0.95,
    shoulderZ: -0.92,
    upperArmY: -0.38,
    elbowX: -0.62,
    wristX: -0.22,
    wristY: -0.25,
    wristZ: -0.15,
    handScale: 1.04,
  };
  const rightBash: ArmEmotePose = {
    shoulderX: -1.18,
    shoulderZ: 0.34,
    upperArmY: 0.96,
    elbowX: -0.88,
    wristX: -0.18,
    wristY: 0.14,
    wristZ: -0.18,
    handScale: 1.06,
  };
  const rightArm = lerpArm(rightWindup, rightBash, strike);

  // Scream vibration in the skull head & wide-open lower jaw
  const roarJitter = screamingNow ? Math.sin(clampedTime * (26 + tempoIntensity * 12)) * 0.036 : 0;
  const jawPulse = screamingNow ? Math.sin(clampedTime * 19) * 0.07 : 0;
  const jawOpen = clamp01((0.46 + strike * 0.14 + impactPulse * 0.2 + jawPulse) * breathEase + (screamingNow ? 0.22 : 0.14));

  return {
    bodyYawOffset: -0.04 + strike * 0.08 + weightSway * 0.4,
    hopY: 0,
    pelvisX: weightSway * 0.4,
    pelvisY: computePlantedPelvisY(leftHip, rightHip, 0),
    pelvisRotX: -0.08 - impactPulse * 0.045,
    pelvisRotY: -0.06 + strike * 0.14,
    pelvisRotZ: weightSway * 0.5,
    torsoRotX: 0.06 + strike * 0.08,
    torsoRotY: -0.08 + strike * 0.18,
    torsoRotZ: -0.03 + strike * 0.06,
    chestRotX: -0.1 + strike * 0.12,
    chestRotY: -0.1 + strike * 0.22,
    chestRotZ: -0.04 + strike * 0.06,
    headRotX: -0.26 - (screamingNow ? 0.12 : 0) - impactPulse * 0.09 + roarJitter,
    headRotY: Math.sin(clampedTime * 6.5) * 0.14 - strike * 0.08,
    headRotZ: Math.sin(clampedTime * 9.2) * 0.07,
    leftArm,
    rightArm,
    leftHip,
    rightHip,
    badgePulse: 1,
    jawOpen,
    shieldImpact: impactPulse,
  };
}

function evaluateChickenTaunt(danceTime: number): CharacterEmotePose {
  // 8: Dança da Galinha — flapping tucked wings, head pecking forward & high-stepping rooster strut
  const flap = (1 - Math.cos(danceTime * 17.5)) * 0.5;
  const peck = Math.max(0, Math.sin(danceTime * 11.2));
  const strut = Math.sin(danceTime * 8.4);
  const leftLift = Math.max(0, strut);
  const rightLift = Math.max(0, -strut);
  const hopY = Math.max(0, Math.abs(Math.sin(danceTime * 8.4)) - 0.68) * 0.28;

  const leftHip: LegEmotePose = {
    hipX: -0.22 - leftLift * 0.78,
    hipZ: -0.14,
    kneeX: 0.24 + leftLift * 0.96,
    ankleX: leftLift > 0.2 ? 0.52 * leftLift : -(0.02),
    ankleZ: 0.05,
  };
  const rightHip: LegEmotePose = {
    hipX: -0.22 - rightLift * 0.78,
    hipZ: 0.14,
    kneeX: 0.24 + rightLift * 0.96,
    ankleX: rightLift > 0.2 ? 0.52 * rightLift : -(0.02),
    ankleZ: -0.05,
  };

  return {
    bodyYawOffset: strut * 0.18,
    hopY,
    pelvisX: strut * 0.07,
    pelvisY: computePlantedPelvisY(leftHip, rightHip, hopY),
    pelvisRotX: 0.08,
    pelvisRotY: strut * 0.22,
    pelvisRotZ: -strut * 0.12,
    torsoRotX: 0.16 + peck * 0.14,
    torsoRotY: -strut * 0.16,
    torsoRotZ: strut * 0.08,
    chestRotX: 0.14 + peck * 0.22,
    chestRotY: strut * 0.14,
    chestRotZ: -strut * 0.08,
    headRotX: -0.14 + peck * 0.62,
    headRotY: strut * 0.16,
    headRotZ: -strut * 0.12,
    leftArm: {
      shoulderX: -0.36 - flap * 0.2,
      shoulderZ: 0.52 + flap * 0.96,
      upperArmY: -0.78,
      elbowX: -2.18,
      wristX: 0.44,
      wristY: -0.45,
      wristZ: -0.22 - flap * 0.25,
      handScale: 1.06,
    },
    rightArm: {
      shoulderX: -0.36 - flap * 0.2,
      shoulderZ: -(0.52 + flap * 0.96),
      upperArmY: 0.78,
      elbowX: -2.18,
      wristX: 0.44,
      wristY: 0.45,
      wristZ: 0.22 + flap * 0.25,
      handScale: 1.06,
    },
    leftHip,
    rightHip,
    badgePulse: 1,
    jawOpen: 0,
    shieldImpact: 0,
  };
}

function evaluateLaughTaunt(danceTime: number): CharacterEmotePose {
  // 9: Zoando — pointing mockingly at the enemy while clutching belly & throwing head back laughing
  const laughPulse = (1 - Math.cos(danceTime * 14.0)) * 0.5;
  const jab = Math.sin(danceTime * 8.2);
  const sway = Math.sin(danceTime * 4.1);
  const kneeBounce = 0.3 + laughPulse * 0.44;

  const leftHip: LegEmotePose = {
    hipX: -kneeBounce * 0.56,
    hipZ: -0.16,
    kneeX: kneeBounce + Math.max(0, sway) * 0.14,
    ankleX: -(kneeBounce * 0.44),
    ankleZ: 0.05,
  };
  const rightHip: LegEmotePose = {
    hipX: -kneeBounce * 0.56,
    hipZ: 0.16,
    kneeX: kneeBounce + Math.max(0, -sway) * 0.14,
    ankleX: -(kneeBounce * 0.44),
    ankleZ: -0.05,
  };

  return {
    bodyYawOffset: -0.18 + sway * 0.1,
    hopY: Math.max(0, laughPulse - 0.75) * 0.14,
    pelvisX: sway * 0.05,
    pelvisY: computePlantedPelvisY(leftHip, rightHip, Math.max(0, laughPulse - 0.75) * 0.14),
    pelvisRotX: -0.12,
    pelvisRotY: -0.14 + sway * 0.14,
    pelvisRotZ: sway * 0.08,
    torsoRotX: -0.1 - laughPulse * 0.14,
    torsoRotY: 0.16,
    torsoRotZ: -sway * 0.09,
    chestRotX: -0.14 - laughPulse * 0.22,
    chestRotY: 0.18 + sway * 0.08,
    chestRotZ: -sway * 0.08,
    headRotX: -0.36 - laughPulse * 0.24,
    headRotY: sway * 0.22,
    headRotZ: sway * 0.14,
    // Left arm clutches belly shaking with laughter
    leftArm: {
      shoulderX: -0.62,
      shoulderZ: 0.22,
      upperArmY: -0.96,
      elbowX: -1.58 - laughPulse * 0.18,
      wristX: 0.34,
      wristY: -0.4,
      wristZ: 0.22,
      handScale: 1.06,
    },
    // Right arm jabs forward pointing at the opponent
    rightArm: {
      shoulderX: -1.58 + jab * 0.22,
      shoulderZ: -0.08,
      upperArmY: 0.12,
      elbowX: -0.14 + Math.max(0, -jab) * 0.12,
      wristX: -0.26,
      wristY: 0.56,
      wristZ: 0.14,
      handScale: 1.2 + Math.max(0, jab) * 0.14,
    },
    leftHip,
    rightHip,
    badgePulse: 1,
    jawOpen: 0,
    shieldImpact: 0,
  };
}

function evaluateCrybabyTaunt(danceTime: number): CharacterEmotePose {
  // 10: Chora Mais (Mimimi) — fake crying rubbing both eyes + mocking hip wiggle, ending with a cheeky shrug
  const scrub = Math.sin(danceTime * 10.5);
  const hipWiggle = Math.sin(danceTime * 6.2);
  const stomp = Math.sin(danceTime * 7.8);
  const shrugStart = EMOTE_DURATION_SECONDS - 1.15;
  const shrugT = smoothstep((danceTime - shrugStart) / 0.36);

  const leftCryArm: ArmEmotePose = {
    shoulderX: -1.86 + scrub * 0.24,
    shoulderZ: 0.24,
    upperArmY: -0.34,
    elbowX: -1.84 + scrub * 0.18,
    wristX: 0.34,
    wristY: -0.45,
    wristZ: 0.2,
    handScale: 1.08,
  };
  const rightCryArm: ArmEmotePose = {
    shoulderX: -1.86 - scrub * 0.24,
    shoulderZ: -0.24,
    upperArmY: 0.34,
    elbowX: -1.84 - scrub * 0.18,
    wristX: 0.34,
    wristY: 0.45,
    wristZ: -0.2,
    handScale: 1.08,
  };

  const leftShrugArm: ArmEmotePose = {
    shoulderX: -0.78,
    shoulderZ: 0.92,
    upperArmY: 0.32,
    elbowX: -1.16,
    wristX: -0.24,
    wristY: -1.2,
    wristZ: -0.18,
    handScale: 1.14,
  };
  const rightShrugArm: ArmEmotePose = {
    shoulderX: -0.78,
    shoulderZ: -0.92,
    upperArmY: -0.32,
    elbowX: -1.16,
    wristX: -0.24,
    wristY: 1.2,
    wristZ: 0.18,
    handScale: 1.14,
  };

  const leftKnee = 0.24 + Math.max(0, stomp) * 0.48;
  const rightKnee = 0.24 + Math.max(0, -stomp) * 0.48;
  const leftHip: LegEmotePose = {
    hipX: -leftKnee * 0.56,
    hipZ: -0.14 - hipWiggle * 0.08,
    kneeX: leftKnee,
    ankleX: -(leftKnee * 0.44) + Math.max(0, stomp) * 0.22,
    ankleZ: hipWiggle * 0.06,
  };
  const rightHip: LegEmotePose = {
    hipX: -rightKnee * 0.56,
    hipZ: 0.14 - hipWiggle * 0.08,
    kneeX: rightKnee,
    ankleX: -(rightKnee * 0.44) + Math.max(0, -stomp) * 0.22,
    ankleZ: hipWiggle * 0.06,
  };

  return {
    bodyYawOffset: hipWiggle * 0.14 * (1 - shrugT),
    hopY: 0,
    pelvisX: hipWiggle * 0.11 * (1 - shrugT),
    pelvisY: computePlantedPelvisY(leftHip, rightHip, 0),
    pelvisRotX: -0.05,
    pelvisRotY: hipWiggle * 0.32 * (1 - shrugT),
    pelvisRotZ: -hipWiggle * 0.18 * (1 - shrugT),
    torsoRotX: 0.08 * (1 - shrugT) - 0.08 * shrugT,
    torsoRotY: -hipWiggle * 0.22 * (1 - shrugT),
    torsoRotZ: hipWiggle * 0.12 * (1 - shrugT),
    chestRotX: 0.06 * (1 - shrugT) - 0.1 * shrugT,
    chestRotY: -hipWiggle * 0.16 * (1 - shrugT),
    chestRotZ: hipWiggle * 0.12,
    headRotX: 0.18 * (1 - shrugT) - 0.1 * shrugT,
    headRotY: Math.sin(danceTime * 7.5) * 0.28 * (1 - shrugT),
    headRotZ: Math.sin(danceTime * 7.5) * 0.18 * (1 - shrugT) + 0.16 * shrugT,
    leftArm: lerpArm(leftCryArm, leftShrugArm, shrugT),
    rightArm: lerpArm(rightCryArm, rightShrugArm, shrugT),
    leftHip,
    rightHip,
    badgePulse: 1,
    jawOpen: 0,
    shieldImpact: 0,
  };
}

function evaluateCossackDance(danceTime: number): CharacterEmotePose {
  // 11: Dança do Cossaco — crossed arms & deep squat alternating forward leg kicks
  const cBeat = danceTime * 6.4;
  const phase = Math.sin(cBeat);
  const leftKick = smoothstep(Math.max(0, phase) * 1.15);
  const rightKick = smoothstep(Math.max(0, -phase) * 1.15);
  const hopY = Math.max(0, Math.abs(Math.cos(cBeat)) - 0.56) * 0.24;

  const leftSupportKnee = 1.06 * (1 - leftKick * 0.86);
  const rightSupportKnee = 1.06 * (1 - rightKick * 0.86);

  const leftHip: LegEmotePose = {
    hipX: lerp(-leftSupportKnee * 0.56, -1.46, leftKick),
    hipZ: -0.14 - leftKick * 0.08,
    kneeX: leftKick > 0.3 ? lerp(leftSupportKnee, 0.14, leftKick) : leftSupportKnee,
    ankleX: leftKick > 0.3 ? -0.35 * leftKick : -(leftSupportKnee * 0.44),
    ankleZ: 0.06,
  };
  const rightHip: LegEmotePose = {
    hipX: lerp(-rightSupportKnee * 0.56, -1.46, rightKick),
    hipZ: 0.14 + rightKick * 0.08,
    kneeX: rightKick > 0.3 ? lerp(rightSupportKnee, 0.14, rightKick) : rightSupportKnee,
    ankleX: rightKick > 0.3 ? -0.35 * rightKick : -(rightSupportKnee * 0.44),
    ankleZ: -0.06,
  };

  const armBounce = Math.abs(Math.cos(cBeat)) * 0.1;
  return {
    bodyYawOffset: -phase * 0.18,
    hopY,
    pelvisX: -phase * 0.06,
    pelvisY: computePlantedPelvisY(leftHip, rightHip, hopY),
    pelvisRotX: -0.14,
    pelvisRotY: -phase * 0.24,
    pelvisRotZ: phase * 0.08,
    torsoRotX: 0.12,
    torsoRotY: phase * 0.18,
    torsoRotZ: -phase * 0.08,
    chestRotX: 0.08 + armBounce,
    chestRotY: phase * 0.16,
    chestRotZ: -phase * 0.06,
    headRotX: -0.06,
    headRotY: -phase * 0.18,
    headRotZ: phase * 0.08,
    leftArm: {
      shoulderX: -1.16 - armBounce,
      shoulderZ: -0.26,
      upperArmY: -0.98,
      elbowX: -1.72,
      wristX: 0.28,
      wristY: -0.35,
      wristZ: -0.18,
      handScale: 1.06,
    },
    rightArm: {
      shoulderX: -1.08 - armBounce,
      shoulderZ: 0.26,
      upperArmY: 0.98,
      elbowX: -1.72,
      wristX: 0.28,
      wristY: 0.35,
      wristZ: 0.18,
      handScale: 1.06,
    },
    leftHip,
    rightHip,
    badgePulse: 1,
    jawOpen: 0,
    shieldImpact: 0,
  };
}

function evaluateDizzySpin(danceTime: number): CharacterEmotePose {
  // 12: Pião Maluco — starts slowly, spins up, then stutters and loses balance
  // as the fan sound falters around its midpoint.
  const duration = DIZZY_SPIN_EMOTE_DURATION_SECONDS;
  const spinEnd = duration * 0.46;
  const stallEnd = duration * 0.68;
  const stallDuration = stallEnd - spinEnd;
  const isAccelerating = danceTime < spinEnd;
  const spinProgress = clamp01(danceTime / spinEnd);
  const failureProgress = clamp01((danceTime - spinEnd) / stallDuration);
  const recoveryProgress = clamp01((danceTime - stallEnd) / (duration - stallEnd));
  const dizzyTime = Math.max(0, danceTime - spinEnd);
  const dizzyWave = Math.sin(dizzyTime * 5.4);
  const dizzyWaveCos = Math.cos(dizzyTime * 5.4);
  const fallProgress = clamp01((failureProgress - 0.08) / 0.84);
  const fallWeight = Math.sin(fallProgress * Math.PI);
  const fallSide = Math.cos(failureProgress * Math.PI * 0.85);

  const fullSpinYaw = Math.PI * 2 * 6.5;
  const peakSpinSpeed = (2 * fullSpinYaw) / spinEnd;
  const spinYawAtEnd = fullSpinYaw * spinProgress * spinProgress;
  const deceleratedYaw = fullSpinYaw + peakSpinSpeed * stallDuration * (failureProgress - failureProgress ** 2 / 2);
  const stutter = isAccelerating
    ? 0
    : Math.sin(danceTime * 10.5) * Math.sin(failureProgress * Math.PI) * 0.15;
  const coastingYaw = fullSpinYaw + peakSpinSpeed * stallDuration * 0.5;
  const spinningYaw = isAccelerating
    ? spinYawAtEnd
    : danceTime < stallEnd
      ? deceleratedYaw + stutter
      : coastingYaw;
  const bodyYawOffset = danceTime < stallEnd
    ? spinningYaw + (danceTime < spinEnd ? 0 : dizzyWave * 0.11 * Math.sin(failureProgress * Math.PI))
    : coastingYaw + dizzyWave * 0.3 * (1 - recoveryProgress * 0.2);

  const spinPulse = isAccelerating ? Math.sin(danceTime * 13.5) * 0.5 + 0.5 : 0;
  const hopY = isAccelerating ? Math.sin(spinProgress * Math.PI) * spinPulse * 0.16 : fallWeight * 0.035;
  const kneeBend = isAccelerating
    ? 0.2 + spinPulse * 0.18
    : danceTime < stallEnd
      ? 0.28 + Math.abs(dizzyWave) * 0.22 + fallWeight * 0.38
      : 0.52 + Math.abs(dizzyWave) * 0.2 * (1 - recoveryProgress * 0.25);

  const leftHip: LegEmotePose = {
    hipX: -kneeBend * 0.55,
    hipZ: -0.18 - dizzyWave * 0.12,
    kneeX: kneeBend,
    ankleX: -(kneeBend * 0.45),
    ankleZ: 0.1 * dizzyWave,
  };
  const rightHip: LegEmotePose = {
    hipX: -kneeBend * 0.55,
    hipZ: 0.18 - dizzyWave * 0.12,
    kneeX: kneeBend,
    ankleX: -(kneeBend * 0.45),
    ankleZ: 0.1 * dizzyWave,
  };

  const armDrop = isAccelerating
    ? 0
    : Math.max(smoothstep(failureProgress * 0.9) * 0.88, smoothstep(recoveryProgress * 0.65));
  const leftSpinArm: ArmEmotePose = {
    shoulderX: -0.12,
    shoulderZ: 1.48,
    upperArmY: 0,
    elbowX: -0.08,
    wristX: 0.12,
    wristY: 0.65,
    wristZ: 0.35,
    handScale: 1.12,
  };
  const rightSpinArm: ArmEmotePose = {
    shoulderX: -0.12,
    shoulderZ: -1.48,
    upperArmY: 0,
    elbowX: -0.08,
    wristX: 0.12,
    wristY: -0.65,
    wristZ: -0.35,
    handScale: 1.12,
  };
  const leftDizzyArm: ArmEmotePose = {
    shoulderX: -0.58 + dizzyWave * 0.32 - fallWeight * 0.24,
    shoulderZ: 0.62 + dizzyWaveCos * 0.26 - fallWeight * 0.42,
    upperArmY: -0.25,
    elbowX: -0.82 - fallWeight * 0.36,
    wristX: 0.22,
    wristY: -0.4,
    wristZ: 0.2,
    handScale: 1.04,
  };
  const rightDizzyArm: ArmEmotePose = {
    shoulderX: -0.58 - dizzyWave * 0.32 - fallWeight * 0.24,
    shoulderZ: -0.62 + dizzyWaveCos * 0.26 + fallWeight * 0.42,
    upperArmY: 0.25,
    elbowX: -0.82 - fallWeight * 0.36,
    wristX: 0.22,
    wristY: 0.4,
    wristZ: -0.2,
    handScale: 1.04,
  };

  return {
    bodyYawOffset,
    hopY,
    pelvisX: dizzyWave * 0.12 + fallWeight * 0.12,
    pelvisY: computePlantedPelvisY(leftHip, rightHip, hopY),
    pelvisRotX: -0.08 + dizzyWaveCos * 0.1 + fallWeight * 0.12,
    pelvisRotY: dizzyWave * 0.22,
    pelvisRotZ: dizzyWave * 0.16 + fallWeight * 0.2,
    torsoRotX: isAccelerating ? 0.12 : dizzyWaveCos * 0.2 + fallWeight * 0.58,
    torsoRotY: dizzyWave * 0.18,
    torsoRotZ: dizzyWave * 0.24 + fallWeight * fallSide * 0.82,
    chestRotX: isAccelerating ? 0.1 : dizzyWaveCos * 0.18 + fallWeight * 0.42,
    chestRotY: isAccelerating ? 0.15 : -dizzyWave * 0.18,
    chestRotZ: dizzyWave * 0.2 + fallWeight * fallSide * 0.52,
    headRotX: isAccelerating ? -0.14 : dizzyWaveCos * 0.3 - fallWeight * 0.3,
    headRotY: dizzyWave * 0.34,
    headRotZ: dizzyWave * 0.32 - fallWeight * fallSide * 0.58,
    leftArm: lerpArm(leftSpinArm, leftDizzyArm, armDrop),
    rightArm: lerpArm(rightSpinArm, rightDizzyArm, armDrop),
    leftHip,
    rightHip,
    badgePulse: 1,
    jawOpen: 0,
    shieldImpact: 0,
  };
}
