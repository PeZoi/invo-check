'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

export interface DiffChangeRow {
  label: string;
  before: string;
  after: string;
}

interface ConfirmDiffModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  changes: DiffChangeRow[];
  warningBanner?: React.ReactNode;
  confirmLabel?: string;
  confirmVariant?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: (reason: string) => Promise<void> | void;
}

/**
 * Hộp xác nhận lưu thay đổi quản trị: hiển thị rõ Giá trị cũ -> Giá trị mới
 * và ô nhập lý do (không bắt buộc) để ghi vào audit_log.
 */
export function ConfirmDiffModal({
  open,
  onClose,
  title,
  subtitle = 'Mọi thay đổi đều được ghi vĩnh viễn vào nhật ký hệ thống (audit_log).',
  changes,
  warningBanner,
  confirmLabel = 'Xác nhận áp dụng',
  confirmVariant = 'primary',
  loading = false,
  onConfirm,
}: ConfirmDiffModalProps) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConfirm(reason.trim());
  };

  return (
    <Modal
      open={open}
      onClose={loading ? () => undefined : onClose}
      title={title}
      subtitle={subtitle}
      maxWidthClass="max-w-[580px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {warningBanner && (
          <div className="rounded-[10px] border border-amber-border bg-amber-soft/75 p-3.5 text-[13px] text-ink flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber shrink-0 mt-0.5" strokeWidth={2} />
            <div className="leading-relaxed">{warningBanner}</div>
          </div>
        )}

        {changes.length > 0 && (
          <div className="rounded-[10px] border border-line overflow-hidden">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="bg-paper border-b border-line text-[11px] uppercase text-muted">
                  <th className="py-2 px-3 font-semibold">Mục thay đổi</th>
                  <th className="py-2 px-3 font-semibold">Cũ → Mới</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {changes.map((c) => (
                  <tr key={c.label}>
                    <td className="py-2.5 px-3 font-medium text-ink align-top">
                      {c.label}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[12px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-muted line-through">{c.before}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-muted shrink-0" />
                        <span className="font-semibold text-ledger">{c.after}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="audit-reason-input"
            className="block text-[13px] font-semibold text-ink"
          >
            Lý do thay đổi{' '}
            <span className="font-normal text-muted">(không bắt buộc)</span>
          </label>
          <textarea
            id="audit-reason-input"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Không bắt buộc — ví dụ: Điều chỉnh hạn mức thử nghiệm quý 1 theo ticket #..."
            className="w-full rounded-[8px] border border-line-strong bg-surface p-3 text-[13px] text-ink focus:border-ledger focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
          <Button variant="secondary" size="md" disabled={loading} onClick={onClose}>
            Huỷ
          </Button>
          <Button
            type="submit"
            variant={confirmVariant}
            size="md"
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang lưu...</span>
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
