import { useEffect } from "react";
import { useGameStore } from "./store/gameStore";
import { MainMenu } from "./ui/screens/MainMenu";
import { SetupScreen } from "./ui/screens/SetupScreen";
import { GameScreen } from "./ui/screens/GameScreen";
import { Toasts } from "./ui/components/Toasts";
import { HelpModal } from "./ui/modals/HelpModal";

export default function App() {
  const screen = useGameStore((state) => state.screen);
  const modal = useGameStore((state) => state.modal);

  // Each screen starts at the top, even on narrow layouts where the page scrolls.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  return (
    <>
      {screen === "menu" ? <MainMenu /> : null}
      {screen === "setup" ? <SetupScreen /> : null}
      {screen === "game" ? <GameScreen /> : null}
      {modal === "help" ? <HelpModal /> : null}
      <Toasts />
    </>
  );
}
