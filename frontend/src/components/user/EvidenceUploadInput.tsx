'use client';

import { useRef, useState } from 'react';
import {
    Upload,
    Loader2,
    X,
    ExternalLink,
    FileText,
    Image as ImageIcon,
    AlertCircle,
    CheckCircle2,
} from 'lucide-react';
import { API_BASE, getAuthHeaders } from '@/utils/api';

interface EvidenceUploadInputProps {
    id: string;
    value: string;
    onChange: (url: string) => void;
    accent?: 'emerald' | 'rose' | 'violet';
    placeholder?: string;
    helperText?: string;
    compact?: boolean;
    required?: boolean;
}

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ACCEPT_ATTR = 'image/jpeg,image/png,image/webp,image/gif,application/pdf';

const ACCENT_STYLES = {
    emerald: {
        btn: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200',
        ring: 'focus:ring-emerald-500/20 focus:border-emerald-600',
        link: 'text-emerald-700',
    },
    rose: {
        btn: 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200',
        ring: 'focus:ring-rose-500/20 focus:border-rose-600',
        link: 'text-rose-700',
    },
    violet: {
        btn: 'bg-[#EEF4FE] hover:bg-[#E1ECFE] text-[#2563EB] border-[#D2E1FC]',
        ring: 'focus:ring-[#2563EB]/15 focus:border-[#2563EB]',
        link: 'text-[#2563EB]',
    },
};

function isImageUrl(url: string): boolean {
    return /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(url.trim());
}

function isPdfUrl(url: string): boolean {
    return /\.pdf(\?.*)?$/i.test(url.trim());
}

export default function EvidenceUploadInput({
    id,
    value,
    onChange,
    accent = 'emerald',
    placeholder = 'Hoặc dán đường dẫn ảnh / video (https://...)',
    helperText,
    compact = false,
    required = false,
}: EvidenceUploadInputProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

    const style = ACCENT_STYLES[accent];

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        // Reset input value so picking the same file again still triggers onChange
        e.target.value = '';
        if (!file) return;

        setUploadError(null);

        if (file.size > MAX_BYTES) {
            setUploadError('Dung lượng tệp vượt quá 5 MB. Vui lòng chọn ảnh hoặc PDF nhỏ hơn.');
            return;
        }

        const formData = new FormData();
        formData.append('file', file);

        setUploading(true);
        try {
            const res = await fetch(`${API_BASE}/api/portal/uploads`, {
                method: 'POST',
                headers: getAuthHeaders(false),
                body: formData,
            });

            if (res.status === 401) {
                setUploadError('Vui lòng đăng nhập để tải tệp trực tiếp từ máy lên hệ thống.');
                return;
            }

            const data = await res.json().catch(() => null);
            if (!res.ok || !data?.url) {
                setUploadError(data?.error || data?.message || 'Không thể tải tệp lên. Vui lòng thử lại.');
                return;
            }

            const rawUrl = String(data.url);
            const resolvedUrl = rawUrl.startsWith('http')
                ? rawUrl
                : `${API_BASE || (typeof window !== 'undefined' ? window.location.origin : '')}${rawUrl}`;

            setUploadedFileName(data.originalName || file.name);
            onChange(resolvedUrl);
        } catch {
            setUploadError('Không thể kết nối máy chủ khi tải tệp lên.');
        } finally {
            setUploading(false);
        }
    };

    const handleClear = () => {
        onChange('');
        setUploadedFileName(null);
        setUploadError(null);
    };

    const trimmedValue = value.trim();
    const showPreview = Boolean(trimmedValue);
    const showImg = showPreview && isImageUrl(trimmedValue);

    return (
        <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
            <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_ATTR}
                onChange={handleFileChange}
                className="hidden"
                aria-hidden="true"
                tabIndex={-1}
            />

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className={`inline-flex items-center justify-center gap-2 border rounded-xl font-semibold transition-colors cursor-pointer disabled:opacity-60 shrink-0 ${style.btn} ${
                        compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
                    }`}
                >
                    {uploading ? (
                        <>
                            <Loader2 size={15} className="animate-spin" />
                            <span>Đang tải lên...</span>
                        </>
                    ) : (
                        <>
                            <Upload size={15} />
                            <span>Tải ảnh / PDF từ máy</span>
                        </>
                    )}
                </button>

                <div className="relative flex-1 min-w-0">
                    <input
                        id={id}
                        type="text"
                        required={required}
                        value={value}
                        onChange={(e) => {
                            onChange(e.target.value);
                            setUploadedFileName(null);
                            if (uploadError) setUploadError(null);
                        }}
                        placeholder={placeholder}
                        className={`w-full bg-[#FCFCFD] border border-[#EAECEF] rounded-xl text-[#0F1115] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 transition-colors ${style.ring} ${
                            compact ? 'px-3 py-2 text-xs sm:text-sm' : 'px-3.5 py-2.5 text-sm'
                        } ${trimmedValue ? 'pr-9' : ''}`}
                    />
                    {trimmedValue && (
                        <button
                            type="button"
                            onClick={handleClear}
                            aria-label="Xóa tệp đính kèm"
                            title="Xóa tệp đính kèm"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>
            </div>

            {uploadError && (
                <p role="alert" className="text-xs text-rose-600 flex items-center gap-1.5">
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{uploadError}</span>
                </p>
            )}

            {showPreview && (
                <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#FCFCFD] border border-[#EAECEF]">
                    <div className="flex items-center gap-3 min-w-0">
                        {showImg ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={trimmedValue}
                                alt="Xem trước ảnh bằng chứng"
                                className="w-11 h-11 rounded-lg object-cover border border-[#EAECEF] bg-white shrink-0"
                            />
                        ) : (
                            <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                                {isPdfUrl(trimmedValue) ? <FileText size={18} /> : <ImageIcon size={18} />}
                            </div>
                        )}
                        <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0F1115] flex items-center gap-1.5 truncate">
                                {uploadedFileName && (
                                    <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                                )}
                                <span className="truncate">
                                    {uploadedFileName || (showImg ? 'Ảnh bằng chứng đính kèm' : 'Tệp / liên kết đính kèm')}
                                </span>
                            </p>
                            <a
                                href={trimmedValue}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`inline-flex items-center gap-1 text-[11px] font-medium hover:underline truncate max-w-[260px] ${style.link}`}
                            >
                                <ExternalLink size={11} className="shrink-0" />
                                <span className="truncate">Mở xem tệp</span>
                            </a>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleClear}
                        className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                    >
                        Gỡ bỏ
                    </button>
                </div>
            )}

            {helperText && (
                <p className="text-xs text-slate-500">{helperText}</p>
            )}
        </div>
    );
}
