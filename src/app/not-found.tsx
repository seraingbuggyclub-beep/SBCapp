import React from 'react';
import Link from 'next/link';
import { Flag, Home, Calendar } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex-1 w-full min-h-[70vh] bg-background flex items-center justify-center px-6 py-16">
      <div className="max-w-lg w-full premium-card rounded-2xl p-8 sm:p-10 text-center space-y-6 border border-[#353535]">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-primary/15 border border-primary/40 text-primary mx-auto">
          <Flag className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-widest text-primary font-bold">
            Erreur 404
          </p>
          <h1 className="font-anybody font-black text-3xl sm:text-4xl uppercase tracking-tight text-white sport-skew">
            Sortie de piste
          </h1>
          <p className="text-sm text-foreground/75 font-sans leading-relaxed max-w-sm mx-auto">
            La page demandée n&apos;existe pas ou a été déplacée. Reprenez la trajectoire vers l&apos;accueil ou le calendrier des courses.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="w-full sm:w-auto px-5 py-3 bg-primary text-black font-anybody font-black uppercase text-xs tracking-wider border border-black hover:bg-secondary hover:text-white transition-all sport-skew flex items-center justify-center gap-2 shadow-[4px_4px_0px_#000]"
          >
            <span className="transform skew-x-8 flex items-center gap-2">
              <Home className="w-4 h-4" />
              Retour à l&apos;accueil
            </span>
          </Link>
          <Link
            href="/events"
            className="w-full sm:w-auto px-5 py-3 bg-surface border-2 border-[#353535] hover:border-primary text-white font-anybody font-bold uppercase text-xs tracking-wider transition-all sport-skew flex items-center justify-center gap-2"
          >
            <span className="transform skew-x-8 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary" />
              Voir les courses
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
