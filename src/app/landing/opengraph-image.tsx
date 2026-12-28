import { ImageResponse } from 'next/og';

export const alt = 'InvoCheck — Sổ hoá đơn & đối chiếu kế toán cuối tháng';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

interface LoadedFont {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 500 | 600;
  style: 'normal' | 'italic';
}

/**
 * Tải font TTF có hỗ trợ dấu tiếng Việt từ Google Fonts cho Satori/ImageResponse.
 * Nếu không tải được (ví dụ build offline), trả về null để bỏ qua an toàn.
 */
async function loadGoogleFontTtf(
  familyQuery: string,
  text: string
): Promise<ArrayBuffer | null> {
  try {
    const url = `https://fonts.googleapis.com/css2?family=${familyQuery}&text=${encodeURIComponent(text)}`;
    const cssResponse = await fetch(url, {
      headers: {
        // User-Agent cũ để Google Fonts trả trực tiếp file .ttf (tương thích hoàn toàn với next/og)
        'User-Agent':
          'Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1',
      },
    });
    if (!cssResponse.ok) return null;

    const css = await cssResponse.text();
    const match = css.match(/src:\s*url\(([^)]+)\)\s*format\('truetype'\)/);
    if (!match?.[1]) return null;

    const fontResponse = await fetch(match[1]);
    if (!fontResponse.ok) return null;
    return await fontResponse.arrayBuffer();
  } catch {
    return null;
  }
}

const OG_TEXT_SAMPLES = {
  display: 'InvoCheck Cuối tháng, khớp từng đồng.',
  sans: 'Tải hoá đơn PDF và file Excel của kế toán. Phát hiện hoá đơn thiếu, nhầm người hay lệch tiền. Lưu ngay trong trình duyệt.',
  mono: 'SỔ HOÁ ĐƠN & ĐỐI CHIẾU BẢNG ĐỐI CHIẾU THÁNG SỐ LIỆU MINH HOẠ HD-001 (An) HD-002 (Bình) HD-003 (Lan) HD-004 (Hà) 12.500.000đ 8.200.000đ 5.400.000đ 3.750.000đ Khớp Lệch 180.000đ LỆCH 180.000đ Nhầm người Thiếu Tổng Chênh 3.930.000đ invo-check.vercel.app',
};

const MINI_ROWS = [
  {
    code: 'HD-001 (An)',
    amount: '12.500.000đ',
    badge: 'Khớp',
    badgeBg: '#E2EFE8',
    badgeColor: '#0F5C45',
    rowBg: '#FFFDF8',
  },
  {
    code: 'HD-002 (Bình)',
    amount: '8.200.000đ',
    badge: 'Lệch 180.000đ',
    badgeBg: '#FBEFD5',
    badgeColor: '#8A5700',
    rowBg: '#FDF6E6',
  },
  {
    code: 'HD-003 (Lan)',
    amount: '5.400.000đ',
    badge: 'Nhầm người',
    badgeBg: '#FBEFD5',
    badgeColor: '#8A5700',
    rowBg: '#FEF8EC',
  },
  {
    code: 'HD-004 (Hà)',
    amount: '3.750.000đ',
    badge: 'Thiếu',
    badgeBg: '#FBEAE7',
    badgeColor: '#B5341F',
    rowBg: '#FDF2F0',
  },
] as const;

