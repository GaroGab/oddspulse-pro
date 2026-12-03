import { describe, expect, it } from 'vitest';
import {
  applyMarqueeArrowImpulse,
  createMarqueeState,
  MARQUEE_BASE_SPEED_PX_PER_SEC,
  MARQUEE_CLICK_IMPULSE_PX_PER_SEC,
  MARQUEE_HOLD_TARGET_SPEED_PX_PER_SEC,
  MARQUEE_MAX_BOOST_SPEED_PX_PER_SEC,
  MARQUEE_STACK_IMPULSE_PX_PER_SEC,
  startMarqueeArrowHold,
  stepMarqueeFrame,
  stopMarqueeArrowHold,
  wrapMarqueePosition,
} from './watchFiltersMarquee';

describe('wrapMarqueePosition', () => {
  it('wraps positive and negative offsets seamlessly into [0, loopWidth)', () => {
    expect(wrapMarqueePosition(0, 600)).toBe(0);
    expect(wrapMarqueePosition(250, 600)).toBe(250);
    expect(wrapMarqueePosition(600, 600)).toBe(0);
    expect(wrapMarqueePosition(725, 600)).toBe(125);
    expect(wrapMarqueePosition(-40, 600)).toBe(560);
    expect(wrapMarqueePosition(-640, 600)).toBe(560);
  });

  it('returns 0 safely for non-positive loopWidth or non-finite values', () => {
    expect(wrapMarqueePosition(120, 0)).toBe(0);
    expect(wrapMarqueePosition(120, -100)).toBe(0);
    expect(wrapMarqueePosition(Number.NaN, 500)).toBe(0);
    expect(wrapMarqueePosition(100, Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('applyMarqueeArrowImpulse', () => {
  it('starts a fast directional impulse on left/right click and stacks consecutive clicks up to cap', () => {
    let state = createMarqueeState(100);
    state = applyMarqueeArrowImpulse(state, 1);
    expect(state.boostVelocity).toBe(MARQUEE_CLICK_IMPULSE_PX_PER_SEC);

    state = applyMarqueeArrowImpulse(state, 1);
    expect(state.boostVelocity).toBe(
      MARQUEE_CLICK_IMPULSE_PX_PER_SEC + MARQUEE_STACK_IMPULSE_PX_PER_SEC
    );

    for (let i = 0; i < 6; i++) {
      state = applyMarqueeArrowImpulse(state, 1);
    }
    expect(state.boostVelocity).toBe(MARQUEE_MAX_BOOST_SPEED_PX_PER_SEC);
  });

  it('reverses immediately when clicking the opposite direction arrow', () => {
    let state = createMarqueeState(200);
    state = applyMarqueeArrowImpulse(state, 1);
    state = applyMarqueeArrowImpulse(state, 1);
    expect(state.boostVelocity).toBeGreaterThan(MARQUEE_CLICK_IMPULSE_PX_PER_SEC);

    state = applyMarqueeArrowImpulse(state, -1);
    expect(state.boostVelocity).toBe(-MARQUEE_CLICK_IMPULSE_PX_PER_SEC);
  });
});

describe('stepMarqueeFrame', () => {
  it('scrolls steadily at base speed when idle auto-scroll is active', () => {
    let state = createMarqueeState(0);
    for (let i = 0; i < 60; i++) {
      const res = stepMarqueeFrame(state, {
        dtMs: 1000 / 60,
        loopWidth: 1000,
        baseAutoScrollActive: true,
        canAnimate: true,
      });
      state = res.state;
      expect(res.shouldContinue).toBe(true);
      expect(res.activeArrowDir).toBe(0);
    }
    expect(state.position).toBeCloseTo(MARQUEE_BASE_SPEED_PX_PER_SEC, 1);
  });

  it('stays idle when paused and no boost or hold is active', () => {
    const res = stepMarqueeFrame(createMarqueeState(125), {
      dtMs: 16,
      loopWidth: 800,
      baseAutoScrollActive: false,
      canAnimate: true,
    });
    expect(res.state.position).toBe(125);
    expect(res.shouldContinue).toBe(false);
    expect(res.activeArrowDir).toBe(0);
  });

  it('scrolls much faster in the clicked arrow direction even while hovered/paused and settles cleanly', () => {
    const loopWidth = 2000;
    let rightState = applyMarqueeArrowImpulse(createMarqueeState(500), 1);
    let leftState = applyMarqueeArrowImpulse(createMarqueeState(500), -1);

    // First 16ms frame moves far faster than the 42 px/s idle ticker (~0.67 px/frame)
    const firstRight = stepMarqueeFrame(rightState, {
      dtMs: 16,
      loopWidth,
      baseAutoScrollActive: false,
      canAnimate: true,
    });
    const firstLeft = stepMarqueeFrame(leftState, {
      dtMs: 16,
      loopWidth,
      baseAutoScrollActive: false,
      canAnimate: true,
    });

    expect(firstRight.state.position - 500).toBeGreaterThan(10);
    expect(500 - firstLeft.state.position).toBeGreaterThan(10);
    expect(firstRight.activeArrowDir).toBe(1);
    expect(firstLeft.activeArrowDir).toBe(-1);

    rightState = firstRight.state;
    leftState = firstLeft.state;

    let shouldContinueRight = firstRight.shouldContinue;
    for (let i = 0; i < 120 && shouldContinueRight; i++) {
      const res = stepMarqueeFrame(rightState, {
        dtMs: 16,
        loopWidth,
        baseAutoScrollActive: false,
        canAnimate: true,
      });
      rightState = res.state;
      shouldContinueRight = res.shouldContinue;
    }

    expect(shouldContinueRight).toBe(false);
    expect(rightState.boostVelocity).toBe(0);
    expect(rightState.position).toBeGreaterThan(670);
    expect(rightState.position).toBeLessThan(700);

    let shouldContinueLeft = firstLeft.shouldContinue;
    for (let i = 0; i < 120 && shouldContinueLeft; i++) {
      const res = stepMarqueeFrame(leftState, {
        dtMs: 16,
        loopWidth,
        baseAutoScrollActive: false,
        canAnimate: true,
      });
      leftState = res.state;
      shouldContinueLeft = res.shouldContinue;
    }

    expect(shouldContinueLeft).toBe(false);
    expect(leftState.boostVelocity).toBe(0);
    expect(leftState.position).toBeGreaterThan(300);
    expect(leftState.position).toBeLessThan(330);
  });

  it('produces consistent travel distance across 60Hz and 120Hz frame rates', () => {
    const runAtFps = (fps: number) => {
      let state = applyMarqueeArrowImpulse(createMarqueeState(0), 1);
      const dtMs = 1000 / fps;
      const frames = Math.round(fps * 1.5);
      for (let i = 0; i < frames; i++) {
        state = stepMarqueeFrame(state, {
          dtMs,
          loopWidth: 5000,
          baseAutoScrollActive: false,
          canAnimate: true,
        }).state;
      }
      return state.position;
    };

    const dist60 = runAtFps(60);
    const dist120 = runAtFps(120);
    expect(Math.abs(dist60 - dist120)).toBeLessThan(1.5);
  });

  it('accelerates smoothly up to sustained fast speed while holding an arrow and coasts after release', () => {
    const loopWidth = 5000;
    let state = startMarqueeArrowHold(createMarqueeState(2500), -1);

    // Hold for 600ms
    for (let i = 0; i < 36; i++) {
      const res = stepMarqueeFrame(state, {
        dtMs: 1000 / 60,
        loopWidth,
        baseAutoScrollActive: false,
        canAnimate: true,
      });
      state = res.state;
      expect(res.shouldContinue).toBe(true);
      expect(res.activeArrowDir).toBe(-1);
    }

    expect(Math.abs(state.boostVelocity)).toBeCloseTo(MARQUEE_HOLD_TARGET_SPEED_PX_PER_SEC, 0);
    const posAtRelease = state.position;
    expect(posAtRelease).toBeLessThan(2000);

    // Release and coast smoothly until stopped
    state = stopMarqueeArrowHold(state, -1);
    expect(state.holdDirection).toBe(0);

    let steps = 0;
    let cont = true;
    while (cont && steps < 200) {
      const res = stepMarqueeFrame(state, {
        dtMs: 16,
        loopWidth,
        baseAutoScrollActive: false,
        canAnimate: true,
      });
      state = res.state;
      cont = res.shouldContinue;
      steps++;
    }

    expect(cont).toBe(false);
    expect(state.boostVelocity).toBe(0);
    expect(state.position).toBeLessThan(posAtRelease - 250);
  });

  it('wraps seamlessly past 0 and loopWidth during fast arrow animations', () => {
    const loopWidth = 600;
    let leftState = applyMarqueeArrowImpulse(createMarqueeState(30), -1);
    for (let i = 0; i < 60; i++) {
      leftState = stepMarqueeFrame(leftState, {
        dtMs: 16,
        loopWidth,
        baseAutoScrollActive: false,
        canAnimate: true,
      }).state;
    }
    // 30 - ~180 => -150 wrapped into [0, 600) => ~450
    expect(leftState.position).toBeGreaterThan(420);
    expect(leftState.position).toBeLessThan(480);

    let rightState = applyMarqueeArrowImpulse(createMarqueeState(570), 1);
    for (let i = 0; i < 60; i++) {
      rightState = stepMarqueeFrame(rightState, {
        dtMs: 16,
        loopWidth,
        baseAutoScrollActive: false,
        canAnimate: true,
      }).state;
    }
    // 570 + ~180 => 750 wrapped into [0, 600) => ~150
    expect(rightState.position).toBeGreaterThan(120);
    expect(rightState.position).toBeLessThan(180);
  });

  it('freezes movement cleanly when animations are disabled or reduced motion is requested', () => {
    const initial = startMarqueeArrowHold(createMarqueeState(240), 1);
    const res = stepMarqueeFrame(initial, {
      dtMs: 16,
      loopWidth: 1000,
      baseAutoScrollActive: true,
      canAnimate: false,
    });
    expect(res.state.position).toBe(240);
    expect(res.state.boostVelocity).toBe(0);
    expect(res.state.holdDirection).toBe(0);
    expect(res.shouldContinue).toBe(false);
    expect(res.activeArrowDir).toBe(0);
  });
});
