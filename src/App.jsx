import { useEffect, useRef, useState } from "react";
import "./App.css";

const TRANSITION_DURATIONS = {
  OUT: 300,
  COVER: 450,
  IN: 300,
};

const POLL_MS = 2000;
const CONFIRMATION_THRESHOLD = 1; 

function pickBestImage(images) {
  if (!Array.isArray(images)) return "";
  return (
    images.find((img) => img.size === "mega")?.["#text"] ||
    images.find((img) => img.size === "extralarge")?.["#text"] ||
    images.find((img) => img.size === "large")?.["#text"] ||
    ""
  );
}

function MusicWaves({ isPlaying }) {
  const bars = Array.from({ length: 5 });
  return (
    <div className={`waves-block ${isPlaying ? "active" : "paused"}`}>
      {bars.map((_, i) => (
        <div key={i} className="wave-bar" style={{ "--i": i }} />
      ))}
    </div>
  );
}

function MarqueeText({ text, className }) {
  const [isOverflowing, setIsOverflowing] = useState(false);
  const textRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (textRef.current && containerRef.current) {
      setIsOverflowing(textRef.current.scrollWidth > containerRef.current.clientWidth);
    }
  }, [text]);

  return (
    <div className={`marquee-wrap ${className}`} ref={containerRef}>
      <div className={`marquee-inner ${isOverflowing ? "scroll" : ""}`} ref={textRef}>
        <span>{text}</span>
        {isOverflowing && <span className="marquee-clone" aria-hidden="true">{text}</span>}
      </div>
    </div>
  );
}

function VinylDisk({ image, isPlaying, phase }) {
  const isChanging = phase === "cover";

  return (
    <div className={`vinyl-island ${isChanging ? "swapping" : ""}`}>
      <div className={`vinyl-disc ${isPlaying ? "spinning" : "paused"}`}>
        <div 
          className="vinyl-art" 
          style={{ backgroundImage: `url(${image || "https://via.placeholder.com/500/111/333?text=No+Cover"})` }} 
        />
        <div className="vinyl-grooves" />
        <div className="vinyl-hole" />
      </div>
    </div>
  );
}

function InfoPanel({ track, phase }) {
  if (!track) return null;

  return (
    <div className={`info-card phase-${phase}`}>
      <div className="info-text-area">
        <MarqueeText text={track.name} className="track-title" />
        <MarqueeText text={track.artist} className="track-artist" />
        
        <div className="track-meta">
          <span className="album-icon">💿</span>
          <MarqueeText text={track.album || "Sencillo"} className="track-album" />
        </div>
      </div>

      <div className="info-waves-area">
        <MusicWaves isPlaying={track.nowPlaying} />
      </div>
    </div>
  );
}

export default function App() {
  // =========================================================
  // LÓGICA DE ESCALABILIDAD (LO NUEVO)
  // =========================================================
  
  // 1. Leemos la URL del navegador
  const params = new URLSearchParams(window.location.search);
  const urlUser = params.get("user");     // Busca ?user=...
  const urlKey = params.get("api_key");   // Busca &api_key=...

  // 2. Definimos quién es el usuario y qué llave usar
  // Prioridad: URL > Archivo .env local
  const USERNAME = urlUser || import.meta.env.VITE_LASTFM_USERNAME;
  const API_KEY = urlKey || import.meta.env.VITE_LASTFM_API_KEY;

  // =========================================================

  const [currentTrack, setCurrentTrack] = useState(null);
  const [displayTrack, setDisplayTrack] = useState(null);
  const [phase, setPhase] = useState("idle");

  const lastKeyRef = useRef(null);
  const pendingKeyRef = useRef(null);
  const confirmCountRef = useRef(0);
  const isSwappingRef = useRef(false);

  const triggerSwap = (newTrack) => {
    if (isSwappingRef.current) return;
    isSwappingRef.current = true;

    setPhase("out"); 

    setTimeout(() => {
      setDisplayTrack(newTrack); 
      setPhase("cover"); 

      setTimeout(() => {
        setPhase("in"); 
        
        setTimeout(() => {
          setPhase("idle");
          isSwappingRef.current = false;
        }, TRANSITION_DURATIONS.IN);

      }, TRANSITION_DURATIONS.COVER);

    }, TRANSITION_DURATIONS.OUT);
  };

  const fetchTracks = async () => {
    // Si no hay usuario ni API key (ni en URL ni en .env), no hacemos nada
    if (!API_KEY || !USERNAME) return;

    try {
      const res = await fetch(
        `https://ws.audioscrobbler.com/2.0/?method=user.getrecenttracks&user=${USERNAME}&api_key=${API_KEY}&format=json&limit=1`
      );
      
      if (!res.ok) return;

      const data = await res.json();
      const track = data?.recenttracks?.track?.[0];

      if (!track) return;

      const newKey = track.mbid || (track.name + track.artist["#text"]);
      
      const formatted = {
        name: track.name,
        artist: track.artist["#text"],
        album: track.album["#text"],
        image: pickBestImage(track.image),
        nowPlaying: track["@attr"]?.nowplaying === "true"
      };

      if (!lastKeyRef.current) {
        lastKeyRef.current = newKey;
        setCurrentTrack(formatted);
        setDisplayTrack(formatted);
        return;
      }

      if (newKey === lastKeyRef.current) {
        pendingKeyRef.current = null;
        confirmCountRef.current = 0;
        setCurrentTrack(prev => ({ ...prev, nowPlaying: formatted.nowPlaying }));
        setDisplayTrack(prev => ({ ...prev, nowPlaying: formatted.nowPlaying }));
        return;
      }

      if (newKey !== pendingKeyRef.current) {
        pendingKeyRef.current = newKey;
        confirmCountRef.current = 0;
        return;
      }

      confirmCountRef.current += 1;

      if (confirmCountRef.current < CONFIRMATION_THRESHOLD) return;

      lastKeyRef.current = newKey;
      pendingKeyRef.current = null;
      confirmCountRef.current = 0;
      
      setCurrentTrack(formatted);
      triggerSwap(formatted);

    } catch (err) {
      console.warn("Last.fm error (ignorado):", err);
    }
  };

  useEffect(() => {
    fetchTracks();
    const interval = setInterval(fetchTracks, POLL_MS);
    return () => clearInterval(interval);
  }, []);

  // Si no hay API KEY configurada en ningún lado, mostramos error sutil
  if (!API_KEY || !USERNAME) {
    return <div style={{color:'white', padding:20}}>Falta Usuario o API Key en la URL</div>;
  }

  if (!displayTrack) return null;

  return (
    <div className="frame">
      <div className="bg-layer art" style={{ backgroundImage: `url(${displayTrack.image})` }} />
      <div className="bg-layer scrim" />

      <div className="widget-layout">
        <VinylDisk 
          image={displayTrack.image} 
          isPlaying={currentTrack?.nowPlaying} 
          phase={phase}
        />
        <InfoPanel 
          track={displayTrack} 
          phase={phase} 
        />
      </div>
    </div>
  );
}