import { useEffect, useRef, useState, useCallback } from 'react';
import Peer, { MediaConnection, DataConnection } from 'peerjs';

interface StreamerViewProps {
  myName: string;
  myId: string;
  onLeave: () => void;
}

export function StreamerView({ myName, myId, onLeave }: StreamerViewProps) {
  const [connectionState, setConnectionState] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [streamType, setStreamType] = useState<'none' | 'camera' | 'screen'>('none');
  const [viewers, setViewers] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  
  const peerRef = useRef<Peer | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const connectionsRef = useRef<Map<string, DataConnection>>(new Map());
  const callsRef = useRef<Map<string, MediaConnection>>(new Map());

  const addLog = useCallback((msg: string) => {
    console.log('[Streamer]', msg);
    setLogs(prev => [...prev.slice(-9), `${new Date().toLocaleTimeString()}: ${msg}`]);
  }, []);

  useEffect(() => {
    addLog('Инициализация...');
    
    // Используем более надёжные настройки
    const peer = new Peer(`stream-${myId}`, {
      debug: 2,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
          { urls: 'stun:stun3.l.google.com:19302' },
          { urls: 'stun:stun4.l.google.com:19302' },
        ]
      }
    });
    
    peerRef.current = peer;

    peer.on('open', (id) => {
      setConnectionState('connected');
      addLog(`Подключён! ID: ${id}`);
    });

    // Зритель подключается через data connection
    peer.on('connection', (conn) => {
      addLog(`Зритель подключается: ${conn.peer}`);
      
      conn.on('open', () => {
        addLog(`Зритель подключён: ${conn.peer}`);
        connectionsRef.current.set(conn.peer, conn);
        setViewers(prev => new Set([...prev, conn.peer]));
        
        // Отправляем зрителю информацию о стриме
        conn.send({ 
          type: 'streamer-info', 
          name: myName, 
          hasStream: !!localStreamRef.current 
        });
        
        // Если есть стрим - звоним зрителю
        if (localStreamRef.current) {
          addLog(`Отправляем стрим зрителю: ${conn.peer}`);
          const call = peer.call(conn.peer, localStreamRef.current);
          callsRef.current.set(conn.peer, call);
          
          call.on('error', (err) => {
            addLog(`Ошибка звонка: ${err.message}`);
          });
        }
      });

      conn.on('close', () => {
        addLog(`Зритель отключился: ${conn.peer}`);
        connectionsRef.current.delete(conn.peer);
        callsRef.current.delete(conn.peer);
        setViewers(prev => {
          const newSet = new Set(prev);
          newSet.delete(conn.peer);
          return newSet;
        });
      });

      conn.on('error', (err) => {
        addLog(`Ошибка соединения: ${err}`);
      });
    });

    peer.on('error', (err) => {
      console.error('Peer error:', err);
      addLog(`Ошибка: ${err.type} - ${err.message}`);
      
      if (err.type === 'unavailable-id') {
        setError('Этот ID уже занят. Перезагрузите страницу.');
        setConnectionState('error');
      } else if (err.type === 'peer-unavailable') {
        // Игнорируем - это нормально когда зритель отключился
      } else {
        setError(err.message);
      }
    });

    peer.on('disconnected', () => {
      addLog('Отключён от сервера, переподключение...');
      peer.reconnect();
    });

    return () => {
      addLog('Закрытие соединения');
      peer.destroy();
    };
  }, [myId, myName, addLog]);

  const broadcastStreamToViewers = useCallback((stream: MediaStream) => {
    const peer = peerRef.current;
    if (!peer) return;

    addLog(`Отправка стрима ${viewers.size} зрителям`);
    
    // Закрываем старые звонки
    callsRef.current.forEach(call => call.close());
    callsRef.current.clear();

    // Звоним каждому зрителю
    connectionsRef.current.forEach((_conn, peerId) => {
      addLog(`Звоним зрителю: ${peerId}`);
      const call = peer.call(peerId, stream);
      callsRef.current.set(peerId, call);
      
      call.on('error', (err) => {
        addLog(`Ошибка звонка ${peerId}: ${err.message}`);
      });
    });
    
    // Уведомляем зрителей что стрим начался
    connectionsRef.current.forEach(conn => {
      conn.send({ type: 'stream-started' });
    });
  }, [viewers.size, addLog]);

  const startStream = async (type: 'camera' | 'screen') => {
    try {
      setError(null);
      addLog(`Запуск ${type === 'camera' ? 'камеры' : 'экрана'}...`);
      
      // Останавливаем предыдущий стрим
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      }

      let stream: MediaStream;
      
      if (type === 'camera') {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: true
        });
      } else {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: true
        });
        
        // Обработка остановки шаринга экрана
        stream.getVideoTracks()[0].onended = () => {
          addLog('Шаринг экрана остановлен');
          stopStream();
        };
      }
      
      localStreamRef.current = stream;
      setStreamType(type);
      addLog(`${type === 'camera' ? 'Камера' : 'Экран'} запущен`);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      // Отправляем стрим всем зрителям
      broadcastStreamToViewers(stream);
    } catch (err) {
      console.error(err);
      addLog(`Ошибка: ${err}`);
      setError('Не удалось получить доступ к камере/экрану. Проверьте разрешения.');
    }
  };

  const stopStream = () => {
    addLog('Остановка стрима');
    
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
    }
    
    // Закрываем все звонки
    callsRef.current.forEach(call => call.close());
    callsRef.current.clear();
    
    // Уведомляем зрителей
    connectionsRef.current.forEach(conn => {
      conn.send({ type: 'stream-stopped' });
    });
    
    setStreamType('none');
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const handleLeave = () => {
    stopStream();
    connectionsRef.current.forEach(conn => conn.close());
    callsRef.current.forEach(call => call.close());
    if (peerRef.current) {
      peerRef.current.destroy();
    }
    onLeave();
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(myId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      console.error('Failed to copy');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900">
      {/* Header */}
      <div className="bg-gray-800/80 border-b border-gray-700 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center">
              <span className="text-2xl">📡</span>
            </div>
            <div>
              <h1 className="font-bold text-xl">{myName}</h1>
              <div className="flex items-center gap-2 text-sm">
                <span className={`w-2 h-2 rounded-full ${
                  connectionState === 'connected' ? 'bg-green-500' : 
                  connectionState === 'connecting' ? 'bg-yellow-500 animate-pulse' :
                  'bg-red-500'
                }`}></span>
                <span className="text-gray-400">
                  {connectionState === 'connected' ? 'Онлайн' : 
                   connectionState === 'connecting' ? 'Подключение...' :
                   'Ошибка'}
                </span>
              </div>
            </div>
          </div>

          {/* ID Badge */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="bg-gray-900/50 border border-cyan-500/50 rounded-xl px-4 py-2 flex items-center gap-3">
              <span className="text-gray-400 text-sm">ID:</span>
              <span className="text-cyan-400 font-mono text-2xl font-bold tracking-widest">{myId}</span>
              <button
                onClick={copyId}
                className="w-8 h-8 bg-cyan-600 hover:bg-cyan-500 rounded-lg flex items-center justify-center transition-colors"
              >
                {copied ? '✓' : '📋'}
              </button>
            </div>
            
            <div className="bg-gray-900/50 border border-gray-600 rounded-xl px-4 py-2 flex items-center gap-2">
              <span className="text-xl">👥</span>
              <span className="text-lg font-bold">{viewers.size}</span>
            </div>

            <button
              onClick={handleLeave}
              className="px-4 py-2 bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white rounded-xl transition-all"
            >
              Завершить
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

      {/* Controls */}
      <div className="max-w-6xl mx-auto px-6 mt-6">
        <div className="flex items-center justify-center gap-4 bg-gray-800/50 rounded-xl p-4 flex-wrap">
          <button
            onClick={() => startStream('camera')}
            disabled={connectionState !== 'connected'}
            className={`px-6 py-3 rounded-xl font-medium transition-all flex items-center gap-2 ${
              streamType === 'camera' 
                ? 'bg-cyan-600 text-white ring-2 ring-cyan-400 ring-offset-2 ring-offset-gray-900' 
                : 'bg-gray-700 hover:bg-gray-600 text-gray-200 disabled:opacity-50'
            }`}
          >
            <span className="text-xl">📷</span>
            Камера
          </button>
          
          <button
            onClick={() => startStream('screen')}
            disabled={connectionState !== 'connected'}
            className={`px-6 py-3 rounded-xl font-medium transition-all flex items-center gap-2 ${
              streamType === 'screen' 
                ? 'bg-purple-600 text-white ring-2 ring-purple-400 ring-offset-2 ring-offset-gray-900' 
                : 'bg-gray-700 hover:bg-gray-600 text-gray-200 disabled:opacity-50'
            }`}
          >
            <span className="text-xl">🖥️</span>
            Экран
          </button>

          {streamType !== 'none' && (
            <button
              onClick={stopStream}
              className="px-6 py-3 bg-red-600 hover:bg-red-500 rounded-xl font-medium transition-all flex items-center gap-2"
            >
              <span className="text-xl">⏹️</span>
              Остановить
            </button>
          )}
        </div>
      </div>

      {/* Video Preview */}
      <div className="max-w-6xl mx-auto px-6 mt-6">
        <div className="relative">
          {streamType !== 'none' && (
            <div className="absolute top-4 left-4 z-10 bg-red-600 px-3 py-1.5 rounded-lg flex items-center gap-2 animate-pulse">
              <div className="w-2 h-2 bg-white rounded-full"></div>
              <span className="font-bold text-sm uppercase">Live</span>
            </div>
          )}

          <div className="absolute top-4 right-4 z-10 bg-black/60 backdrop-blur px-3 py-1.5 rounded-lg flex items-center gap-2">
            <span className="text-xl">👥</span>
            <span className="font-bold">{viewers.size}</span>
          </div>

          <div className="aspect-video bg-gray-800 rounded-2xl overflow-hidden border-2 border-gray-700">
            {streamType !== 'none' ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <div className="text-center">
                  <div className="text-8xl mb-4">📡</div>
                  <p className="text-xl text-gray-400">Выбери камеру или экран чтобы начать</p>
                  <p className="text-gray-500 mt-2">ID: <span className="text-cyan-400 font-mono font-bold">{myId}</span></p>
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
