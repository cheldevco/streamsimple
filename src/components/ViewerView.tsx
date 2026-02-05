import { useEffect, useRef, useState, useCallback } from 'react';
import Peer, { DataConnection } from 'peerjs';
import { StreamerInfo } from '../App';

interface ViewerViewProps {
  streamers: StreamerInfo[];
  onSwitchToTournament: () => void;
  onLeave: () => void;
}

export function ViewerView({ streamers, onSwitchToTournament, onLeave }: ViewerViewProps) {
  const [streams, setStreams] = useState<Map<string, MediaStream>>(new Map());
  const [connectionStatus, setConnectionStatus] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  
  const peerRef = useRef<Peer | null>(null);
  const connectionsRef = useRef<Map<string, DataConnection>>(new Map());
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());

  const addLog = useCallback((msg: string) => {
    console.log('[Viewer]', msg);
    setLogs(prev => [...prev.slice(-9), `${new Date().toLocaleTimeString()}: ${msg}`]);
  }, []);

  useEffect(() => {
    addLog('Инициализация зрителя...');
    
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
      
      // Подключаемся к каждому стримеру через data connection
      streamers.forEach(streamer => {
        connectToStreamer(peer, streamer.id);
      });
    });

    // Стример звонит нам с видео
    peer.on('call', (call) => {
      addLog(`Входящий звонок от: ${call.peer}`);
      
      // Отвечаем без отправки своего видео
      call.answer();
      
      call.on('stream', (remoteStream) => {
        addLog(`Получен стрим от: ${call.peer}`);
        
        // Извлекаем ID стримера из peer ID
        const streamerId = call.peer.replace('stream-', '');
        
        setStreams(prev => new Map(prev).set(streamerId, remoteStream));
        setConnectionStatus(prev => new Map(prev).set(streamerId, 'streaming'));
        
        const videoEl = videoRefs.current.get(streamerId);
        if (videoEl) {
          videoEl.srcObject = remoteStream;
        }
      });

      call.on('close', () => {
        addLog(`Звонок завершён: ${call.peer}`);
      });

      call.on('error', (err) => {
        addLog(`Ошибка звонка: ${err}`);
      });
    });

    peer.on('error', (err) => {
      console.error('Peer error:', err);
      addLog(`Ошибка: ${err.type}`);
      
      if (err.type === 'peer-unavailable') {
        // Стример не найден
        const streamerId = err.message.match(/peer\s+(stream-\d+)/)?.[1]?.replace('stream-', '');
        if (streamerId) {
          setConnectionStatus(prev => new Map(prev).set(streamerId, 'not-found'));
        }
      } else {
        setError(err.message);
      }
    });

    peer.on('disconnected', () => {
      addLog('Отключён, переподключение...');
      peer.reconnect();
    });

    return () => {
      connectionsRef.current.forEach(conn => conn.close());
      peer.destroy();
    };
  }, []);

  const connectToStreamer = (peer: Peer, streamerId: string) => {
    addLog(`Подключение к стримеру: ${streamerId}`);
    setConnectionStatus(prev => new Map(prev).set(streamerId, 'connecting'));
    
    const conn = peer.connect(`stream-${streamerId}`, { reliable: true });
    connectionsRef.current.set(streamerId, conn);

    // Таймаут подключения
    const timeout = setTimeout(() => {
      if (connectionStatus.get(streamerId) === 'connecting') {
        addLog(`Таймаут подключения к: ${streamerId}`);
        setConnectionStatus(prev => new Map(prev).set(streamerId, 'timeout'));
      }
    }, 10000);

    conn.on('open', () => {
      clearTimeout(timeout);
      addLog(`Подключён к стримеру: ${streamerId}`);
      setConnectionStatus(prev => new Map(prev).set(streamerId, 'connected'));
    });

    conn.on('data', (data: unknown) => {
      const msg = data as { type: string; name?: string; hasStream?: boolean };
      addLog(`Сообщение от стримера: ${msg.type}`);
      
      if (msg.type === 'streamer-info') {
        addLog(`Стример ${msg.name}, стрим: ${msg.hasStream ? 'да' : 'нет'}`);
        if (!msg.hasStream) {
          setConnectionStatus(prev => new Map(prev).set(streamerId, 'waiting'));
        }
      } else if (msg.type === 'stream-started') {
        addLog('Стрим начался!');
      } else if (msg.type === 'stream-stopped') {
        addLog('Стрим остановлен');
        setStreams(prev => {
          const newMap = new Map(prev);
          newMap.delete(streamerId);
          return newMap;
        });
        setConnectionStatus(prev => new Map(prev).set(streamerId, 'connected'));
      }
    });

    conn.on('close', () => {
      clearTimeout(timeout);
      addLog(`Соединение закрыто: ${streamerId}`);
      setConnectionStatus(prev => new Map(prev).set(streamerId, 'disconnected'));
      connectionsRef.current.delete(streamerId);
    });

    conn.on('error', (err) => {
      clearTimeout(timeout);
      addLog(`Ошибка соединения: ${err}`);
      setConnectionStatus(prev => new Map(prev).set(streamerId, 'error'));
    });
  };

  const retryConnection = (streamerId: string) => {
    if (peerRef.current) {
      connectToStreamer(peerRef.current, streamerId);
    }
  };

  const handleLeave = () => {
    connectionsRef.current.forEach(conn => conn.close());
    if (peerRef.current) {
      peerRef.current.destroy();
    }
    onLeave();
  };

  const setVideoRef = (streamerId: string, el: HTMLVideoElement | null) => {
    if (el) {
      videoRefs.current.set(streamerId, el);
      const stream = streams.get(streamerId);
      if (stream) {
        el.srcObject = stream;
      }
    }
  };

  const streamer = streamers[0];
  const status = connectionStatus.get(streamer.id) || 'connecting';
  const stream = streams.get(streamer.id);

  const getStatusText = (s: string) => {
    switch (s) {
      case 'connecting': return '⏳ Подключение...';
      case 'connected': return '✓ Подключено, ожидаем стрим';
      case 'waiting': return '⏳ Ожидаем начало стрима';
      case 'streaming': return '🔴 Стрим идёт';
      case 'not-found': return '❌ Стример не найден';
      case 'timeout': return '⏰ Таймаут подключения';
      case 'disconnected': return '❌ Отключён';
      case 'error': return '❌ Ошибка';
      default: return s;
    }
  };

  const getStatusColor = (s: string) => {
    switch (s) {
      case 'streaming': return 'bg-green-500/20 text-green-400';
      case 'connected':
      case 'waiting': return 'bg-yellow-500/20 text-yellow-400';
      case 'connecting': return 'bg-blue-500/20 text-blue-400';
      default: return 'bg-red-500/20 text-red-400';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900">
      {/* Header */}
      <div className="bg-gray-800/80 border-b border-gray-700 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center">
              <span className="text-2xl">👀</span>
            </div>
            <div>
              <h1 className="font-bold text-xl">Смотрим: {streamer.name}</h1>
              <div className="flex items-center gap-2 text-sm">
                <span className={`w-2 h-2 rounded-full ${
                  status === 'streaming' ? 'bg-green-500' : 
                  status === 'connecting' || status === 'connected' || status === 'waiting' ? 'bg-yellow-500 animate-pulse' : 
                  'bg-red-500'
                }`}></span>
                <span className="text-gray-400">{getStatusText(status)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {streamers.length >= 2 && (
              <button
                onClick={onSwitchToTournament}
                className="px-4 py-2 bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 rounded-xl font-medium transition-all flex items-center gap-2"
              >
                <span className="text-xl">🏆</span>
                Турнирный режим
              </button>
            )}

            <button
              onClick={handleLeave}
              className="px-4 py-2 bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white rounded-xl transition-all"
            >
              Выйти
            </button>
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="max-w-6xl mx-auto px-6 mt-4">
          <div className="bg-red-500/20 border border-red-500/50 rounded-xl p-4 text-red-300">
            {error}
          </div>
        </div>
      )}

      {/* Video */}
      <div className="max-w-6xl mx-auto px-6 mt-6">
        <div className="relative">
          <div className="absolute top-4 left-4 z-10 flex items-center gap-3">
            {stream && (
              <div className="bg-red-600 px-3 py-1.5 rounded-lg flex items-center gap-2">
                <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                <span className="font-bold text-sm uppercase">Live</span>
              </div>
            )}
            <div className="bg-black/60 backdrop-blur px-3 py-1.5 rounded-lg">
              <span className="font-medium">{streamer.name}</span>
            </div>
          </div>

          <div className={`px-3 py-1.5 rounded-lg absolute top-4 right-4 z-10 ${getStatusColor(status)}`}>
            {getStatusText(status)}
          </div>

          <div className="aspect-video bg-gray-800 rounded-2xl overflow-hidden border-2 border-gray-700">
            {stream ? (
              <video
                ref={(el) => setVideoRef(streamer.id, el)}
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <div className="text-center">
                  {status === 'connecting' ? (
                    <>
                      <div className="text-6xl mb-4 animate-bounce">📡</div>
                      <p className="text-xl text-gray-400">Подключение к стримеру...</p>
                      <p className="text-gray-500 mt-2">ID: <span className="text-cyan-400 font-mono">{streamer.id}</span></p>
                    </>
                  ) : status === 'connected' || status === 'waiting' ? (
                    <>
                      <div className="text-6xl mb-4 animate-pulse">⏳</div>
                      <p className="text-xl text-gray-400">Ожидаем начало стрима</p>
                      <p className="text-gray-500 mt-2">Стример ещё не начал трансляцию</p>
                    </>
                  ) : status === 'not-found' || status === 'timeout' ? (
                    <>
                      <div className="text-6xl mb-4">😕</div>
                      <p className="text-xl text-gray-400">Стример не найден</p>
                      <p className="text-gray-500 mt-2 mb-4">Проверьте ID: <span className="text-cyan-400 font-mono">{streamer.id}</span></p>
                      <button
                        onClick={() => retryConnection(streamer.id)}
                        className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 rounded-lg transition-colors"
                      >
                        🔄 Попробовать снова
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="text-6xl mb-4">❌</div>
                      <p className="text-xl text-gray-400">Ошибка подключения</p>
                      <button
                        onClick={() => retryConnection(streamer.id)}
                        className="mt-4 px-4 py-2 bg-cyan-600 hover:bg-cyan-500 rounded-lg transition-colors"
                      >
                        🔄 Попробовать снова
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Debug logs */}
      <div className="max-w-6xl mx-auto px-6 mt-6 pb-6">
        <div className="bg-gray-800/50 rounded-xl p-4">
          <h3 className="font-medium text-gray-400 mb-3">Лог подключений:</h3>
          <div className="space-y-1 font-mono text-sm">
            {logs.map((log, i) => (
              <div key={i} className="text-gray-500">{log}</div>
            ))}
            {logs.length === 0 && (
              <div className="text-gray-600">Нет событий</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
