import { useEffect, useRef } from 'react';

interface VideoPlayerProps {
  stream: MediaStream | null;
  muted?: boolean;
  label?: string;
  placeholder?: string;
  className?: string;
  showOverlay?: boolean;
  overlayColor?: string;
}

export function VideoPlayer({ 
  stream, 
  muted = false, 
  placeholder = 'Нет видео',
  className = '',
  showOverlay = false,
  overlayColor = 'cyan'
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  if (!stream) {
    return (
      <div className={`aspect-video bg-gray-800/80 rounded-2xl border border-gray-700 flex items-center justify-center ${className}`}>
        <div className="text-center text-gray-500">
          <svg className="w-16 h-16 mx-auto mb-4 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          <p>{placeholder}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative aspect-video bg-black rounded-2xl overflow-hidden border-2 ${
      showOverlay 
        ? overlayColor === 'cyan' 
          ? 'border-cyan-500 shadow-lg shadow-cyan-500/20' 
          : 'border-orange-500 shadow-lg shadow-orange-500/20'
        : 'border-gray-700'
    } ${className}`}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className="w-full h-full object-cover"
      />
      {showOverlay && (
        <div className={`absolute inset-0 pointer-events-none border-4 ${
          overlayColor === 'cyan' ? 'border-cyan-500/30' : 'border-orange-500/30'
        }`} />
      )}
    </div>
  );
}
