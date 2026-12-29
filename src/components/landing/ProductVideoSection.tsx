'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Play, RotateCcw, Volume2 } from 'lucide-react';
import { VIDEO_SECTION_CONTENT } from '@/lib/landing-content';

export function ProductVideoSection() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasStarted, setHasStarted] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const playFrom = (seconds?: number) => {
    const video = videoRef.current;
    if (!video) return;
    if (typeof seconds === 'number') {
      video.currentTime = seconds;
      setCurrentTime(seconds);
    } else if (video.ended) {
      video.currentTime = 0;
      setCurrentTime(0);
    }
    setHasStarted(true);
    setIsEnded(false);
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Trình duyệt có thể giữ trạng thái controls cho người dùng bấm phát thủ công
      });
    }
  };

  // Xác định mốc chương đang phát dựa trên currentTime
  const activeChapterIdx = (() => {
    let idx = 0;
    for (let i = 0; i < VIDEO_SECTION_CONTENT.chapters.length; i++) {
      if (currentTime >= VIDEO_SECTION_CONTENT.chapters[i].seconds - 0.15) {
        idx = i;
      }
    }
    return idx;
  })();

  return (
    <section
      id={VIDEO_SECTION_CONTENT.id}
      aria-labelledby="video-section-heading"
      className="relative border-b border-line bg-paper py-16 sm:py-20 lg:py-24 scroll-mt-20"
    >
      <div className="landing-container">
        {/* Phần tiêu đề đồng bộ hệ chữ Sổ cái số */}
        <div className="mx-auto max-w-[66ch] text-center">
          <div className="inline-flex items-center gap-2.5">
            <span aria-hidden="true" className="h-[2px] w-6 bg-ledger" />
            <p className="landing-eyebrow text-ledger">
              {VIDEO_SECTION_CONTENT.eyebrow}
            </p>
            <span aria-hidden="true" className="h-[2px] w-6 bg-ledger" />
          </div>

          <h2
            id="video-section-heading"
            className="landing-h2 mt-4 text-ink"
          >
            {VIDEO_SECTION_CONTENT.title}
          </h2>

          <p className="landing-lead mt-4 text-muted">
            {VIDEO_SECTION_CONTENT.lead}
          </p>
        </div>

        {/* Khung trình phát 16:9 sạch, đồng bộ viền và bo góc của landing page */}
        <div className="mx-auto mt-10 max-w-5xl">
          <div className="relative overflow-hidden rounded-[16px] border border-line bg-ink shadow-[0_28px_64px_-22px_rgba(20,33,28,0.28)]">
            <div className="relative aspect-video w-full">
              <video
                ref={videoRef}
                className="h-full w-full object-cover"
                poster={VIDEO_SECTION_CONTENT.posterSrc}
                controls={hasStarted}
                playsInline
                preload="metadata"
                onPlay={() => {
                  setHasStarted(true);
                  setIsEnded(false);
                }}
                onTimeUpdate={(e) => {
                  setCurrentTime(e.currentTarget.currentTime);
                }}
                onEnded={() => {
                  setIsEnded(true);
                }}
              >
                <source src={VIDEO_SECTION_CONTENT.videoSrc} type="video/mp4" />
                Trình duyệt của bạn không hỗ trợ phát video HTML5. Bạn có thể{' '}
                <a href={VIDEO_SECTION_CONTENT.videoSrc} download>
                  tải video giới thiệu tại đây
                </a>
                .
              </video>

              {/* Lớp phủ nút Play khi chưa bắt đầu phát */}
              {!hasStarted && (
                <button
                  type="button"
                  onClick={() => playFrom(0)}
                  aria-label={VIDEO_SECTION_CONTENT.playButtonLabel}
                  className="group absolute inset-0 flex flex-col items-center justify-center bg-[#14211C]/22 transition-colors duration-200 hover:bg-[#14211C]/30 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-surface"
                >
                  <span className="relative flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full bg-ledger text-surface shadow-[0_18px_40px_-8px_rgba(15,92,69,0.65)] transition-transform duration-200 group-hover:scale-105">
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full border-2 border-surface/40 scale-110 transition-transform duration-300 group-hover:scale-125"
                    />
                    <Play className="h-8 w-8 sm:h-9 sm:w-9 translate-x-0.5 fill-current" />
                  </span>

                  <span className="mt-5 inline-flex items-center gap-2 rounded-full border border-surface/25 bg-[#14211C]/82 px-4 py-1.5 text-[13px] font-medium text-surface backdrop-blur-sm">
                    <Volume2 className="h-3.5 w-3.5 text-[#6EE7B7]" aria-hidden="true" />
                    <span>Bấm để xem · {VIDEO_SECTION_CONTENT.durationLabel} (có âm thanh)</span>
                  </span>
                </button>
              )}

              {/* Thanh gợi ý hành động nhẹ khi video phát xong */}
              {isEnded && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#14211C]/72 px-6 text-center backdrop-blur-[2px]">
                  <p className="text-[18px] sm:text-[22px] font-semibold text-surface">
                    Sẵn sàng soát sổ hoá đơn của bạn chưa?
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Link
                      href={VIDEO_SECTION_CONTENT.ctaHref}
                      className="landing-btn-text inline-flex h-11 items-center gap-2 rounded-[8px] bg-ledger px-5 text-surface transition-colors hover:bg-[#0B4936]"
                    >
                      <span>{VIDEO_SECTION_CONTENT.ctaLabel}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => playFrom(0)}
                      className="landing-btn-text inline-flex h-11 items-center gap-2 rounded-[8px] border border-surface/30 bg-surface/10 px-5 text-surface transition-colors hover:bg-surface/20 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>{VIDEO_SECTION_CONTENT.replayLabel}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 4 mốc chương bấm nhảy trực tiếp tới từng phần trong video */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {VIDEO_SECTION_CONTENT.chapters.map((chapter, idx) => {
              const isActive = hasStarted && !isEnded && activeChapterIdx === idx;
              return (
                <button
                  key={chapter.timeLabel}
                  type="button"
                  onClick={() => playFrom(chapter.seconds)}
                  className={`group flex items-start gap-3 rounded-[10px] border p-3.5 text-left transition-colors duration-150 cursor-pointer ${
                    isActive
                      ? 'border-ledger bg-ledger/[0.06]'
                      : 'border-line bg-surface hover:border-ledger/60'
                  }`}
                >
                  <span
                    className={`mt-0.5 shrink-0 rounded-[6px] px-2 py-0.5 font-mono text-[12px] font-semibold tabular-nums ${
                      isActive
                        ? 'bg-ledger text-surface'
                        : 'bg-paper text-muted group-hover:text-ledger'
                    }`}
                  >
                    {chapter.timeLabel}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold text-ink leading-snug">
                      {chapter.title}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] text-muted leading-snug">
                      {chapter.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
