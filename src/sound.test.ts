import { expect, test } from "vite-plus/test";
import { bunch, type Sound } from "./sound";

test("a crowd becomes one louder sound, and a busy one never goes quiet for good", () => {
  const heard: [Sound, number][] = [];
  const queue = bunch((sound, loud) => heard.push([sound, loud]));
  queue.add("death");
  queue.flush(1);
  for (let i = 0; i < 20; i++) queue.add("death");
  queue.flush(1.1);
  expect(heard).toHaveLength(1); // Too soon: it waits.
  queue.flush(1.2);
  expect(heard).toHaveLength(2);
  expect(heard[1]![1]).toBeGreaterThan(heard[0]![1]);

  // Five minutes of constant eating is still heard to the end.
  heard.length = 0;
  for (let now = 2; now < 302; now += 0.25) {
    queue.add("meal");
    queue.flush(now);
  }
  expect(heard).toHaveLength(1200);
});
