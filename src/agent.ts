// The agent bridge, TSX side: pull streamed UiDeltas from the Rust rpi
// harness (pi-bunny-native's `Agent`) and fold them into the Ledger store.
// Same pull-loop shape rpi-bot uses: `Agent.nextEvents()` awaits when the
// channel is empty, so this loop never spins.
import { Agent } from "pi-bunny-native";
import type { LedgerStore } from "./store";

/** Whether the agent is usable: the local gateway + group/auto are fixed in code. */
export function agentAvailable(): boolean {
  try {
    return Agent.configured() === true;
  } catch {
    return false;
  }
}

/** Display name of the active model. */
export function agentModelLabel(): string {
  try {
    return Agent.modelLabel();
  } catch {
    return "";
  }
}

/** Start the background pull loop (idempotent). Deltas are applied to the
 *  store one by one. It is started lazily on the first agent turn: while no
 *  run has been sent the channel is empty anyway. */
export function startAgentPump(store: LedgerStore): void {
  void (async () => {
    for (;;) {
      let batch: Awaited<ReturnType<typeof Agent.nextEvents>> = [];
      try {
        batch = await Agent.nextEvents();
      } catch {
        // The bridge is gone (teardown); stop pulling.
        return;
      }
      for (const delta of batch ?? []) store.applyDelta(delta);
    }
  })();
}
