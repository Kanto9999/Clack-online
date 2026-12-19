import React, { useState } from 'react';
import { MonitorDown, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#161B23] px-2.5 py-1.5 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-[#38BDF8]/50 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
        title="데스크톱 또는 모바일 앱으로 설치"
      >
        <MonitorDown className="h-3.5 w-3.5 text-[#38BDF8]" />
        <span>앱 설치</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-white/10 bg-[#161B23] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Clack! 앱으로 설치하기
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#9CA3AF] hover:bg-white/6 hover:text-white cursor-pointer"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs leading-relaxed text-[#D1D5DB]">
                <li>1. Safari 하단 또는 상단의 <strong className="text-white">공유</strong> 버튼을 누릅니다.</li>
                <li>2. 메뉴를 내려 <strong className="text-white">홈 화면에 추가</strong>를 선택합니다.</li>
                <li>3. 우측 상단 <strong className="text-white">추가</strong>를 누르면 독립 앱처럼 실행됩니다.</li>
              </ol>
            ) : (
              <div className="space-y-3 text-xs leading-relaxed text-[#D1D5DB]">
                <p>
                  먼저 앱을 배포(Publish)한 뒤 별도 브라우저 탭으로 열면 바로 독립 실행형 앱(PWA)으로 설치할 수 있습니다.
                </p>
                <ol className="space-y-2 border-t border-white/8 pt-3">
                  <li>
                    <strong className="text-white">PC (Chrome · Edge)</strong> — 주소창 오른쪽{' '}
                    <strong className="text-white">앱 설치</strong> 아이콘 클릭
                  </li>
                  <li>
                    <strong className="text-white">Android (Chrome)</strong> — 우측 상단 메뉴(⋮) →{' '}
                    <strong className="text-white">홈 화면에 추가 / 앱 설치</strong>
                  </li>
                  <li>
                    <strong className="text-white">iPhone · iPad (Safari)</strong> — 공유 버튼 →{' '}
                    <strong className="text-white">홈 화면에 추가</strong>
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-md bg-[#38BDF8] py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#7DD3FC] cursor-pointer"
            >
              확인
            </button>
          </div>
        </div>
      )}
    </>
  );
}
