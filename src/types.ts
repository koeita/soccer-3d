export type PracticeMode = 'shoot' | 'pass';

export type KickType = 'shoot' | 'pass';

export type ShotStyle = 'normal' | 'finesse' | 'power' | 'chip';

export interface GoalConfig {
  z: number;
  width: number;
  height: number;
  depth: number;
  postRadius: number;
}

export const GOAL_CONFIG: GoalConfig = {
  z: -30,
  width: 7.32,
  height: 2.44,
  depth: 2.2,
  postRadius: 0.08,
};

export const PITCH_BOUNDS = {
  minX: -26,
  maxX: 26,
  minZ: -34,
  maxZ: 24,
};

export const BALL_RADIUS = 0.22;
