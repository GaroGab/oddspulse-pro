export type MarqueeDirection = -1 | 1;

export interface WatchFiltersMarqueeState {
  position: number;
  boostVelocity: number;
  holdDirection: MarqueeDirection | 0;
  holdElapsedMs: number;
}

export interface StepMarqueeParams {
  dtMs: number;
  loopWidth: number;
  baseAutoScrollActive: boolean;
  canAnimate: boolean;
}

export interface StepMarqueeResult {
  state: WatchFiltersMarqueeState;
  shouldContinue: boolean;
  activeArrowDir: MarqueeDirection | 0;
}

export const MARQUEE_BASE_SPEED_PX_PER_SEC = 42;
export const MARQUEE_CLICK_IMPULSE_PX_PER_SEC = 760;
export const MARQUEE_STACK_IMPULSE_PX_PER_SEC = 640;
export const MARQUEE_MAX_BOOST_SPEED_PX_PER_SEC = 2400;
export const MARQUEE_HOLD_TARGET_SPEED_PX_PER_SEC = 1480;
export const MARQUEE_HOLD_ACCEL_PX_PER_SEC2 = 1850;
export const MARQUEE_HOLD_ACCEL_DELAY_MS = 110;
export const MARQUEE_BOOST_DECAY_PER_SEC = 4.2;
export const MARQUEE_BOOST_STOP_THRESHOLD_PX_PER_SEC = 6;
export const MARQUEE_ACTIVE_HIGHLIGHT_THRESHOLD_PX_PER_SEC = 25;
export const MARQUEE_REDUCED_MOTION_STEP_PX = 180;
export const MARQUEE_MAX_FRAME_DT_MS = 80;

export function createMarqueeState(initialPosition = 0): WatchFiltersMarqueeState {
  return {
    position: Number.isFinite(initialPosition) ? initialPosition : 0,
    boostVelocity: 0,
    holdDirection: 0,
    holdElapsedMs: 0,
  };
}

/**
 * Wraps a horizontal scroll position seamlessly into `[0, loopWidth)`.
 */
export function wrapMarqueePosition(pos: number, loopWidth: number): number {
  if (!Number.isFinite(pos) || !Number.isFinite(loopWidth) || loopWidth <= 0) {
    return 0;
  }
  return ((pos % loopWidth) + loopWidth) % loopWidth;
}

/**
 * Applies a directional velocity impulse when an arrow button is clicked.
 * Consecutive clicks in the same direction accelerate up to the speed cap;
 * clicking the opposite arrow immediately reverses momentum.
 */
export function applyMarqueeArrowImpulse(
  state: WatchFiltersMarqueeState,
  direction: MarqueeDirection
): WatchFiltersMarqueeState {
  const sameDirection = state.boostVelocity * direction > 0;
  const nextSpeed = sameDirection
    ? Math.min(
        MARQUEE_MAX_BOOST_SPEED_PX_PER_SEC,
        Math.abs(state.boostVelocity) + MARQUEE_STACK_IMPULSE_PX_PER_SEC
      )
    : MARQUEE_CLICK_IMPULSE_PX_PER_SEC;

  return {
    ...state,
    boostVelocity: direction * nextSpeed,
  };
}

/**
 * Begins holding a direction arrow: gives an immediate impulse and sustains/ramps
 * velocity in `direction` until `stopMarqueeArrowHold` is called.
 */
export function startMarqueeArrowHold(
  state: WatchFiltersMarqueeState,
  direction: MarqueeDirection
): WatchFiltersMarqueeState {
  const impulsed = applyMarqueeArrowImpulse(state, direction);
  return {
    ...impulsed,
    holdDirection: direction,
    holdElapsedMs: 0,
  };
}

/**
 * Releases an active arrow hold while preserving residual velocity so the banner
 * coasts smoothly to rest (or back to the gentle base marquee speed).
 */
export function stopMarqueeArrowHold(
  state: WatchFiltersMarqueeState,
  direction?: MarqueeDirection
): WatchFiltersMarqueeState {
  if (state.holdDirection === 0) return state;
  if (direction !== undefined && state.holdDirection !== direction) return state;
  return {
    ...state,
    holdDirection: 0,
    holdElapsedMs: 0,
  };
}

