import React from 'react';
import { Link } from 'react-router-dom';
import { Mascot, RetroGrid } from '../ui/kit';

export default function NotFoundPage() {
  return (
    <div className="grain relative flex min-h-screen items-center justify-center overflow-hidden bg-night p-6">
      <RetroGrid opacity={0.4} />
      <div className="relative text-center">
        <Mascot size={130} mood="worried" className="mx-auto animate-float" />
        <div className="num mt-4 text-6xl font-bold text-lilac">404</div>
        <h1 className="mt-2 font-display text-xl">This page isn't on the org chart</h1>
        <p className="mt-2 text-[14px] text-haze">The link may be old, or the page moved.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/" className="btn-primary">Home</Link>
          <Link to="/start" className="btn-ghost">My workspace</Link>
        </div>
      </div>
    </div>
  );
}
