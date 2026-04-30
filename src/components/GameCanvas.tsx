import React, { useEffect, useRef, useState } from 'react';
import { GAME_CONSTANTS } from '../lib/constants';
import { audioEngine } from '../lib/audio';

type GameState = 'start' | 'playing' | 'gameover' | 'won';

interface Entity {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'gazelle' | 'predator' | 'water';
  speed: number;
  state?: 'patrol' | 'chase';
  startX?: number;
  direction?: number;
}

export function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  
  const [gameState, setGameState] = useState<GameState>('start');
  const [score, setScore] = useState(0);
  const [hunger, setHunger] = useState(GAME_CONSTANTS.HUNGER_MAX);
  const [thirst, setThirst] = useState(GAME_CONSTANTS.THIRST_MAX);
  
  // Game state refs for the loop
  const stateRef = useRef({
    gameState: 'start' as GameState,
    score: 0,
    hunger: GAME_CONSTANTS.HUNGER_MAX,
    thirst: GAME_CONSTANTS.THIRST_MAX,
    speed: GAME_CONSTANTS.SPEED_INITIAL,
    distance: 0,
    player: {
      x: 100,
      y: 0,
      width: 60,
      height: 60,
      vy: 0,
      isJumping: false,
      lastSoundTime: 0,
    },
    entities: [] as Entity[],
    bgOffset: 0,
    lastFrameTime: 0,
    entityIdSeq: 0
  });

  const imagesRef = useRef<{
    bg: HTMLImageElement;
    lion: HTMLImageElement;
    gazelle: HTMLImageElement;
    predator: HTMLImageElement;
    water: HTMLImageElement;
  } | null>(null);

  // Load images
  useEffect(() => {
    const loadImg = (src: string) => {
      const img = new Image();
      img.src = src;
      img.crossOrigin = "anonymous";
      return img;
    };
    
    imagesRef.current = {
      bg: null as any,
      lion: loadImg('https://images.unsplash.com/photo-1614027164847-1b28cfe1df60?auto=format&fit=crop&w=150&q=80'),
      gazelle: loadImg('https://images.unsplash.com/photo-1534065675402-2ae5f7bf6763?auto=format&fit=crop&w=150&q=80'),
      predator: loadImg('https://images.unsplash.com/photo-1542154694-811ebaf40187?auto=format&fit=crop&w=150&q=80'),
      water: loadImg('https://images.unsplash.com/photo-1518173946687-a4c8892bbd9f?auto=format&fit=crop&w=150&q=80'),
    };
  }, []);

  const jump = () => {
    const s = stateRef.current;
    if (s.gameState === 'start' || s.gameState === 'gameover' || s.gameState === 'won') {
      startGame();
      return;
    }
    
    if (!s.player.isJumping) {
      s.player.vy = GAME_CONSTANTS.JUMP_FORCE;
      s.player.isJumping = true;
      s.player.lastSoundTime = Date.now();
      s.hunger -= GAME_CONSTANTS.JUMP_HUNGER_COST;
      audioEngine.init();
    }
  };

  const startGame = () => {
    audioEngine.playJungleMusic();
    stateRef.current = {
      ...stateRef.current,
      gameState: 'playing',
      score: 0,
      hunger: GAME_CONSTANTS.HUNGER_MAX,
      thirst: GAME_CONSTANTS.THIRST_MAX,
      speed: GAME_CONSTANTS.SPEED_INITIAL,
      distance: 0,
      player: {
        x: 100,
        y: 0, // Will be set to ground level in loop
        width: 60,
        height: 60,
        vy: 0,
        isJumping: false,
        lastSoundTime: 0,
      },
      entities: [],
    };
    setGameState('playing');
    setScore(0);
    setHunger(GAME_CONSTANTS.HUNGER_MAX);
    setThirst(GAME_CONSTANTS.THIRST_MAX);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        jump();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let resizeTimer: any;
    const handleResize = () => {
      if (wrapper && canvas) {
        canvas.width = wrapper.clientWidth;
        canvas.height = wrapper.clientHeight;
        // Adjust player Y to floor
        const groundY = canvas.height - 50;
        if (!stateRef.current.player.isJumping && stateRef.current.gameState === 'start') {
          stateRef.current.player.y = groundY - stateRef.current.player.height;
        }
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();

    let reqId: number;

    const gameLoop = (time: number) => {
      reqId = requestAnimationFrame(gameLoop);
      const s = stateRef.current;
      
      const dt = time - s.lastFrameTime || 16;
      s.lastFrameTime = time;

      if (s.gameState !== 'playing') {
        drawInitial(ctx, canvas);
        return;
      }

      update(dt, canvas);
      draw(ctx, canvas);

      // Sync state to UI at roughly 10fps to avoid React overhead
      if (Math.floor(time) % 5 === 0) {
        if (s.gameState !== gameState) setGameState(s.gameState);
        setScore(Math.floor(s.score));
        setHunger(Math.floor(s.hunger));
        setThirst(Math.floor(s.thirst));
      }
    };

    reqId = requestAnimationFrame(gameLoop);
    return () => {
      cancelAnimationFrame(reqId);
      window.removeEventListener('resize', handleResize);
      audioEngine.stopMusic();
    };
  }, []);

  const update = (dt: number, canvas: HTMLCanvasElement) => {
    const s = stateRef.current;
    const groundY = canvas.height - 50;
    
    // Move background
    s.bgOffset -= (s.speed * 0.5) * (dt / 16);
    if (s.bgOffset <= -canvas.width) {
      s.bgOffset = 0;
    }

    // Gravity
    s.player.vy += GAME_CONSTANTS.GRAVITY * (dt / 16);
    s.player.y += s.player.vy * (dt / 16);
    
    if (s.player.y > groundY - s.player.height) {
      s.player.y = groundY - s.player.height;
      s.player.vy = 0;
      s.player.isJumping = false;
    }

    // Spawn entities
    if (Math.random() < GAME_CONSTANTS.SPAWN_RATE_PREDATOR * (dt / 16)) {
      s.entities.push({
        id: ++s.entityIdSeq,
        type: 'predator',
        x: canvas.width,
        y: groundY - 50,
        width: 50,
        height: 50,
        speed: s.speed * 0.5,
        state: 'patrol',
        startX: canvas.width,
        direction: -1,
      });
    } else if (Math.random() < GAME_CONSTANTS.SPAWN_RATE_GAZELLE * (dt / 16)) {
      // Gazelles can be in air or ground
      const isAir = Math.random() > 0.5;
      s.entities.push({
        id: ++s.entityIdSeq,
        type: 'gazelle',
        x: canvas.width,
        y: isAir ? groundY - 150 - Math.random() * 50 : groundY - 40,
        width: 40,
        height: 40,
        speed: s.speed * 0.8 // slower so lion catches up
      });
    } else if (Math.random() < GAME_CONSTANTS.SPAWN_RATE_WATER * (dt / 16)) {
      s.entities.push({
        id: ++s.entityIdSeq,
        type: 'water',
        x: canvas.width,
        y: groundY - 15,
        width: 80,
        height: 15,
        speed: s.speed
      });
    }

    // Update entities & Collisions
    for (let i = s.entities.length - 1; i >= 0; i--) {
      const e = s.entities[i];
      
      if (e.type === 'predator') {
         const timeNow = Date.now();
         const soundRadius = (timeNow - s.player.lastSoundTime < 500) ? 600 : 250;
         const distToPlayer = Math.sqrt(Math.pow((s.player.x + s.player.width/2) - (e.x + e.width/2), 2) + Math.pow((s.player.y + s.player.height/2) - (e.y + e.height/2), 2));
         
         if (e.state === 'patrol') {
            e.x -= (s.speed * 0.8) * (dt / 16); 
            if (distToPlayer < soundRadius) {
                e.state = 'chase';
            }
         } else if (e.state === 'chase') {
            if (e.x > s.player.x) {
                e.x -= (s.speed * 1.5) * (dt / 16); // Run at player
            } else {
                e.x -= (s.speed * 0.2) * (dt / 16); // Fall behind slightly slower
            }
            if (distToPlayer > soundRadius * 1.5) {
                e.state = 'patrol';
            }
         }
      } else if (e.type === 'water') {
         e.x -= s.speed * (dt / 16);
      } else {
         e.x -= e.speed * (dt / 16);
      }

      // Collision
      const hitRadius = (s.player.width / 2 + e.width / 2) * 0.8;
      const dx = (s.player.x + s.player.width / 2) - (e.x + e.width / 2);
      const dy = (s.player.y + s.player.height / 2) - (e.y + e.height / 2);
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < hitRadius) {
        if (e.type === 'gazelle') {
          s.hunger = Math.min(GAME_CONSTANTS.HUNGER_MAX, s.hunger + 30);
          s.score += 100;
          audioEngine.playRoarSound();
          s.entities.splice(i, 1);
        } else if (e.type === 'predator') {
          s.hunger -= 20;
          s.thirst -= 20;
          audioEngine.playHitSound();
          s.entities.splice(i, 1);
        } else if (e.type === 'water') {
          s.thirst = Math.min(GAME_CONSTANTS.THIRST_MAX, s.thirst + 40);
          s.entities.splice(i, 1);
        }
        continue;
      }

      if (e.x + e.width < 0) {
        s.entities.splice(i, 1);
      }
    }

    // Mechanics
    s.distance += s.speed * (dt / 16);
    s.score += 0.1 * (dt / 16);
    s.hunger -= GAME_CONSTANTS.HUNGER_DRAIN * (dt / 16);
    s.thirst -= GAME_CONSTANTS.THIRST_DRAIN * (dt / 16);
    s.speed = Math.min(GAME_CONSTANTS.SPEED_MAX, GAME_CONSTANTS.SPEED_INITIAL + s.distance / 1000);

    if (s.hunger <= 0 || s.thirst <= 0) {
      s.gameState = 'gameover';
      audioEngine.stopMusic();
      audioEngine.playHitSound();
    } else if (s.score >= GAME_CONSTANTS.SCORE_WIN) {
      s.gameState = 'won';
      audioEngine.stopMusic();
    }
  };

  const drawInitial = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
      // Draw background without moving
      draw(ctx, canvas);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const draw = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
    const s = stateRef.current;
    const imgs = imagesRef.current;
    
    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw parallax background
    if (imgs?.bg && imgs.bg.complete && imgs.bg.naturalWidth !== 0) {
       // cover drawing
       const ratio = Math.max(canvas.width / imgs.bg.width, canvas.height / imgs.bg.height);
       const bgW = imgs.bg.width * ratio;
       const bgH = imgs.bg.height * ratio;
       // Loop background
       let offsetX = s.bgOffset % bgW;
       ctx.drawImage(imgs.bg, offsetX, 0, bgW, bgH);
       ctx.drawImage(imgs.bg, offsetX + bgW, 0, bgW, bgH);
    }

    // Draw Ground
    ctx.fillStyle = 'rgba(6, 78, 59, 0.4)'; // Transparent emerald
    const groundY = canvas.height - 50;
    ctx.fillRect(0, groundY, canvas.width, 50);
    // ground patterns purely drawn
    ctx.fillStyle = 'rgba(6, 95, 70, 0.6)';
    for (let i = 0; i < canvas.width; i+=40) {
       const o = (s.bgOffset * 1.5) % 40;
       ctx.fillRect(i + o, groundY, 20, 50);
    }

    // Draw Entities
    s.entities.forEach(e => {
        let eColor = '#ef4444';
        let eImg = imgs?.predator;
        if (e.type === 'gazelle') {
           eColor = '#f59e0b';
           eImg = imgs?.gazelle;
        } else if (e.type === 'water') {
           eColor = '#3b82f6';
           eImg = imgs?.water;
        }
        drawToken(ctx, e.x, e.y, e.width, e.height, eImg, eColor);
    });

    // Draw Player
    drawToken(ctx, s.player.x, s.player.y, s.player.width, s.player.height, imgs?.lion, '#eab308');
  };

  const drawToken = (
      ctx: CanvasRenderingContext2D, 
      x: number, y: number, w: number, h: number, 
      img: HTMLImageElement | undefined | null, 
      borderColor: string
  ) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + w/2, y + h/2, w/2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.lineWidth = 4;
      ctx.strokeStyle = borderColor;
      ctx.stroke();
      ctx.clip();
      
      if (img && img.complete && img.naturalWidth !== 0) {
          ctx.drawImage(img, x, y, w, h);
      } else {
          ctx.fillStyle = borderColor;
          ctx.fill();
      }
      ctx.restore();
  };

  return (
    <div className="relative w-full h-[600px] rounded-[36px] overflow-hidden shadow-[0_30px_100px_rgba(0,0,0,0.6)] border border-white/10" ref={wrapperRef}>
      <canvas 
        ref={canvasRef} 
        className="block w-full h-full cursor-pointer"
        onClick={jump}
      />
      
      {/* UI Overlay */}
      <div className="absolute top-0 left-0 w-full p-6 flex flex-col gap-6 pointer-events-none">
        
        {/* HUD Top Bar */}
        <div className="w-full flex justify-between items-center px-8 py-4 backdrop-blur-md bg-white/10 border border-white/20 rounded-3xl shadow-lg">
          <div className="flex items-center gap-8">
             <div className="flex flex-col min-w-[150px]">
                <span className="text-[10px] text-emerald-300 uppercase tracking-widest font-bold">Hunger</span>
                <div className="w-full h-3 bg-white/10 rounded-full mt-1 border border-white/5 overflow-hidden">
                  <div 
                     className="h-full bg-gradient-to-r from-red-500 to-amber-500 transition-all duration-300 ease-out"
                     style={{ width: `${Math.max(0, (hunger / GAME_CONSTANTS.HUNGER_MAX) * 100)}%` }}
                  />
                </div>
             </div>
             
             <div className="flex flex-col min-w-[150px]">
                <span className="text-[10px] text-emerald-300 uppercase tracking-widest font-bold">Thirst</span>
                <div className="w-full h-3 bg-white/10 rounded-full mt-1 border border-white/5 overflow-hidden">
                  <div 
                     className="h-full bg-gradient-to-r from-blue-400 to-cyan-300 transition-all duration-300 ease-out"
                     style={{ width: `${Math.max(0, (thirst / GAME_CONSTANTS.THIRST_MAX) * 100)}%` }}
                  />
                </div>
             </div>
          </div>
          
          <div className="flex items-center gap-8">
             <div className="text-right">
                <span className="text-[10px] text-emerald-300 uppercase tracking-widest font-bold">Distance</span>
                <div className="text-2xl font-black text-white leading-none tracking-tight">{score}</div>
             </div>
             <div className="h-10 w-[1px] bg-white/20"></div>
             <div className="text-right">
                <span className="text-[10px] text-emerald-300 uppercase tracking-widest font-bold">Escape Target</span>
                <div className="text-2xl font-black text-white leading-none tracking-tight">{GAME_CONSTANTS.SCORE_WIN}</div>
             </div>
          </div>
        </div>
        
        {/* Controls Hint */}
        <div className="self-start backdrop-blur-md bg-black/30 border-l-4 border-amber-500 p-4 rounded-r-2xl shadow-xl">
           <h3 className="text-amber-500 text-[10px] font-black uppercase tracking-widest mb-1">Controls</h3>
           <p className="text-white text-sm font-medium">Press <span className="font-bold text-amber-400 font-mono bg-white/10 px-2 py-0.5 rounded">SPACE</span> to Jump</p>
        </div>
      </div>

      {/* Menus */}
      {gameState === 'start' && (
        <div className="absolute inset-0 flex items-center justify-center bg-emerald-950/60 backdrop-blur-md border border-white/10">
           <div className="text-center transform transition-all hover:scale-105 p-12 rounded-[2rem] bg-black/40 backdrop-blur-xl border border-white/10 shadow-2xl">
              <h1 className="text-7xl font-black text-white uppercase tracking-tighter mb-4 shadow-black drop-shadow-2xl italic">
                Jungle<br/><span className="text-amber-500">Escape</span>
              </h1>
              <p className="text-emerald-100 font-medium mb-8 max-w-sm mx-auto">
                Hunt gazelles for energy. Avoid predators. Survive until you escape the jungle.
              </p>
              <button 
                onClick={startGame}
                className="bg-amber-500 hover:bg-amber-400 text-black font-black uppercase tracking-widest px-10 py-5 rounded-xl text-lg shadow-[0_0_40px_rgba(245,158,11,0.4)] transition-all pointer-events-auto border border-amber-300"
              >
                Start Hunt
              </button>
              <p className="text-amber-400 text-xs mt-6 uppercase tracking-widest font-bold">Press Space to Jump</p>
           </div>
        </div>
      )}

      {gameState === 'gameover' && (
        <div className="absolute inset-0 flex items-center justify-center bg-red-950/60 backdrop-blur-md border border-white/10">
           <div className="text-center p-12 rounded-[2rem] bg-black/40 backdrop-blur-xl border border-red-500/30 shadow-2xl">
              <h2 className="text-6xl font-black text-white uppercase tracking-tighter mb-2 italic">Exhausted</h2>
              <p className="text-red-400 font-bold mb-8 uppercase tracking-widest">Final Distance: {score}</p>
              <button 
                onClick={startGame}
                className="bg-white/10 hover:bg-white/20 border border-white/30 text-white font-black uppercase tracking-widest px-10 py-4 rounded-xl shadow-2xl transition-all pointer-events-auto backdrop-blur-md"
              >
                Try Again
              </button>
           </div>
        </div>
      )}

      {gameState === 'won' && (
        <div className="absolute inset-0 flex items-center justify-center bg-emerald-950/70 backdrop-blur-md border border-white/10">
           <div className="text-center p-12 rounded-[2rem] bg-black/40 backdrop-blur-xl border border-emerald-500/30 shadow-2xl">
              <h2 className="text-6xl font-black text-white uppercase tracking-tighter mb-2 italic">Escaped!</h2>
              <p className="text-emerald-400 font-bold mb-8 uppercase tracking-widest">The King survives.</p>
              <button 
                onClick={startGame}
                className="bg-amber-500 hover:bg-amber-400 text-black font-black uppercase tracking-widest px-10 py-4 rounded-xl shadow-2xl transition-all pointer-events-auto border border-amber-300"
              >
                Play Again
              </button>
           </div>
        </div>
      )}

    </div>
  );
}