function getActiveArrowDirection(
  holdDirection: MarqueeDirection | 0,
  boostVelocity: number
): MarqueeDirection | 0 {
  if (holdDirection !== 0) return holdDirection;
  if (Math.abs(boostVelocity) > MARQUEE_ACTIVE_HIGHLIGHT_THRESHOLD_PX_PER_SEC) {
    return boostVelocity > 0 ? 1 : -1;
  }
  return 0;
}

/**
 * Advances the filter marquee physics by one animation frame.
 * Supports smooth idle scrolling, fast arrow-click impulses with exponential
 * damping, and continuous acceleration while an arrow button is held.
 */
export function stepMarqueeFrame(
  state: WatchFiltersMarqueeState,
  params: StepMarqueeParams
): StepMarqueeResult {
  const { dtMs, loopWidth, baseAutoScrollActive, canAnimate } = params;

  if (!canAnimate || !Number.isFinite(loopWidth) || loopWidth <= 0) {
    const position = wrapMarqueePosition(state.position, loopWidth);
    return {
      state: {
        position,
        boostVelocity: 0,
        holdDirection: 0,
        holdElapsedMs: 0,
      },
      shouldContinue: false,
      activeArrowDir: 0,
    };
  }

  const clampedDtMs = Math.min(MARQUEE_MAX_FRAME_DT_MS, Math.max(0, dtMs));
  const dtSec = clampedDtMs / 1000;

  let nextBoostVelocity = state.boostVelocity;
  let nextHoldElapsedMs = state.holdElapsedMs;
  let posDelta = 0;

  if (state.holdDirection !== 0) {
    const dir = state.holdDirection;
    nextHoldElapsedMs = state.holdElapsedMs + clampedDtMs;

    const currentSpeed =
      nextBoostVelocity * dir > 0
        ? Math.abs(nextBoostVelocity)
        : MARQUEE_CLICK_IMPULSE_PX_PER_SEC;

    let nextSpeed = currentSpeed;
    if (nextHoldElapsedMs < MARQUEE_HOLD_ACCEL_DELAY_MS) {
      nextSpeed = Math.max(currentSpeed, MARQUEE_CLICK_IMPULSE_PX_PER_SEC);
    } else if (currentSpeed < MARQUEE_HOLD_TARGET_SPEED_PX_PER_SEC) {
      nextSpeed = Math.min(
        MARQUEE_HOLD_TARGET_SPEED_PX_PER_SEC,
        currentSpeed + MARQUEE_HOLD_ACCEL_PX_PER_SEC2 * dtSec
      );
    } else if (currentSpeed > MARQUEE_HOLD_TARGET_SPEED_PX_PER_SEC) {
      // Gently settle back toward cruise speed if user stacked fast clicks then held
      nextSpeed = Math.max(
        MARQUEE_HOLD_TARGET_SPEED_PX_PER_SEC,
        currentSpeed * Math.exp(-MARQUEE_BOOST_DECAY_PER_SEC * dtSec)
      );
    }

    nextBoostVelocity = dir * nextSpeed;
    posDelta = dir * 0.5 * (currentSpeed + nextSpeed) * dtSec;
  } else {
    nextHoldElapsedMs = 0;

    if (state.boostVelocity !== 0) {
      const decayFactor = Math.exp(-MARQUEE_BOOST_DECAY_PER_SEC * dtSec);
      const decayed = state.boostVelocity * decayFactor;
      // Analytical integral of v0 * e^(-k*t) makes click travel distance frame-rate independent
      posDelta += (state.boostVelocity - decayed) / MARQUEE_BOOST_DECAY_PER_SEC;
      nextBoostVelocity =
        Math.abs(decayed) <= MARQUEE_BOOST_STOP_THRESHOLD_PX_PER_SEC ? 0 : decayed;
    }

    if (baseAutoScrollActive) {
      posDelta += MARQUEE_BASE_SPEED_PX_PER_SEC * dtSec;
    }
  }

  const nextPosition = wrapMarqueePosition(state.position + posDelta, loopWidth);
  const nextState: WatchFiltersMarqueeState = {
    position: nextPosition,
    boostVelocity: nextBoostVelocity,
    holdDirection: state.holdDirection,
    holdElapsedMs: nextHoldElapsedMs,
  };

  return {
    state: nextState,
    shouldContinue:
      baseAutoScrollActive || nextState.holdDirection !== 0 || nextState.boostVelocity !== 0,
    activeArrowDir: getActiveArrowDirection(nextState.holdDirection, nextState.boostVelocity),
  };
}
