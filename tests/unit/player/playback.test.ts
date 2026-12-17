import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPlayback } from "../../../src/player/playback.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setup(steps = 5) {
  const playback = createPlayback();
  const s = () => playback.getState();
  s().load(steps);
  return { s, at: () => [s().step, s().playing] };
}

describe("playback", () => {
  it("plays one step per second and stops at the last", () => {
    const { s, at } = setup(3);
    s().togglePlay();
    expect(at()).toEqual([0, true]);
    vi.advanceTimersByTime(999);
    expect(at()).toEqual([0, true]);
    vi.advanceTimersByTime(1);
    expect(at()).toEqual([1, true]);
    vi.advanceTimersByTime(1_000);
    expect(at()).toEqual([2, false]);
    vi.advanceTimersByTime(10_000);
    expect(at()).toEqual([2, false]);
  });

  it("pauses, goes on from there, and starts over from the last step", () => {
    const { s, at } = setup(3);
    s().togglePlay();
    vi.advanceTimersByTime(1_500);
    s().togglePlay();
    vi.advanceTimersByTime(5_000);
    expect(at()).toEqual([1, false]);
    s().togglePlay();
    vi.advanceTimersByTime(1_000);
    expect(at()).toEqual([2, false]);
    s().togglePlay();
    expect(at()).toEqual([0, true]);
  });

  it("a new speed counts at once, also while playing", () => {
    const { s, at } = setup();
    s().setSpeed(4);
    s().togglePlay();
    vi.advanceTimersByTime(500);
    expect(at()).toEqual([2, true]);
    s().setSpeed(0.5);
    vi.advanceTimersByTime(1_999);
    expect(at()).toEqual([2, true]);
    vi.advanceTimersByTime(1);
    expect(at()).toEqual([3, true]);
  });

  it("going to a step pauses and stays within the run", () => {
    const { s, at } = setup();
    s().togglePlay();
    s().goTo(3);
    vi.advanceTimersByTime(5_000);
    expect(at()).toEqual([3, false]);
    s().goTo(99);
    expect(at()).toEqual([4, false]);
    s().goTo(-1);
    expect(at()).toEqual([0, false]);
  });

  it("a new run starts paused at its first step, with the same speed", () => {
    const { s, at } = setup();
    s().setSpeed(2);
    s().goTo(3);
    s().togglePlay();
    s().load(7);
    vi.advanceTimersByTime(5_000);
    expect(at()).toEqual([0, false]);
    expect([s().steps, s().speed]).toEqual([7, 2]);
  });

  it("does not play without steps, or with only one", () => {
    for (const steps of [0, 1]) {
      const { s, at } = setup(steps);
      s().togglePlay();
      s().goTo(1);
      expect(at()).toEqual([0, false]);
    }
  });
});
