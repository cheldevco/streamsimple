import { useEffect, useRef, useState, useCallback } from 'react';
import Peer, { DataConnection } from 'peerjs';
import { StreamerInfo } from '../App';

interface TournamentViewProps {
  streamers: StreamerInfo[];
  onSwitchToViewer: () => void;
  onLeave: () => void;
}

export function TournamentView({ streamers, onSwitchToViewer, onLeave }: TournamentViewProps) {
  const [streams, setStreams] = useState<Map<string, MediaStream>>(new Map());
  const [connectionStatus, setConnectionStatus] = useState<Map<string, string>>(new Map());
  const [isLive, setIsLive] = useState(false);
  const [matchTime, setMatchTime] = useState(0);
  const [scores, setScores] = useState({ player1: 0, player2: 0 });
  const [logs, setLogs] = useState<string[]>([]);
  
  const peerRef = useRef<Peer | null>(null);
  const connectionsRef = useRef<Map<string, DataConnection>>(new Map());
  const video1Ref = useRef<HTMLVideoElement>(null);
  const video2Ref = useRef<HTMLVideoElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const player1 = streamers[0];
  const player2 = streamers[1];

  const addLog = useCallback((msg: string) => {
    console.log('[Tournament]', msg);
    setLogs(prev => [...prev.slice(-4), `${new Date().toLocaleTimeString()}: ${msg}`]);
  }, []);

  useEffect(() => {
    addLog('Инициализация турнирного режима...');
    
    const peer = new Peer({
      debug: 2,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
        ]
      }
    });
    
    peerRef.current = peer;

    peer.on('open', (id) => {
      addLog(`Мой ID: ${id}`);
      
      // Подключаемся к обоим стримерам
      if (player1) connectToStreamer(peer, player1.id, video1Ref);
      if (player2) connectToStreamer(peer, player2.id, video2Ref);
    });

    // Стример звонит нам с видео
    peer.on('call', (call) => {
      addLog(`Входящий звонок: ${call.peer}`);
      call.answer();
      
      call.on('stream', (remoteStream) => {
        const streamerId = call.peer.replace('stream-', '');
        addLog(`Получен стрим: ${streamerId}`);
        
        setStreams(prev => new Map(prev).set(streamerId, remoteStream));
        setConnectionStatus(prev => new Map(prev).set(streamerId, 'streaming'));
        
        // Устанавливаем стрим на соответствующий видео элемент
        if (streamerId === player1?.id && video1Ref.current) {
          video1Ref.current.srcObject = remoteStream;
        } else if (streamerId === player2?.id && video2Ref.current) {
          video2Ref.current.srcObject = remoteStream;
        }
      });
    });

    peer.on('error', (err) => {
      console.error('Peer error:', err);
      addLog(`Ошибка: ${err.type}`);
      
      if (err.type === 'peer-unavailable') {
        const streamerId = err.message.match(/stream-(\d+)/)?.[1];
        if (streamerId) {
          setConnectionStatus(prev => new Map(prev).set(streamerId, 'not-found'));
        }
      }
    });

    peer.on('disconnected', () => {
      addLog('Переподключение...');
      peer.reconnect();
    });

    return () => {
      connectionsRef.current.forEach(conn => conn.close());
      peer.destroy();
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  const connectToStreamer = (
    peer: Peer, 
    streamerId: string, 
    videoRef: React.RefObject<HTMLVideoElement | null>
  ) => {
    addLog(`Подключение к: ${streamerId}`);
    setConnectionStatus(prev => new Map(prev).set(streamerId, 'connecting'));
    
    const conn = peer.connect(`stream-${streamerId}`, { reliable: true });
    connectionsRef.current.set(streamerId, conn);

    const timeout = setTimeout(() => {
      const currentStatus = connectionStatus.get(streamerId);
      if (currentStatus === 'connecting') {
        addLog(`Таймаут: ${streamerId}`);
        setConnectionStatus(prev => new Map(prev).set(streamerId, 'timeout'));
      }
    }, 10000);

    conn.on('open', () => {
      clearTimeout(timeout);
      addLog(`Подключён: ${streamerId}`);
      setConnectionStatus(prev => new Map(prev).set(streamerId, 'connected'));
    });

    conn.on('data', (data: unknown) => {
      const msg = data as { type: string; hasStream?: boolean };
      
      if (msg.type === 'streamer-info' && !msg.hasStream) {
        setConnectionStatus(prev => new Map(prev).set(streamerId, 'waiting'));
      } else if (msg.type === 'stream-stopped') {
        setStreams(prev => {
          const newMap = new Map(prev);
          newMap.delete(streamerId);
          return newMap;
        });
        setConnectionStatus(prev => new Map(prev).set(streamerId, 'connected'));
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
      }
    });

    conn.on('close', () => {
      clearTimeout(timeout);
      addLog(`Отключён: ${streamerId}`);
      setConnectionStatus(prev => new Map(prev).set(streamerId, 'disconnected'));
    });

    conn.on('error', () => {
      clearTimeout(timeout);
      setConnectionStatus(prev => new Map(prev).set(streamerId, 'error'));
    });
  };

  const toggleLive = () => {
    if (!isLive) {
      setIsLive(true);
      setMatchTime(0);
      timerRef.current = setInterval(() => {
        setMatchTime(prev => prev + 1);
      }, 1000);
    } else {
      setIsLive(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleLeave = () => {
    connectionsRef.current.forEach(conn => conn.close());
    if (peerRef.current) {
      peerRef.current.destroy();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    onLeave();
  };

  const status1 = connectionStatus.get(player1?.id) || 'connecting';
  const status2 = connectionStatus.get(player2?.id) || 'connecting';
  const stream1 = streams.get(player1?.id);
  const stream2 = streams.get(player2?.id);

  const getStatusEmoji = (s: string) => {
    switch (s) {
      case 'streaming': return '🔴';
      case 'connected':
      case 'waiting': return '⏳';
      case 'connecting': return '📡';
      default: return '❌';
    }
  };

  return (
    <div className="min-h-screen bg-black text-white overflow-hidden">
      {/* Tournament Header */}
      <div className="absolute top-0 left-0 right-0 z-20">
        <div className="bg-gradient-to-b from-black via-black/90 to-transparent pt-4 pb-20 px-6">
          {/* Top Controls */}
          <div className="flex items-center justify-between mb-6">
            <button
              onClick={onSwitchToViewer}
              className="px-4 py-2 bg-gray-800/80 hover:bg-gray-700 rounded-lg transition-colors text-sm flex items-center gap-2"
            >
              ← Обычный режим
            </button>
            
            <div className="flex items-center gap-3">
              <button
                onClick={toggleLive}
                className={`px-6 py-2.5 rounded-lg font-bold transition-all flex items-center gap-2 ${
                  isLive 
                    ? 'bg-red-600 shadow-lg shadow-red-500/50' 
                    : 'bg-gray-700 hover:bg-gray-600'
                }`}
              >
                {isLive ? (
                  <>
                    <span className="w-3 h-3 bg-white rounded-full animate-pulse"></span>
                    LIVE
                  </>
                ) : (
                  <>🎬 Начать матч</>
                )}
              </button>
              
              <button
                onClick={handleLeave}
                className="px-4 py-2 bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white rounded-lg transition-all text-sm"
              >
                Выйти
              </button>
            </div>
          </div>

          {/* Tournament Scoreboard */}
          <div className="flex items-center justify-center">
            <div className="bg-gradient-to-r from-cyan-900/50 via-gray-900 to-orange-900/50 px-8 py-4 rounded-2xl border border-gray-700 shadow-2xl">
              <div className="flex items-center gap-8">
                {/* Player 1 */}
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-2xl font-black text-cyan-400 uppercase tracking-wide">
                      {player1?.name || 'Player 1'}
                    </div>
                    <div className="text-xs text-cyan-600 uppercase tracking-widest">Team 1</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => setScores(s => ({...s, player1: Math.max(0, s.player1 - 1)}))}
                      className="w-8 h-8 bg-gray-800 hover:bg-cyan-600 rounded-lg text-lg font-bold transition-colors"
                    >−</button>
                    <div className="w-16 h-16 bg-gradient-to-br from-cyan-500 to-cyan-700 rounded-xl flex items-center justify-center shadow-lg shadow-cyan-500/30">
                      <span className="text-4xl font-black">{scores.player1}</span>
                    </div>
                    <button 
                      onClick={() => setScores(s => ({...s, player1: s.player1 + 1}))}
                      className="w-8 h-8 bg-gray-800 hover:bg-cyan-600 rounded-lg text-lg font-bold transition-colors"
                    >+</button>
                  </div>
                </div>

                {/* Center - VS & Timer */}
                <div className="text-center px-6">
                  <div className="text-4xl font-black text-gray-500">VS</div>
                  <div className={`text-xl font-mono mt-1 ${isLive ? 'text-red-500' : 'text-gray-600'}`}>
                    {formatTime(matchTime)}
                  </div>
                  {isLive && (
                    <div className="mt-2 bg-red-600 px-3 py-1 rounded-full inline-flex items-center gap-1">
                      <span className="w-2 h-2 bg-white rounded-full animate-pulse"></span>
                      <span className="text-xs font-bold uppercase">Live</span>
                    </div>
                  )}
                </div>

                {/* Player 2 */}
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => setScores(s => ({...s, player2: Math.max(0, s.player2 - 1)}))}
                      className="w-8 h-8 bg-gray-800 hover:bg-orange-600 rounded-lg text-lg font-bold transition-colors"
                    >−</button>
                    <div className="w-16 h-16 bg-gradient-to-br from-orange-500 to-orange-700 rounded-xl flex items-center justify-center shadow-lg shadow-orange-500/30">
                      <span className="text-4xl font-black">{scores.player2}</span>
                    </div>
                    <button 
                      onClick={() => setScores(s => ({...s, player2: s.player2 + 1}))}
                      className="w-8 h-8 bg-gray-800 hover:bg-orange-600 rounded-lg text-lg font-bold transition-colors"
                    >+</button>
                  </div>
                  <div className="text-left">
                    <div className="text-2xl font-black text-orange-400 uppercase tracking-wide">
                      {player2?.name || 'Player 2'}
                    </div>
                    <div className="text-xs text-orange-600 uppercase tracking-widest">Team 2</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Split Screen Videos */}
      <div className="flex h-screen">
        {/* Player 1 (Left) */}
        <div className="flex-1 relative">
          <div className="absolute inset-0 border-r-4 border-cyan-500/50 pointer-events-none z-10" />
          <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/10 to-transparent pointer-events-none z-10" />
          
          {/* Name tag */}
          <div className="absolute bottom-8 left-8 z-20">
            <div className="bg-gradient-to-r from-cyan-600 to-cyan-700 px-6 py-3 rounded-xl shadow-xl shadow-cyan-500/30">
              <div className="flex items-center gap-3">
                <div className={`w-4 h-4 rounded-full ${stream1 ? 'bg-green-400 animate-pulse' : 'bg-gray-500'}`}></div>
                <span className="text-xl font-black uppercase tracking-wide">{player1?.name || 'Player 1'}</span>
              </div>
            </div>
          </div>

          {/* Connection status */}
          <div className="absolute top-32 left-6 z-20">
            <div className={`px-3 py-1.5 rounded-full flex items-center gap-2 ${
              status1 === 'streaming' ? 'bg-green-500/20 text-green-400' :
              status1 === 'connecting' || status1 === 'connected' || status1 === 'waiting' ? 'bg-yellow-500/20 text-yellow-400' :
              'bg-red-500/20 text-red-400'
            }`}>
              <span>{getStatusEmoji(status1)}</span>
              <span className="text-xs uppercase font-bold">
                {status1 === 'streaming' ? 'Live' :
                 status1 === 'connecting' ? 'Connecting' :
                 status1 === 'connected' || status1 === 'waiting' ? 'Waiting' :
                 'Offline'}
              </span>
            </div>
          </div>

          {/* Video */}
          {stream1 ? (
            <video
              ref={video1Ref}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-cyan-900/30 to-gray-900 flex items-center justify-center">
              <div className="text-center">
                <div className="text-8xl mb-4">{getStatusEmoji(status1)}</div>
                <div className="text-xl text-gray-400">
                  {status1 === 'connecting' ? 'Подключение...' : 
                   status1 === 'connected' || status1 === 'waiting' ? 'Ожидаем стрим' :
                   'Стример не найден'}
                </div>
                <div className="text-gray-500 mt-2 font-mono">{player1?.id}</div>
              </div>
            </div>
          )}
        </div>

        {/* Player 2 (Right) */}
        <div className="flex-1 relative">
          <div className="absolute inset-0 border-l-4 border-orange-500/50 pointer-events-none z-10" />
          <div className="absolute inset-0 bg-gradient-to-l from-orange-500/10 to-transparent pointer-events-none z-10" />
          
          {/* Name tag */}
          <div className="absolute bottom-8 right-8 z-20">
            <div className="bg-gradient-to-r from-orange-700 to-orange-600 px-6 py-3 rounded-xl shadow-xl shadow-orange-500/30">
              <div className="flex items-center gap-3">
                <span className="text-xl font-black uppercase tracking-wide">{player2?.name || 'Player 2'}</span>
                <div className={`w-4 h-4 rounded-full ${stream2 ? 'bg-green-400 animate-pulse' : 'bg-gray-500'}`}></div>
              </div>
            </div>
          </div>

          {/* Connection status */}
          <div className="absolute top-32 right-6 z-20">
            <div className={`px-3 py-1.5 rounded-full flex items-center gap-2 ${
              status2 === 'streaming' ? 'bg-green-500/20 text-green-400' :
              status2 === 'connecting' || status2 === 'connected' || status2 === 'waiting' ? 'bg-yellow-500/20 text-yellow-400' :
              'bg-red-500/20 text-red-400'
            }`}>
              <span>{getStatusEmoji(status2)}</span>
              <span className="text-xs uppercase font-bold">
                {status2 === 'streaming' ? 'Live' :
                 status2 === 'connecting' ? 'Connecting' :
                 status2 === 'connected' || status2 === 'waiting' ? 'Waiting' :
                 'Offline'}
              </span>
            </div>
          </div>

          {/* Video */}
          {stream2 ? (
            <video
              ref={video2Ref}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-gray-900 to-orange-900/30 flex items-center justify-center">
              <div className="text-center">
                <div className="text-8xl mb-4">{getStatusEmoji(status2)}</div>
                <div className="text-xl text-gray-400">
                  {status2 === 'connecting' ? 'Подключение...' : 
                   status2 === 'connected' || status2 === 'waiting' ? 'Ожидаем стрим' :
                   'Стример не найден'}
                </div>
                <div className="text-gray-500 mt-2 font-mono">{player2?.id}</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center Divider Line */}
      <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none">
        <div className="w-1.5 h-40 bg-gradient-to-b from-cyan-500 via-white to-orange-500 rounded-full shadow-2xl" />
      </div>

      {/* Bottom gradient + logs */}
      <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/90 to-transparent p-4">
        <div className="max-w-2xl mx-auto">
          <div className="text-xs font-mono text-gray-600 space-y-0.5">
            {logs.map((log, i) => (
              <div key={i}>{log}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
