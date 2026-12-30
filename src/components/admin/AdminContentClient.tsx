'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Eye,
  FileEdit,
  Megaphone,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import {
  adminPublishCmsDocumentAction,
  adminSaveCmsDraftAction,
  adminUpdateSettingsAction,
} from '@/lib/admin/phase2-actions';
import type { AdminCmsDocumentRow, CmsSlug } from '@/lib/admin/types';
import type {
  PlanChangeNoticeConfig,
  TopAnnouncementConfig,
} from '@/lib/config/types';
import { TopAnnouncementBanner } from '@/components/layout/TopAnnouncementBanner';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { UnsavedChangesBar } from './UnsavedChangesBar';
import { ConfirmDiffModal, type DiffChangeRow } from './ConfirmDiffModal';
import { AppliedStamp } from './AppliedStamp';
import { formatDateTimeDisplay } from '@/lib/utils/format';

interface AdminContentClientProps {
  initialDocuments: AdminCmsDocumentRow[];
  initialAnnouncement: TopAnnouncementConfig;
  initialPlanNotice: PlanChangeNoticeConfig;
}

const SLUG_META: Record<CmsSlug, { label: string; route: string; defaultTitle: string }> = {
  faq: { label: 'Câu hỏi thường gặp (FAQ)', route: '/#cau-hoi', defaultTitle: 'Câu hỏi thường gặp' },
  terms: { label: 'Điều khoản sử dụng', route: '/terms', defaultTitle: 'Điều khoản sử dụng' },
  privacy: { label: 'Chính sách dữ liệu', route: '/privacy', defaultTitle: 'Chính sách dữ liệu' },
  security: { label: 'Bảo mật hệ thống', route: '/security', defaultTitle: 'Bảo mật hệ thống' },
};

