import assert from "node:assert/strict";
import { test } from "node:test";
import {
  blockedConnectionMessage,
  createConnectionGate,
  FRAME_NOT_READY_MESSAGE,
  shouldStartZoho,
  STANDALONE_CONNECTION_MESSAGE,
} from "./sdk.ts";

type Embedded = {
  init: () => Promise<void> | void;
  on: (event: string, handler: () => void) => void;
};

function harness(options: { inFrame: boolean; init?: () => Promise<void> | void }) {
  const handlers = new Map<string, Array<() => void>>();
  let initCalls = 0;
  const timers: Array<() => void | undefined> = [];
  const gate = createConnectionGate({
    inFrame: () => options.inFrame,
    getEmbeddedApp: () =>
      ({
        on(event, handler) {
          const list = handlers.get(event) ?? [];
          list.push(handler);
          handlers.set(event, list);
        },
        init() {
          initCalls += 1;
          if (options.init) return options.init();
          return new Promise<void>(() => undefined);
        },
      }) as Embedded,
    getInvoke: () => async () => ({ code: "SUCCESS" }),
    schedule(fn) {
      timers.push(fn);
      return timers.length;
    },
    cancel(id) {
      timers[id - 1] = () => undefined;
    },
  });
  return {
    gate,
    get initCalls() {
      return initCalls;
    },
    firePageLoad() {
      for (const handler of handlers.get("PageLoad") ?? []) handler();
    },
    fireTimeout() {
      for (const timer of timers) timer();
    },
  };
}

test("a top-level tab never opens the connection", async () => {
  const session = harness({ inFrame: false });
  await session.gate.zohoReady();
  assert.equal(session.initCalls, 0);
  assert.equal(session.gate.connectionAvailable(), false);
  assert.equal(blockedConnectionMessage(false), STANDALONE_CONNECTION_MESSAGE);
});

test("PageLoad opens the connection even when init never resolves", async () => {
  const session = harness({
    inFrame: true,
    init: () => new Promise<void>(() => undefined),
  });
  const pending = session.gate.zohoReady();
  assert.equal(session.gate.connectionAvailable(), false);
  assert.equal(session.initCalls, 1);
  session.firePageLoad();
  await pending;
  assert.equal(session.gate.connectionAvailable(), true);
});

test("a resolved init opens the connection", async () => {
  const session = harness({
    inFrame: true,
    init: () => Promise.resolve(),
  });
  await session.gate.zohoReady();
  assert.equal(session.gate.connectionAvailable(), true);
});

test("an init error does not block PageLoad", async () => {
  const session = harness({
    inFrame: true,
    init: () => {
      throw new Error("Parent window reference not found");
    },
  });
  const pending = session.gate.zohoReady();
  session.firePageLoad();
  await pending;
  assert.equal(session.gate.connectionAvailable(), true);
});

test("a timeout inside the frame does not pretend the tab is standalone", async () => {
  const session = harness({ inFrame: true });
  const pending = session.gate.zohoReady();
  session.fireTimeout();
  await pending;
  assert.equal(session.gate.connectionAvailable(), false);
  assert.equal(blockedConnectionMessage(true), FRAME_NOT_READY_MESSAGE);
  const retry = session.gate.zohoReady();
  session.firePageLoad();
  await retry;
  assert.equal(session.gate.connectionAvailable(), true);
});

test("the listener starts while the document is still interactive", () => {
  assert.equal(shouldStartZoho("interactive"), true);
  assert.equal(shouldStartZoho("complete"), true);
  assert.equal(shouldStartZoho("loading"), false);
});
