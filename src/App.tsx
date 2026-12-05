import { useState } from 'react';
import { HostView } from './components/HostView';
import { MobileControllerView } from './components/MobileControllerView';
import { StartScreen } from './components/StartScreen';
import { generateRoomCode } from './net/RealtimeBridge';
import { AppMode, AVATAR_PALETTES, RoomSettings } from './types/casino';

function getInitialRouteState(): {
  mode: AppMode;
  controllerRoomCode: string;
} {
  if (typeof window === 'undefined') {
    return { mode: 'start', controllerRoomCode: '' };
  }
  const params = new URLSearchParams(window.location.search);
  const modeParam = params.get('mode');
  const roomParam = (params.get('room') ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

  if (modeParam === 'play') {
    return {
      mode: 'controller',
      controllerRoomCode: roomParam,
    };
  }
  return { mode: 'start', controllerRoomCode: '' };
}

export default function App() {
  const initial = getInitialRouteState();

  const [mode, setMode] = useState<AppMode>(initial.mode);
  const [generatedRoomCode, setGeneratedRoomCode] = useState<string>(() => generateRoomCode());
  const [roomSettings, setRoomSettings] = useState<RoomSettings>({
    roomCode: generatedRoomCode,
    startingMoney: 1500,
    victoryGoal: 5000,
    maxDebt: 1000,
    repaymentPercentage: 25,
    graceRounds: 5,
  });
  const [soloProfile, setSoloProfile] = useState({
    name: 'Jugador 1',
    colorId: AVATAR_PALETTES[0].id,
  });
  const [controllerRoomCode, setControllerRoomCode] = useState<string>(initial.controllerRoomCode);

  const handleExitToStart = () => {
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setGeneratedRoomCode(generateRoomCode());
    setMode('start');
  };

  if (mode === 'solo') {
    return (
      <HostView
        mode="solo"
        roomSettings={roomSettings}
        soloProfile={soloProfile}
        onExitToStart={handleExitToStart}
      />
    );
  }

  if (mode === 'host') {
    return (
      <HostView
        mode="host"
        roomSettings={roomSettings}
        soloProfile={soloProfile}
        onExitToStart={handleExitToStart}
      />
    );
  }

  if (mode === 'controller') {
    return (
      <MobileControllerView
        initialRoomCode={controllerRoomCode}
        onExitToStart={handleExitToStart}
      />
    );
  }

  return (
    <StartScreen
      generatedRoomCode={generatedRoomCode}
      onStartSolo={(profile, settings) => {
        setSoloProfile(profile);
        setRoomSettings(settings);
        setMode('solo');
      }}
      onCreateHostRoom={(settings) => {
        setRoomSettings(settings);
        setMode('host');
      }}
      onOpenController={(code) => {
        setControllerRoomCode(code);
        setMode('controller');
      }}
    />
  );
}