export default async function Image() {
  const [frauncesNormal, frauncesItalic, beVietnamRegular, ibmMonoMedium] =
    await Promise.all([
      loadGoogleFontTtf('Fraunces:opsz,wght@9..144,600', OG_TEXT_SAMPLES.display),
      loadGoogleFontTtf(
        'Fraunces:ital,opsz,wght@1,9..144,600',
        OG_TEXT_SAMPLES.display
      ),
      loadGoogleFontTtf('Be+Vietnam+Pro:wght@400', OG_TEXT_SAMPLES.sans),
      loadGoogleFontTtf('IBM+Plex+Mono:wght@500', OG_TEXT_SAMPLES.mono),
    ]);

  const fonts: LoadedFont[] = [];
  if (frauncesNormal) {
    fonts.push({
      name: 'Fraunces',
      data: frauncesNormal,
      weight: 600,
      style: 'normal',
    });
  }
  if (frauncesItalic) {
    fonts.push({
      name: 'Fraunces',
      data: frauncesItalic,
      weight: 600,
      style: 'italic',
    });
  }
  if (beVietnamRegular) {
    fonts.push({
      name: 'Be Vietnam Pro',
      data: beVietnamRegular,
      weight: 400,
      style: 'normal',
    });
  }
  if (ibmMonoMedium) {
    fonts.push({
      name: 'IBM Plex Mono',
      data: ibmMonoMedium,
      weight: 500,
      style: 'normal',
    });
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          position: 'relative',
          backgroundColor: '#F6F4EE',
          color: '#14211C',
          padding: '54px 64px',
          fontFamily: 'Be Vietnam Pro, sans-serif',
          overflow: 'hidden',
        }}
      >
        {/* Đường lề đỏ dọc kiểu sổ kế toán giấy */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 34,
            width: 2,
            backgroundColor: 'rgba(181, 52, 31, 0.24)',
          }}
        />

        {/* Dải kẻ mảnh đầu trang */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 8,
            backgroundColor: '#0F5C45',
          }}
        />

        {/* Bố cục 2 cột trái / phải */}
        <div
          style={{
            display: 'flex',
            width: '100%',
            height: '100%',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 44,
          }}
        >
          {/* Cột trái: Thương hiệu + Tiêu đề chính */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              width: 540,
              height: '100%',
              justifyContent: 'space-between',
            }}
          >
            {/* Logo */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <svg
                width="38"
                height="38"
                viewBox="0 0 28 28"
                fill="none"
              >
                <rect
                  x="3.5"
                  y="2.5"
                  width="21"
                  height="23"
                  rx="4"
                  fill="#FFFDF8"
                  stroke="#14211C"
                  strokeWidth="1.6"
                />
                <line
                  x1="8"
                  y1="8.5"
                  x2="16.5"
                  y2="8.5"
                  stroke="#DCD8CC"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <path
                  d="M9.5 18.2L12.8 21.3L19.8 14.2"
                  stroke="#0F5C45"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span
                style={{
                  fontFamily: 'Fraunces, serif',
                  fontSize: 30,
                  fontWeight: 600,
                  letterSpacing: '-0.02em',
                  color: '#14211C',
                }}
              >
                InvoCheck
              </span>
            </div>

            {/* Eyebrow + Headline + Subtitle */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 28,
                    height: 3,
                    backgroundColor: '#0F5C45',
                  }}
                />
                <span
                  style={{
                    fontFamily: 'IBM Plex Mono, monospace',
                    fontSize: 15,
                    fontWeight: 500,
                    letterSpacing: '0.12em',
                    color: '#0F5C45',
                  }}
                >
                  SỔ HOÁ ĐƠN &amp; ĐỐI CHIẾU
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  fontFamily: 'Fraunces, serif',
                  fontSize: 68,
                  fontWeight: 600,
                  lineHeight: 1.12,
                  letterSpacing: '-0.02em',
                  color: '#14211C',
                }}
              >
                <span>Cuối tháng,</span>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignSelf: 'flex-start',
                  }}
                >
                  <span style={{ fontStyle: 'italic' }}>khớp từng đồng.</span>
                  <div
                    style={{
                      width: '100%',
                      height: 4,
                      backgroundColor: '#0F5C45',
                      borderRadius: 2,
                      marginTop: 4,
                    }}
                  />
                </div>
              </div>

              <span
                style={{
                  fontSize: 22,
                  lineHeight: 1.55,
                  color: '#55625B',
                  maxWidth: 500,
                }}
              >
                Tải hoá đơn PDF và file Excel của kế toán. Phát hiện hoá đơn
                thiếu, nhầm người hay lệch tiền.
              </span>
            </div>

            {/* Chân trái */}
            <span
              style={{
                fontFamily: 'IBM Plex Mono, monospace',
                fontSize: 15,
                fontWeight: 500,
                color: '#55625B',
              }}
            >
              invo-check.vercel.app
            </span>
          </div>

          {/* Cột phải: Thẻ bảng đối chiếu sổ cái + Con dấu đỏ */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              position: 'relative',
              width: 492,
              backgroundColor: '#FFFDF8',
              borderRadius: 20,
              border: '1.5px solid #DCD8CC',
              boxShadow: '0 24px 48px -20px rgba(20, 33, 28, 0.2)',
              overflow: 'hidden',
            }}
          >
            {/* Header card */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 22px',
                backgroundColor: '#F6F4EE',
                borderBottom: '1px solid #DCD8CC',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 99,
                    backgroundColor: '#B5341F',
                  }}
                />
                <span
                  style={{
                    fontFamily: 'IBM Plex Mono, monospace',
                    fontSize: 13,
                    fontWeight: 500,
                    letterSpacing: '0.08em',
                    color: '#14211C',
                  }}
                >
                  BẢNG ĐỐI CHIẾU THÁNG
                </span>
              </div>
              <span
                style={{
                  fontFamily: 'IBM Plex Mono, monospace',
                  fontSize: 12,
                  color: '#55625B',
                  padding: '4px 10px',
                  borderRadius: 6,
                  backgroundColor: '#FFFDF8',
                  border: '1px solid #DCD8CC',
                }}
              >
                SỐ LIỆU MINH HOẠ
              </span>
            </div>

            {/* 4 dòng dữ liệu mẫu */}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {MINI_ROWS.map((row) => (
                <div
                  key={row.code}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '18px 22px',
                    backgroundColor: row.rowBg,
                    borderBottom: '1px solid #DCD8CC',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span
                      style={{
                        fontFamily: 'IBM Plex Mono, monospace',
                        fontSize: 16,
                        fontWeight: 500,
                        color: '#14211C',
                      }}
                    >
                      {row.code}
                    </span>
                    <span
                      style={{
                        fontFamily: 'IBM Plex Mono, monospace',
                        fontSize: 14,
                        color: '#55625B',
                      }}
                    >
                      {row.amount}
                    </span>
                  </div>

                  <span
                    style={{
                      fontFamily: 'IBM Plex Mono, monospace',
                      fontSize: 14,
                      fontWeight: 500,
                      padding: '6px 12px',
                      borderRadius: 8,
                      backgroundColor: row.badgeBg,
                      color: row.badgeColor,
                    }}
                  >
                    {row.badge}
                  </span>
                </div>
              ))}
            </div>

            {/* Dòng tổng */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '18px 22px',
                backgroundColor: '#F6F4EE',
              }}
            >
              <span
                style={{
                  fontFamily: 'IBM Plex Mono, monospace',
                  fontSize: 15,
                  fontWeight: 500,
                  color: '#14211C',
                }}
              >
                Tổng: 29.850.000đ
              </span>
              <span
                style={{
                  fontFamily: 'IBM Plex Mono, monospace',
                  fontSize: 16,
                  fontWeight: 500,
                  color: '#B5341F',
                }}
              >
                Chênh 3.930.000đ
              </span>
            </div>

            {/* Con dấu đỏ đóng chéo */}
            <div
              style={{
                position: 'absolute',
                right: 26,
                top: 148,
                display: 'flex',
                padding: '6px 14px',
                borderRadius: 8,
                border: '2.5px solid #B5341F',
                backgroundColor: 'rgba(255, 253, 248, 0.94)',
                transform: 'rotate(-8deg)',
              }}
            >
              <span
                style={{
                  fontFamily: 'IBM Plex Mono, monospace',
                  fontSize: 15,
                  fontWeight: 500,
                  letterSpacing: '0.1em',
                  color: '#B5341F',
                }}
              >
                LỆCH 180.000đ
              </span>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts,
    }
  );
}
