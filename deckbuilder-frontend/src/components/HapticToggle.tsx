import { useSyncExternalStore } from "react";
import { haptic, hapticsEnabled, setHapticsEnabled, subscribeHaptics } from "../lib/haptics";
import { PillSwitch } from "./PillSwitch";

export function HapticToggle() {
  const on = useSyncExternalStore(subscribeHaptics, hapticsEnabled, () => true);
  return (
    <PillSwitch
      checked={on}
      onChange={(next) => {
        const was = hapticsEnabled();
        setHapticsEnabled(next);
        if (next && !was) haptic(16);
      }}
      label="Haptic feedback"
    />
  );
}
