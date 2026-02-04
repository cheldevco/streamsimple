import { useEffect, useRef, useState } from 'react';
import Peer, { MediaConnection } from 'peerjs';

interface StreamerViewProps {
  myName: string;
  myId: string;
  onLeave: () => void;
}

export function StreamerView({ myName, myId, onLeave }: StreamerViewProps) {
  const [isConnected, setIsConnected] = useState(false);
  const [streamType, setStreamType] = useState<'none' | 'camera' | 'screen'>('none');
  const [viewers, setViewers] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  
  const peerRef = useRef<Peer | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const callsRef = useRef<Map<string, MediaConnection>>(new Map());

  useEffect(() => {
    // Создаем peer с нашим коротким ID
    const peer = new Peer(`stream-${myId}`);
    peerRef.current = peer;

    peer.on('open', () => {
      setIsConnected(true);
      console.log('Streamer connected with ID:', myId);
    });

    peer.on('call', (call) => {
      // Зритель подключается - отправляем ему наш стрим
      const viewerId = call.peer;
      
      if (localStreamRef.current) {
        call.answer(localStreamRef.current);
      } else {
        // Если стрим еще не запущен, отвечаем пустым стримом
        call.answer();
      }
      
      callsRef.current.set(viewerId, call);
      setViewers(prev => [...prev.filter(v => v !== viewerId), viewerId]);

      call.on('close', () => {
        callsRef.current.delete(viewerId);
        setViewers(prev => prev.filter(v => v !== viewerId));
      });
    });

    peer.on('error', (err) => {
      console.error('Peer error:', err);
      if (err.type === 'unavailable-id') {
        setError('Этот ID уже занят. Попробуйте перезагрузить страницу.');
      } else {
        setError(err.message);
      }
    });

    return () => {
      peer.destroy();
    };
  }, [myId]);

  // Обновляем стрим для всех зрителей когда он меняется
  useEffect(() => {
    if (localStreamRef.current && videoRef.current) {
      videoRef.current.srcObject = localStreamRef.current;
    }
  }, [streamType]);

  const startStream = async (type: 'camera' | 'screen') => {
    try {
      setError(null);
      
      // Останавливаем предыдущий стрим
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      }

      let stream: MediaStream;
      
      if (type === 'camera') {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1920, height: 1080 },
          audio: true
        });
      } else {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: 1920, height: 1080 },
          audio: true
        });
      }
      
      localStreamRef.current = stream;
      setStreamType(type);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      // Обновляем стрим для всех подключенных зрителей
      callsRef.current.forEach((call, peerId) => {
        call.close();
        
        // Переподключаем с новым стримом
        if (peerRef.current) {
          const newCall = peerRef.current.call(peerId, stream);
          callsRef.current.set(peerId, newCall);
        }
      });
    } catch (err) {
      console.error(err);
      setError('Не удалось получить доступ к камере/экрану. Проверьте разрешения.');
    }
  };

  const stopStream = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
    }
    setStreamType('none');
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const handleLeave = () => {
    stopStream();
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
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center">
              <span className="text-2xl">📡</span>
            </div>
            <div>
              <h1 className="font-bold text-xl">{myName}</h1>
              <div className="flex items-center gap-2 text-sm">
                <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-yellow-500 animate-pulse'}`}></span>
                <span className="text-gray-400">
                  {isConnected ? 'Онлайн' : 'Подключение...'}
                </span>
              </div>
            </div>
          </div>

          {/* ID Badge */}
          <div className="flex items-center gap-3">
            <div className="bg-gray-900/50 border border-cyan-500/50 rounded-xl px-4 py-2 flex items-center gap-3">
              <span className="text-gray-400 text-sm">Твой ID:</span>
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
              <span className="text-lg font-bold">{viewers.length}</span>
              <span className="text-gray-400 text-sm">зрителей</span>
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
        <div className="flex items-center justify-center gap-4 bg-gray-800/50 rounded-xl p-4">
          <button
            onClick={() => startStream('camera')}
            className={`px-6 py-3 rounded-xl font-medium transition-all flex items-center gap-2 ${
              streamType === 'camera' 
                ? 'bg-cyan-600 text-white ring-2 ring-cyan-400 ring-offset-2 ring-offset-gray-900' 
                : 'bg-gray-700 hover:bg-gray-600 text-gray-200'
            }`}
          >
            <span className="text-xl">📷</span>
            Камера
          </button>
          
          <button
            onClick={() => startStream('screen')}
            className={`px-6 py-3 rounded-xl font-medium transition-all flex items-center gap-2 ${
              streamType === 'screen' 
                ? 'bg-purple-600 text-white ring-2 ring-purple-400 ring-offset-2 ring-offset-gray-900' 
                : 'bg-gray-700 hover:bg-gray-600 text-gray-200'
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
          {/* Live badge */}
          {streamType !== 'none' && (
            <div className="absolute top-4 left-4 z-10 bg-red-600 px-3 py-1.5 rounded-lg flex items-center gap-2 animate-pulse">
              <div className="w-2 h-2 bg-white rounded-full"></div>
              <span className="font-bold text-sm uppercase">Live</span>
            </div>
          )}

          {/* Viewer count */}
          <div className="absolute top-4 right-4 z-10 bg-black/60 backdrop-blur px-3 py-1.5 rounded-lg flex items-center gap-2">
            <span className="text-xl">👥</span>
            <span className="font-bold">{viewers.length}</span>
          </div>

          {/* Video */}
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
                  <p className="text-xl text-gray-400">Выбери камеру или экран чтобы начать стрим</p>
                  <p className="text-gray-500 mt-2">Твой ID: <span className="text-cyan-400 font-mono font-bold">{myId}</span></p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Viewers list */}
      {viewers.length > 0 && (
        <div className="max-w-6xl mx-auto px-6 mt-6">
          <div className="bg-gray-800/50 rounded-xl p-4">
            <h3 className="font-medium text-gray-400 mb-3">Зрители ({viewers.length}):</h3>
            <div className="flex flex-wrap gap-2">
              {viewers.map((viewerId, idx) => (
                <div key={viewerId} className="bg-gray-700 px-3 py-1.5 rounded-lg text-sm flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  Viewer {idx + 1}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Instructions */}
      <div className="max-w-6xl mx-auto px-6 mt-6 pb-6">
        <div className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50">
          <h3 className="font-semibold text-cyan-400 mb-2">💡 Как это работает:</h3>
          <ul className="text-sm text-gray-400 space-y-1 list-disc list-inside">
            <li>Отправь свой ID <span className="text-cyan-400 font-mono font-bold">{myId}</span> друзьям</li>
            <li>Они смогут смотреть твой стрим в режиме зрителя</li>
            <li>Для турнирного режима им нужно ввести ID двух стримеров</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
