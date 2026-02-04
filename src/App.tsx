import { useState } from 'react';
import { LobbyScreen } from './components/LobbyScreen';
import { StreamerView } from './components/StreamerView';
import { ViewerView } from './components/ViewerView';
import { TournamentView } from './components/TournamentView';

export type Mode = 'lobby' | 'streamer' | 'viewer' | 'tournament';

export interface StreamerInfo {
  id: string;
  name: string;
}

export function App() {
  const [mode, setMode] = useState<Mode>('lobby');
  const [myName, setMyName] = useState('');
  const [myId, setMyId] = useState('');
  const [streamers, setStreamers] = useState<StreamerInfo[]>([]);

  const handleStartStreaming = (name: string, id: string) => {
    setMyName(name);
    setMyId(id);
    setMode('streamer');
  };

  const handleWatchStreamer = (name: string, streamerList: StreamerInfo[]) => {
    setMyName(name);
    setStreamers(streamerList);
    if (streamerList.length >= 2) {
      setMode('tournament');
    } else {
      setMode('viewer');
    }
  };

  const handleSwitchToTournament = () => {
    setMode('tournament');
  };

  const handleSwitchToViewer = () => {
    setMode('viewer');
  };

  const handleLeave = () => {
    setMode('lobby');
    setStreamers([]);
    setMyName('');
    setMyId('');
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {mode === 'lobby' && (
        <LobbyScreen 
          onStartStreaming={handleStartStreaming}
          onWatchStreamer={handleWatchStreamer}
        />
      )}
      {mode === 'streamer' && (
        <StreamerView 
          myName={myName}
          myId={myId}
          onLeave={handleLeave}
        />
      )}
      {mode === 'viewer' && (
        <ViewerView 
          streamers={streamers}
          onSwitchToTournament={handleSwitchToTournament}
          onLeave={handleLeave}
        />
      )}
      {mode === 'tournament' && (
        <TournamentView 
          streamers={streamers}
          onSwitchToViewer={handleSwitchToViewer}
          onLeave={handleLeave}
        />
      )}
    </div>
  );
}
