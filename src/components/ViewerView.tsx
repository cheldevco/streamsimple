import { useEffect, useRef, useState } from 'react';
import Peer, { MediaConnection } from 'peerjs';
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
  
  const peerRef = useRef<Peer | null>(null);
  const callsRef = useRef<Map<string, MediaConnection>>(new Map());
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());

  useEffect(() => {
    const peer = new Peer();
    peerRef.current = peer;

    peer.on('open', () => {
      // Подключаемся к каждому стримеру
      streamers.forEach(streamer => {
        connectToStreamer(peer, streamer.id);
      });
    });

    peer.on('error', (err) => {
      console.error('Peer error:', err);
      setError(err.message);
    });

    return () => {
      callsRef.current.forEach(call => call.close());
      peer.destroy();
    };
  }, []);

  const connectToStreamer = (peer: Peer, streamerId: string) => {
    setConnectionStatus(prev => new Map(prev).set(streamerId, 'connecting'));
    
    // Создаем фейковый стрим для инициации звонка (зритель не отправляет видео)
    const fakeStream = new MediaStream();
    
    const call = peer.call(`stream-${streamerId}`, fakeStream);
    callsRef.current.set(streamerId, call);

    call.on('stream', (remoteStream) => {
      setStreams(prev => new Map(prev).set(streamerId, remoteStream));
      setConnectionStatus(prev => new Map(prev).set(streamerId, 'connected'));
      
      // Устанавливаем стрим на видео элемент
      const videoEl = videoRefs.current.get(streamerId);
      if (videoEl) {
        videoEl.srcObject = remoteStream;
      }
    });

    call.on('close', () => {
      setStreams(prev => {
        const newMap = new Map(prev);
        newMap.delete(streamerId);
        return newMap;
      });
      setConnectionStatus(prev => new Map(prev).set(streamerId, 'disconnected'));
    });

    call.on('error', (err) => {
      console.error('Call error:', err);
      setConnectionStatus(prev => new Map(prev).set(streamerId, 'error'));
    });
  };

  const handleLeave = () => {
    callsRef.current.forEach(call => call.close());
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

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900">
      {/* Header */}
      <div className="bg-gray-800/80 border-b border-gray-700 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center">
              <span className="text-2xl">👀</span>
            </div>
            <div>
              <h1 className="font-bold text-xl">Смотрим: {streamer.name}</h1>
              <div className="flex items-center gap-2 text-sm">
                <span className={`w-2 h-2 rounded-full ${
                  status === 'connected' ? 'bg-green-500' : 
                  status === 'connecting' ? 'bg-yellow-500 animate-pulse' : 
                  'bg-red-500'
                }`}></span>
                <span className="text-gray-400">
                  {status === 'connected' ? 'Подключено' : 
                   status === 'connecting' ? 'Подключение...' : 
                   'Отключено'}
                </span>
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
          {/* Status badge */}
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

          {/* Video */}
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
                      <div className="text-6xl mb-4 animate-pulse">📡</div>
                      <p className="text-xl text-gray-400">Подключение к стримеру...</p>
                      <p className="text-gray-500 mt-2">ID: <span className="text-cyan-400 font-mono">{streamer.id}</span></p>
                    </>
                  ) : status === 'error' || status === 'disconnected' ? (
                    <>
                      <div className="text-6xl mb-4">😕</div>
                      <p className="text-xl text-gray-400">Стример не найден</p>
                      <p className="text-gray-500 mt-2">Проверьте ID или попробуйте позже</p>
                    </>
                  ) : (
                    <>
                      <div className="text-6xl mb-4">⏳</div>
                      <p className="text-xl text-gray-400">Ожидаем стрим...</p>
                      <p className="text-gray-500 mt-2">Стример еще не начал трансляцию</p>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Info */}
      <div className="max-w-6xl mx-auto px-6 mt-6 pb-6">
        <div className="bg-gray-800/50 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium">Смотрим стрим</h3>
              <p className="text-gray-400 text-sm">ID: {streamer.id}</p>
            </div>
            <div className={`px-3 py-1.5 rounded-lg text-sm ${
              status === 'connected' ? 'bg-green-500/20 text-green-400' :
              status === 'connecting' ? 'bg-yellow-500/20 text-yellow-400' :
              'bg-red-500/20 text-red-400'
            }`}>
              {status === 'connected' ? '✓ Подключено' :
               status === 'connecting' ? '⏳ Подключение...' :
               '✕ Ошибка'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
