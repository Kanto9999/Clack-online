import React, { useState, useRef, useEffect } from 'react';
import type { User } from 'firebase/auth';
import { LogOut, ChevronDown } from 'lucide-react';
import type { ViewRoute } from '../types';

interface TopBarProps {
  route: ViewRoute;
  onNavigate: (route: ViewRoute) => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  signingIn: boolean;
}

const NAV_ITEMS: { id: ViewRoute; label: string }[] = [
  { id: 'studio', label: '스튜디오' },
  { id: 'history', label: '작업 내역' },
  { id: 'presets', label: '프리셋' },
];

export function TopBar({
  route,
  onNavigate,
  user,
  authReady,
  onSignIn,
  onSignOut,
  signingIn,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/8 bg-[#0B0D10]/95 px-3 sm:gap-8 sm:px-6 backdrop-blur-md">
      {/* Zone 1: Single-element Brand Wordmark */}
      <button
        type="button"
        onClick={() => onNavigate('studio')}
        className="font-display text-base sm:text-lg font-bold tracking-tight text-white transition-opacity hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
      >
        Clack!
      </button>

      {/* Zone 2: Clean single-line text navigation */}
      <nav aria-label="주 내비게이션" className="flex items-center gap-3.5 sm:gap-6">
        {NAV_ITEMS.map((item) => {
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`relative py-4 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'text-white' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              {item.label}
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#38BDF8]" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single Primary Account Action */}
      <div className="relative flex items-center shrink-0" ref={menuRef}>
        {!authReady ? (
          <div className="h-8 w-24 rounded-md bg-white/5 animate-pulse" />
        ) : user ? (
          <>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex items-center gap-2 rounded-md border border-white/10 bg-[#161B23] px-3 py-1.5 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-white/20 hover:bg-[#1C222C] whitespace-nowrap shrink-0 cursor-pointer"
              aria-expanded={menuOpen}
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName ?? '프로필'}
                  referrerPolicy="no-referrer"
                  className="h-5 w-5 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#38BDF8]/20 text-[11px] font-semibold text-[#38BDF8]">
                  {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="max-w-[110px] truncate hidden sm:inline">
                {user.displayName || user.email?.split('@')[0]}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#9CA3AF]" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-11 z-40 w-56 rounded-lg border border-white/10 bg-[#161B23] p-1.5 shadow-xl">
                <div className="border-b border-white/8 px-3 py-2">
                  <p className="truncate text-xs font-medium text-white">
                    {user.displayName || '사용자'}
                  </p>
                  <p className="truncate text-[11px] text-[#9CA3AF]">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-[#E5E7EB] transition-colors hover:bg-white/6 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5 text-[#9CA3AF]" />
                  로그아웃
                </button>
              </div>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="rounded-md bg-[#38BDF8] px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-semibold text-[#0B0D10] transition-colors hover:bg-[#7DD3FC] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? '연결 중…' : '로그인'}
          </button>
        )}
      </div>
    </header>
  );
}
