import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = error.message || '예기치 않은 오류가 발생했습니다.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error && parsed.operationType) {
        message = `데이터베이스 요청 실패 (${parsed.operationType} · ${parsed.path ?? ''}): ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message };
  }

  override componentDidCatch(error: Error) {
    console.error('Unhandled UI Error:', error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0B0D10] p-6 text-[#E5E7EB]">
          <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#161B23] p-6">
            <div className="mb-3 flex items-center gap-2.5 text-red-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h1 className="font-display text-base font-semibold">화면을 불러오지 못했습니다</h1>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-[#9CA3AF] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-4 py-2 text-sm font-medium text-[#0B0D10] transition-colors hover:bg-[#7DD3FC]"
            >
              <RotateCcw className="h-4 w-4" />
              다시 시도
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