export function AdminContentClient({
  initialDocuments,
  initialAnnouncement,
  initialPlanNotice,
}: AdminContentClientProps) {
  const router = useRouter();

  // 1. Banner thông báo đầu trang & báo trước thay đổi gói
  const [announcement, setAnnouncement] =
    useState<TopAnnouncementConfig>(initialAnnouncement);
  const [planNotice, setPlanNotice] =
    useState<PlanChangeNoticeConfig>(initialPlanNotice);

  // 2. Tài liệu CMS
  const [activeSlug, setActiveSlug] = useState<CmsSlug>('faq');
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit');

  const currentDraft = useMemo(
    () =>
      initialDocuments.find((d) => d.slug === activeSlug && d.status === 'draft') ??
      null,
    [initialDocuments, activeSlug]
  );
  const currentPublished = useMemo(
    () =>
      initialDocuments.find((d) => d.slug === activeSlug && d.status === 'published') ??
      null,
    [initialDocuments, activeSlug]
  );

  const [docVersion, setDocVersion] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docBody, setDocBody] = useState('');
  const [faqItems, setFaqItems] = useState<Array<{ question: string; answer: string }>>([]);

  useEffect(() => {
    const seed = currentDraft ?? currentPublished;
    const todayVersion = new Date().toISOString().slice(0, 10);
    setDocVersion(seed?.version || todayVersion);
    setDocTitle(seed?.title || SLUG_META[activeSlug].defaultTitle);
    setDocBody(seed?.content?.body || '');
    setFaqItems(
      Array.isArray(seed?.content?.items) && seed.content.items.length > 0
        ? seed.content.items
        : [{ question: '', answer: '' }]
    );
    setEditorMode('edit');
  }, [activeSlug, currentDraft, currentPublished]);

  const [confirmMode, setConfirmMode] = useState<
    | null
    | { kind: 'banners' }
    | { kind: 'save_draft' }
    | { kind: 'publish'; docId: string; version: string }
  >(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stampKey, setStampKey] = useState(0);

  const bannerDiffs = useMemo<DiffChangeRow[]>(() => {
    const diffs: DiffChangeRow[] = [];
    if (JSON.stringify(announcement) !== JSON.stringify(initialAnnouncement)) {
      diffs.push({
        label: 'Thông báo đầu trang',
        before: initialAnnouncement.enabled
          ? `Bật: "${initialAnnouncement.text}"`
          : 'Tắt',
        after: announcement.enabled ? `Bật: "${announcement.text}"` : 'Tắt',
      });
    }
    if (JSON.stringify(planNotice) !== JSON.stringify(initialPlanNotice)) {
      diffs.push({
        label: 'Báo trước thay đổi gói Pro',
        before: initialPlanNotice.enabled
          ? `Bật: "${initialPlanNotice.title}"`
          : 'Tắt',
        after: planNotice.enabled ? `Bật: "${planNotice.title}"` : 'Tắt',
      });
    }
    return diffs;
  }, [announcement, initialAnnouncement, planNotice, initialPlanNotice]);

  const handleConfirm = async (reason: string) => {
    if (!confirmMode) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      if (confirmMode.kind === 'banners') {
        const res = await adminUpdateSettingsAction({
          entries: {
            top_announcement: announcement,
            plan_change_notice: {
              enabled: planNotice.enabled,
              title: planNotice.title,
              body: planNotice.body,
              effective_at: planNotice.effectiveAt || null,
            },
          },
          reason,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
      } else if (confirmMode.kind === 'save_draft') {
        const content =
          activeSlug === 'faq'
            ? {
                items: faqItems.filter(
                  (it) => it.question.trim() && it.answer.trim()
                ),
              }
            : { body: docBody };
        const res = await adminSaveCmsDraftAction({
          slug: activeSlug,
          version: docVersion.trim() || new Date().toISOString().slice(0, 10),
          title: docTitle.trim() || SLUG_META[activeSlug].defaultTitle,
          content,
          reason,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
      } else {
        const res = await adminPublishCmsDocumentAction({
          docId: confirmMode.docId,
          reason,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
      }
      setConfirmMode(null);
      setStampKey((k) => k + 1);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      <AppliedStamp stampKey={stampKey} onDone={() => setStampKey(0)} />

      <div>
        <h1 className="app-page-title">Nội dung &amp; Thông báo</h1>
        <p className="app-subtext mt-1">
          Chỉnh sửa thông báo đầu trang, báo trước thay đổi gói và soạn bản nháp / xem trước /
          công bố phiên bản mới cho FAQ, Điều khoản, Chính sách.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-[10px] border border-stamp-border bg-stamp-soft px-4 py-3 text-[13px] text-stamp">
          {errorMsg}
        </div>
      )}

      {/* 1. Thông báo đầu trang & Báo trước thay đổi gói */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader
            title="Thông báo đầu trang (Banner)"
            description="Hiển thị trên đầu trang chủ, bảng giá và trong /app."
          />
          <CardContent className="space-y-4">
            <label className="inline-flex items-center gap-2 text-[13px] font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={announcement.enabled}
                onChange={(e) =>
                  setAnnouncement((p) => ({ ...p, enabled: e.target.checked }))
                }
                className="w-4 h-4 accent-ledger"
              />
              Bật thông báo đầu trang
            </label>

            <div>
              <label className="block text-[12px] font-semibold text-muted mb-1">
                Nội dung thông báo
              </label>
              <input
                type="text"
                value={announcement.text}
                onChange={(e) =>
                  setAnnouncement((p) => ({ ...p, text: e.target.value }))
                }
                placeholder="Ví dụ: Ra mắt gói Pro năm tiết kiệm 2 tháng..."
                className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface text-[13px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-semibold text-muted mb-1">
                  Đường dẫn (tuỳ chọn)
                </label>
                <input
                  type="text"
                  value={announcement.href}
                  onChange={(e) =>
                    setAnnouncement((p) => ({ ...p, href: e.target.value }))
                  }
                  placeholder="/pricing"
                  className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[12px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-muted mb-1">
                  Màu sắc
                </label>
                <Select
                  size="sm"
                  value={announcement.tone}
                  ariaLabel="Chọn màu sắc thông báo"
                  triggerClassName="h-9 sm:h-9"
                  onChange={(val) =>
                    setAnnouncement((p) => ({
                      ...p,
                      tone: val as TopAnnouncementConfig['tone'],
                    }))
                  }
                  options={[
                    { value: 'info', label: 'Mực sâu (Mặc định)' },
                    { value: 'success', label: 'Xanh sổ cái (Khuyến mại)' },
                    { value: 'warning', label: 'Vàng hổ phách (Lưu ý)' },
                  ]}
                />
              </div>
            </div>

            {/* Xem trước banner trực tiếp */}
            <div className="pt-2 border-t border-line space-y-1.5">
              <div className="text-[11px] font-mono uppercase text-muted">
                Xem trước trực tiếp
              </div>
              <div className="rounded-[8px] border border-line overflow-hidden">
                {announcement.enabled && announcement.text.trim() ? (
                  <TopAnnouncementBanner announcement={announcement} />
                ) : (
                  <div className="px-3 py-2 text-[12px] text-muted bg-paper flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5" />
                    Banner đang tắt hoặc chưa có nội dung.
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Báo trước thay đổi gói trong app"
            description="Bắt buộc bật khi có thay đổi bất lợi về hạn mức/tính năng; người đang Pro vẫn giữ quyền đã mua đến hết kỳ."
          />
          <CardContent className="space-y-4">
            <label className="inline-flex items-center gap-2 text-[13px] font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={planNotice.enabled}
                onChange={(e) =>
                  setPlanNotice((p) => ({ ...p, enabled: e.target.checked }))
                }
                className="w-4 h-4 accent-ledger"
              />
              Hiển thị thông báo trong ứng dụng (/app)
            </label>

            <div>
              <label className="block text-[12px] font-semibold text-muted mb-1">
                Tiêu đề thông báo
              </label>
              <input
                type="text"
                value={planNotice.title}
                onChange={(e) =>
                  setPlanNotice((p) => ({ ...p, title: e.target.value }))
                }
                placeholder="Ví dụ: Điều chỉnh hạn mức gói Free từ ngày 01/02/2027"
                className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-muted mb-1">
                Nội dung chi tiết
              </label>
              <textarea
                rows={3}
                value={planNotice.body}
                onChange={(e) =>
                  setPlanNotice((p) => ({ ...p, body: e.target.value }))
                }
                placeholder="Giải thích rõ thay đổi và quyền lợi được bảo toàn..."
                className="w-full rounded-[8px] border border-line bg-surface p-2.5 text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-muted mb-1">
                Ngày áp dụng (tuỳ chọn)
              </label>
              <input
                type="date"
                value={planNotice.effectiveAt ? planNotice.effectiveAt.slice(0, 10) : ''}
                onChange={(e) =>
                  setPlanNotice((p) => ({
                    ...p,
                    effectiveAt: e.target.value || null,
                  }))
                }
                className="h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 2. Tài liệu công khai: FAQ, Điều khoản, Chính sách, Bảo mật */}
      <Card>
        <CardHeader
          title="Tài liệu công khai (Bản nháp → Xem trước → Công bố)"
          description="Khi công bố bản mới cho Điều khoản hoặc Chính sách dữ liệu, hệ thống tự tăng phiên bản để nhắc người dùng xác nhận lại."
          actions={
            <div className="inline-flex rounded-[8px] border border-line bg-paper p-0.5 text-[12px]">
              <button
                type="button"
                onClick={() => setEditorMode('edit')}
                className={
                  editorMode === 'edit'
                    ? 'px-3 py-1 rounded-[6px] bg-ink text-[#FFFDF8] font-semibold cursor-pointer inline-flex items-center gap-1'
                    : 'px-3 py-1 rounded-[6px] text-muted hover:text-ink font-medium cursor-pointer inline-flex items-center gap-1'
                }
              >
                <FileEdit className="w-3.5 h-3.5" />
                Soạn bản nháp
              </button>
              <button
                type="button"
                onClick={() => setEditorMode('preview')}
                className={
                  editorMode === 'preview'
                    ? 'px-3 py-1 rounded-[6px] bg-ink text-[#FFFDF8] font-semibold cursor-pointer inline-flex items-center gap-1'
                    : 'px-3 py-1 rounded-[6px] text-muted hover:text-ink font-medium cursor-pointer inline-flex items-center gap-1'
                }
              >
                <Eye className="w-3.5 h-3.5" />
                Xem trước
              </button>
            </div>
          }
        />
        <CardContent className="space-y-5">
          {/* Tabs chọn tài liệu */}
          <div className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
            {(['faq', 'terms', 'privacy', 'security'] as CmsSlug[]).map((slug) => {
              const active = activeSlug === slug;
              const hasDraft = initialDocuments.some(
                (d) => d.slug === slug && d.status === 'draft'
              );
              const hasPub = initialDocuments.some(
                (d) => d.slug === slug && d.status === 'published'
              );
              return (
                <button
                  key={slug}
                  type="button"
                  onClick={() => setActiveSlug(slug)}
                  className={
                    active
                      ? 'h-9 px-3.5 rounded-[8px] bg-sidebar-bg text-sidebar-fg text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer'
                      : 'h-9 px-3.5 rounded-[8px] border border-line bg-paper text-ink hover:border-ink/40 text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer'
                  }
                >
                  <span>{SLUG_META[slug].label}</span>
                  {hasDraft && <Badge tone="warning">Nháp</Badge>}
                  {!hasDraft && hasPub && <Badge tone="success">Đã công bố</Badge>}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
            <div>
              Đường dẫn công khai:{' '}
              <a
                href={SLUG_META[activeSlug].route}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono font-semibold text-ledger underline"
              >
                {SLUG_META[activeSlug].route}
              </a>
            </div>
            <div className="flex items-center gap-3 font-mono">
              <span>
                Đang công bố:{' '}
                <strong className="text-ink">
                  {currentPublished ? currentPublished.version : 'Bản mặc định trong code'}
                </strong>
              </span>
              {currentDraft && (
                <span>
                  Nháp lưu lúc {formatDateTimeDisplay(currentDraft.updatedAt)}
                </span>
              )}
            </div>
          </div>

          {editorMode === 'edit' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Mã phiên bản
                  </label>
                  <input
                    type="text"
                    value={docVersion}
                    onChange={(e) => setDocVersion(e.target.value)}
                    placeholder="2026-12-30"
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Tiêu đề tài liệu
                  </label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface text-[13px]"
                  />
                </div>
              </div>

              {activeSlug === 'faq' ? (
                <div className="space-y-3">
                  {faqItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-[10px] border border-line bg-paper p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-muted">
                          CÂU HỎI #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setFaqItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-stamp hover:underline text-[12px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Xoá
                        </button>
                      </div>
                      <input
                        type="text"
                        value={item.question}
                        onChange={(e) =>
                          setFaqItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, question: e.target.value } : row
                            )
                          )
                        }
                        placeholder="Nhập câu hỏi..."
                        className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface text-[13px] font-medium"
                      />
                      <textarea
                        rows={2}
                        value={item.answer}
                        onChange={(e) =>
                          setFaqItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, answer: e.target.value } : row
                            )
                          )
                        }
                        placeholder="Nhập câu trả lời rõ ràng, ngắn gọn..."
                        className="w-full rounded-[8px] border border-line bg-surface p-2.5 text-[13px]"
                      />
                    </div>
                  ))}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setFaqItems((prev) => [...prev, { question: '', answer: '' }])
                    }
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm câu hỏi FAQ
                  </Button>
                </div>
              ) : (
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Nội dung tài liệu (văn bản đầy đủ hiển thị tại {SLUG_META[activeSlug].route})
                  </label>
                  <textarea
                    rows={12}
                    value={docBody}
                    onChange={(e) => setDocBody(e.target.value)}
                    placeholder="Soạn nội dung bản nháp mới tại đây..."
                    className="w-full rounded-[8px] border border-line bg-surface p-3 text-[13px] leading-relaxed"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-[12px] border border-line bg-paper p-6 space-y-4">
              <div className="border-b border-line pb-3">
                <span className="font-mono text-[11px] uppercase text-ledger">
                  XEM TRƯỚC · PHIÊN BẢN {docVersion}
                </span>
                <h3 className="font-display text-[24px] font-semibold text-ink mt-1">
                  {docTitle}
                </h3>
              </div>

              {activeSlug === 'faq' ? (
                <div className="divide-y divide-line">
                  {faqItems
                    .filter((i) => i.question.trim() || i.answer.trim())
                    .map((item, idx) => (
                      <div key={idx} className="py-3 space-y-1">
                        <div className="font-semibold text-ink text-[15px]">
                          {idx + 1}. {item.question}
                        </div>
                        <p className="text-[13px] text-muted leading-relaxed">
                          {item.answer}
                        </p>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="whitespace-pre-wrap text-[14px] leading-[1.75] text-ink">
                  {docBody.trim() || '(Bản nháp chưa có nội dung)'}
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setConfirmMode({ kind: 'save_draft' })}
            >
              Lưu bản nháp
            </Button>

            {currentDraft && (
              <Button
                variant="primary"
                size="md"
                onClick={() =>
                  setConfirmMode({
                    kind: 'publish',
                    docId: currentDraft.id,
                    version: currentDraft.version,
                  })
                }
              >
                <Send className="w-4 h-4" />
                Công bố phiên bản {currentDraft.version}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <UnsavedChangesBar
        visible={bannerDiffs.length > 0}
        changeCount={bannerDiffs.length}
        onDiscard={() => {
          setAnnouncement(initialAnnouncement);
          setPlanNotice(initialPlanNotice);
        }}
        onSave={() => setConfirmMode({ kind: 'banners' })}
        saving={saving}
      />

      <ConfirmDiffModal
        open={Boolean(confirmMode)}
        onClose={() => setConfirmMode(null)}
        title={
          confirmMode?.kind === 'banners'
            ? 'Xác nhận cập nhật thông báo hệ thống'
            : confirmMode?.kind === 'save_draft'
              ? `Lưu bản nháp ${SLUG_META[activeSlug].label}`
              : `Công bố phiên bản mới — ${SLUG_META[activeSlug].label}`
        }
        changes={
          confirmMode?.kind === 'banners'
            ? bannerDiffs
            : confirmMode?.kind === 'save_draft'
              ? [
                  {
                    label: 'Tài liệu',
                    before: currentDraft ? `Nháp ${currentDraft.version}` : 'Chưa có nháp',
                    after: `Nháp ${docVersion} (${docTitle})`,
                  },
                ]
              : confirmMode?.kind === 'publish'
                ? [
                    {
                      label: 'Phiên bản công bố',
                      before: currentPublished?.version || 'Bản mặc định',
                      after: confirmMode.version,
                    },
                  ]
                : []
        }
        warningBanner={
          confirmMode?.kind === 'publish' &&
          (activeSlug === 'terms' || activeSlug === 'privacy') ? (
            <span>
              Công bố phiên bản mới sẽ cập nhật <code>current_terms_version</code> sang{' '}
              <strong className="font-mono">{confirmMode.version}</strong> và hiển thị banner
              nhắc người dùng đồng ý phiên bản mới.
            </span>
          ) : undefined
        }
        loading={saving}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
