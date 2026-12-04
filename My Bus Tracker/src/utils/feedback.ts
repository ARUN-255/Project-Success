import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";

let tapPlayer: AudioPlayer | null = null;
let successPlayer: AudioPlayer | null = null;
let errorPlayer: AudioPlayer | null = null;

function playSound(
  existing: AudioPlayer | null,
  asset: number,
  assign: (p: AudioPlayer) => void
) {
  try {
    const player = existing ?? createAudioPlayer(asset);
    if (!existing) assign(player);
    player.seekTo(0);
    player.play();
  } catch {
    // ignore audio errors
  }
}

export function playTap() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  playSound(tapPlayer, require("../../assets/sounds/tap.wav"), (p) => {
    tapPlayer = p;
  });
}

export function playSuccess() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
    () => {}
  );
  playSound(successPlayer, require("../../assets/sounds/success.wav"), (p) => {
    successPlayer = p;
  });
}

export function playError() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
    () => {}
  );
  playSound(errorPlayer, require("../../assets/sounds/error.wav"), (p) => {
    errorPlayer = p;
  });
}