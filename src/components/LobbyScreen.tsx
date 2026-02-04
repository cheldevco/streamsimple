import { useState } from 'react';
import { StreamerInfo } from '../App';

interface LobbyScreenProps {
  onStartStreaming: (name: string, id: string) => void;
  onWatchStreamer: (name: string, streamers: StreamerInfo[]) => void;
}

// Генерация короткого ID (7 цифр)
function generateShortId(): string {
  return Math.floor(1000000 + Math.random() * 9000000).toString();
}

export function LobbyScreen({ onStartStreaming, onWatchStreamer }: LobbyScreenProps) {
  const [tab, setTab] = useState<'stream' | 'watch'>('stream');
  const [name, setName] = useState('');
  const [myId] = useState(() => generateShortId());
  const [copied, setCopied] = useState(false);
  
  // Для просмотра
  const [streamer1Id, setStreamer1Id] = useState('');
  const [streamer1Name, setStreamer1Name] = useState('');
  const [streamer2Id, setStreamer2Id] = useState('');
  const [streamer2Name, setStreamer2Name] = useState('');

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(myId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      console.error('Failed to copy');
    }
  };

  const handleStartStream = () => {
    if (!name.trim()) return;
    onStartStreaming(name.trim(), myId);
  };

  const handleWatch = () => {
    if (!streamer1Id.trim()) return;
    
    const streamers: StreamerInfo[] = [
      { id: streamer1Id.trim(), name: streamer1Name.trim() || 'Player 1' }
    ];
    
    if (streamer2Id.trim()) {
      streamers.push({ id: streamer2Id.trim(), name: streamer2Name.trim() || 'Player 2' });
    }
    
    onWatchStreamer(name.trim() || 'Viewer', streamers);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-900 via-purple-900 to-gray-900 p-4">
      <div className="max-w-lg w-full space-y-6">
        {/* Logo */}
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-cyan-500 to-purple-600 shadow-lg shadow-purple-500/30 mb-6">
            <svg className="w-10 h-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </div>
          <h1 className="text-4xl font-bold bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">
            Stream Arena
          </h1>
          <p className="mt-2 text-gray-400">
            Стрим в реальном времени с турнирным режимом
          </p>
        </div>

        {/* Tabs */}
        <div className="flex bg-gray-800/50 rounded-xl p-1">
          <button
            onClick={() => setTab('stream')}
            className={`flex-1 py-3 px-4 rounded-lg font-medium transition-all flex items-center justify-center gap-2 ${
              tab === 'stream' 
                ? 'bg-gradient-to-r from-cyan-600 to-purple-600 text-white' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <span className="text-xl">📡</span> Стримить
          </button>
          <button
            onClick={() => setTab('watch')}
            className={`flex-1 py-3 px-4 rounded-lg font-medium transition-all flex items-center justify-center gap-2 ${
              tab === 'watch' 
                ? 'bg-gradient-to-r from-orange-600 to-red-600 text-white' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <span className="text-xl">👀</span> Смотреть
          </button>
        </div>

        {/* Content */}
        <div className="bg-gray-800/50 backdrop-blur-xl rounded-2xl p-6 border border-gray-700 shadow-xl">
          {tab === 'stream' ? (
            <div className="space-y-5">
              {/* Your ID */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Твой ID (отправь зрителям):
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={myId}
                    readOnly
                    className="flex-1 px-4 py-3 bg-gray-900/50 border border-gray-600 rounded-xl text-cyan-400 text-2xl font-mono text-center font-bold tracking-widest"
                  />
                  <button
                    onClick={copyToClipboard}
                    className="px-4 py-3 bg-cyan-600 hover:bg-cyan-500 rounded-xl transition-colors text-xl"
                  >
                    {copied ? '✓' : '📋'}
                  </button>
                </div>
              </div>

              {/* Name */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Твой никнейм:
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Введи никнейм"
                  className="w-full px-4 py-3 bg-gray-900/50 border border-gray-600 rounded-xl text-white placeholder-gray-500 focus:border-cyan-500 focus:outline-none transition-colors"
                />
              </div>

              {/* Start Button */}
              <button
                onClick={handleStartStream}
                disabled={!name.trim()}
                className="w-full py-4 bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 disabled:from-gray-600 disabled:to-gray-600 rounded-xl font-semibold text-lg transition-all transform hover:scale-[1.02] disabled:hover:scale-100 shadow-lg shadow-purple-500/20"
              >
                🚀 Начать стрим
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Streamer 1 */}
              <div className="p-4 bg-cyan-500/10 border border-cyan-500/30 rounded-xl">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-6 h-6 bg-cyan-500 rounded-full flex items-center justify-center text-sm font-bold">1</span>
                  <span className="font-medium text-cyan-400">Стример 1</span>
                  <span className="text-gray-500 text-sm">(обязательно)</span>
                </div>
                <div className="space-y-3">
                  <input
                    type="text"
                    value={streamer1Id}
                    onChange={(e) => setStreamer1Id(e.target.value.replace(/\D/g, '').slice(0, 7))}
                    placeholder="ID стримера (7 цифр)"
                    maxLength={7}
                    className="w-full px-4 py-3 bg-gray-900/50 border border-gray-600 rounded-xl text-white placeholder-gray-500 focus:border-cyan-500 focus:outline-none transition-colors font-mono text-lg tracking-widest"
                  />
                  <input
                    type="text"
                    value={streamer1Name}
                    onChange={(e) => setStreamer1Name(e.target.value)}
                    placeholder="Имя стримера (опционально)"
                    className="w-full px-4 py-3 bg-gray-900/50 border border-gray-600 rounded-xl text-white placeholder-gray-500 focus:border-cyan-500 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Streamer 2 */}
              <div className="p-4 bg-orange-500/10 border border-orange-500/30 rounded-xl">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-6 h-6 bg-orange-500 rounded-full flex items-center justify-center text-sm font-bold">2</span>
                  <span className="font-medium text-orange-400">Стример 2</span>
                  <span className="text-gray-500 text-sm">(для турнирного режима)</span>
                </div>
                <div className="space-y-3">
                  <input
                    type="text"
                    value={streamer2Id}
                    onChange={(e) => setStreamer2Id(e.target.value.replace(/\D/g, '').slice(0, 7))}
                    placeholder="ID стримера (7 цифр)"
                    maxLength={7}
                    className="w-full px-4 py-3 bg-gray-900/50 border border-gray-600 rounded-xl text-white placeholder-gray-500 focus:border-orange-500 focus:outline-none transition-colors font-mono text-lg tracking-widest"
                  />
                  <input
                    type="text"
                    value={streamer2Name}
                    onChange={(e) => setStreamer2Name(e.target.value)}
                    placeholder="Имя стримера (опционально)"
                    className="w-full px-4 py-3 bg-gray-900/50 border border-gray-600 rounded-xl text-white placeholder-gray-500 focus:border-orange-500 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Watch Button */}
              <button
                onClick={handleWatch}
                disabled={!streamer1Id.trim() || streamer1Id.length < 7}
                className="w-full py-4 bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 disabled:from-gray-600 disabled:to-gray-600 rounded-xl font-semibold text-lg transition-all transform hover:scale-[1.02] disabled:hover:scale-100 shadow-lg shadow-orange-500/20"
              >
                {streamer2Id.trim() ? '🏆 Смотреть турнир' : '👀 Смотреть стрим'}
              </button>
            </div>
          )}
        </div>

        {/* Info */}
        <div className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50">
          <h3 className="font-semibold text-cyan-400 mb-2">
            {tab === 'stream' ? '📡 Как стримить:' : '👀 Как смотреть:'}
          </h3>
          {tab === 'stream' ? (
            <ol className="text-sm text-gray-400 space-y-1 list-decimal list-inside">
              <li>Скопируй свой ID и отправь зрителям</li>
              <li>Введи никнейм и нажми "Начать стрим"</li>
              <li>Выбери камеру или шаринг экрана</li>
            </ol>
          ) : (
            <ol className="text-sm text-gray-400 space-y-1 list-decimal list-inside">
              <li>Введи ID стримера (7 цифр)</li>
              <li>Для турнирного режима добавь второго стримера</li>
              <li>Нажми "Смотреть" и наслаждайся!</li>
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
