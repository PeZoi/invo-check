'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import type { ReconciliationResult } from '@/types/reconciliation';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { buildAccountantSummaryText } from '@/lib/excel/exporter';

interface AccountantMessagePreviewModalProps {
  open: boolean;
  onClose: () => void;
  result: ReconciliationResult;
}

export function AccountantMessagePreviewModal({
  open,
  onClose,
  result,
}: AccountantMessagePreviewModalProps) {
  const [messageText, setMessageText] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMessageText(buildAccountantSummaryText(result));
    setCopied(false);
    setCopyError(null);
  }, [open, result]);

  const handleCopy = async () => {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopyError(
        'Trình duyệt không cho phép sao chép tự động. Bạn có thể bôi đen ô văn bản trên rồi nhấn Ctrl+C.'
      );
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Xem trước nội dung gửi kế toán"
      subtitle="Kiểm tra hoặc chỉnh sửa nhanh trước khi sao chép dán vào Zalo / Email."
      maxWidthClass="max-w-2xl"
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setMessageText(buildAccountantSummaryText(result));
              setCopied(false);
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.85} />
            Đặt lại mẫu gốc
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="md" onClick={onClose}>
              Đóng
            </Button>
            <Button variant="primary" size="md" onClick={handleCopy}>
              {copied ? (
                <>
                  <Check className="w-4 h-4" strokeWidth={2.2} />
                  Đã sao chép
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" strokeWidth={1.85} />
                  Sao chép nội dung
                </>
              )}
            </Button>
          </div>
        </>
      }
    >
      <div className="space-y-3">
        <textarea
          rows={14}
          value={messageText}
          onChange={(e) => {
            setMessageText(e.target.value);
            setCopied(false);
          }}
          aria-label="Nội dung tin nhắn gửi kế toán"
          className="w-full rounded-[10px] border border-line-strong bg-paper p-3.5 font-mono text-[13px] leading-relaxed text-ink focus:bg-surface focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15"
        />
        {copyError && <p className="text-[13px] text-stamp">{copyError}</p>}
      </div>
    </Modal>
  );
}
