import React from 'react';
import { Game } from './components/GameCanvas';

export default function App() {
  return (
    <div className="min-h-screen bg-[#064e3b] text-white flex flex-col font-sans relative overflow-hidden select-none">
      {/* Background gradients from design */}
      <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,_#065f46_0%,_#064e3b_100%)]"></div>
          <div className="absolute w-24 h-[1200px] left-1/4 -top-20 bg-gradient-to-b from-white/10 to-transparent -rotate-[25deg]"></div>
          <div className="absolute w-40 h-[1200px] left-2/3 -top-40 opacity-50 bg-gradient-to-b from-white/10 to-transparent -rotate-[25deg]"></div>
          <div className="absolute bottom-0 w-full h-32 bg-emerald-900 opacity-80 blur-xl"></div>
      </div>
      <main className="flex-grow flex items-center justify-center p-4 md:p-8 w-full max-w-[1024px] mx-auto relative z-10">
         <Game />
      </main>
    </div>
  );
}
