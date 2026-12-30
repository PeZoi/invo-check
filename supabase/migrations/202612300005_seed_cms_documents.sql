-- ============================================================================
-- Migration 202612300005: Seed nội dung mặc định 4 tài liệu công khai
-- (FAQ, Điều khoản sử dụng, Chính sách dữ liệu, Bảo mật hệ thống)
-- viết theo ngôn ngữ dễ hiểu, ít thuật ngữ kỹ thuật.
-- An toàn khi chạy nhiều lần: chỉ chèn nếu slug đó chưa có bản published.
-- ============================================================================

begin;

-- 1. FAQ (Câu hỏi thường gặp)
insert into public.cms_documents (slug, version, status, title, content, published_at)
select
  'faq',
  '2026-12-29',
  'published',
  'Câu hỏi thường gặp',
  jsonb_build_object(
    'items',
    jsonb_build_array(
      jsonb_build_object(
        'question', 'Dữ liệu hoá đơn được lưu ở đâu? Có lưu file PDF không?',
        'answer', 'Hệ thống chỉ lưu các thông tin chính của hoá đơn (số hoá đơn, ký hiệu, ngày lập, người mua, số tiền) và kết quả đối chiếu, tách riêng cho từng tài khoản nên người khác không thể xem được. File PDF được đọc ngay trên máy của bạn và không lưu lên máy chủ; file Excel của kế toán cũng không bị lưu lại cả bảng.'
      ),
      jsonb_build_object(
        'question', 'Đổi máy tính hoặc dùng ở văn phòng và ở nhà thì sao?',
        'answer', 'Bạn chỉ cần đăng nhập cùng một tài khoản InvoCheck trên máy mới là thấy đầy đủ hoá đơn, cài đặt và lịch sử đối chiếu. Bạn cũng có thể tải file Excel sao lưu (.xlsx) về máy bất cứ lúc nào.'
      ),
      jsonb_build_object(
        'question', 'Quên mật khẩu thì lấy lại bằng cách nào?',
        'answer', 'Bạn có thể thêm email khôi phục (không bắt buộc) trong mục Cài đặt và xác nhận bằng mã 6 số. Khi quên mật khẩu, bạn vào trang Quên mật khẩu để lấy lại ngay, hoặc gửi yêu cầu tại trang Hỗ trợ.'
      ),
      jsonb_build_object(
        'question', 'Lượt dùng miễn phí được tính như thế nào?',
        'answer', 'Lượt miễn phí tính trọn đời theo tài khoản (xoá hoá đơn không hoàn lại lượt; hoá đơn bị trùng sẽ tự bỏ qua và không mất lượt). Mỗi lần bạn đối chiếu với một file Excel hoặc một trang tính mới trong kỳ mới sẽ tính 1 lượt — còn việc lọc lại, đổi tên nhân viên, đổi Trước/Sau VAT hay mở xem lại kết quả cũ đều miễn phí.'
      ),
      jsonb_build_object(
        'question', 'Khi hết hạn gói Pro thì dữ liệu của tôi có bị mất không?',
        'answer', 'Không. Gói Pro không tự động trừ tiền hay gia hạn. Khi hết hạn, toàn bộ hoá đơn và lịch sử của bạn vẫn còn nguyên; bạn vẫn xem, tải file Excel và xoá bình thường, chỉ phần thêm mới hoặc đối chiếu mới sẽ quay về giới hạn gói miễn phí.'
      ),
      jsonb_build_object(
        'question', 'Chính sách hoàn tiền như thế nào?',
        'answer', 'Đang cập nhật. Nếu gặp sự cố như chuyển khoản nhầm số tiền hoặc đã thanh toán nhưng gói chưa kích hoạt, bạn hãy gửi yêu cầu ở mục Hỗ trợ thanh toán để được kiểm tra và xử lý ngay.'
      )
    )
  ),
  now()
where not exists (
  select 1 from public.cms_documents where slug = 'faq' and status = 'published'
);

-- 2. Điều khoản sử dụng (/terms)
insert into public.cms_documents (slug, version, status, title, content, published_at)
select
  'terms',
  '2026-12-29',
  'published',
  'Điều khoản sử dụng',
  jsonb_build_object(
    'body',
    E'1. Giới thiệu dịch vụ & Đơn vị vận hành\n'
    || E'InvoCheck là ứng dụng web giúp bạn lưu danh sách hoá đơn từ file PDF và đối chiếu nhanh với bảng kê Excel của kế toán.\n'
    || E'- Đơn vị vận hành: Đang cập nhật\n'
    || E'- Địa chỉ trụ sở: Đang cập nhật\n'
    || E'- Mã số thuế / Giấy đăng ký kinh doanh: Đang cập nhật\n'
    || E'- Kênh liên hệ & hỗ trợ: Trung tâm hỗ trợ (/support)\n\n'
    || E'2. Kết quả chỉ mang tính hỗ trợ\n'
    || E'Khi đọc thông tin từ file PDF hoá đơn và so sánh với file Excel, đôi lúc vẫn có thể xảy ra nhầm lẫn do mẫu hoá đơn khác nhau, file bị scan mờ hoặc bảng Excel đổi vị trí cột. Vì vậy, kết quả trên InvoCheck giúp bạn rà soát nhanh hơn nhưng bạn vẫn cần kiểm tra lại trước khi chốt doanh số, làm báo cáo kế toán hoặc kê khai thuế.\n\n'
    || E'3. Tài khoản & Giới hạn dùng thử trên mỗi máy\n'
    || E'Bạn tự bảo quản mật khẩu và email khôi phục (nếu có) của tài khoản. Để gói miễn phí công bằng cho mọi người, mỗi máy tính chỉ được cấp một số lượng nhất định tài khoản có lượt dùng thử. Các tài khoản tạo thêm trên cùng máy vẫn dùng được bình thường khi nâng cấp gói Pro. Việc xoá tài khoản sẽ không hoàn lại lượt dùng thử trên máy.\n\n'
    || E'4. Trách nhiệm với dữ liệu bạn tải lên\n'
    || E'Bạn cam kết mình có quyền hợp pháp để sử dụng các file hoá đơn và bảng Excel đưa vào InvoCheck, đồng thời tự chịu trách nhiệm về tính chính xác của dữ liệu đó.\n\n'
    || E'5. Gói dịch vụ, thanh toán & hoàn tiền\n'
    || E'Hạn mức gói miễn phí và giá gói Pro được niêm yết công khai tại trang Bảng giá (/pricing). Bạn thanh toán bằng chuyển khoản QR qua payOS theo từng kỳ 1 tháng hoặc 1 năm, không tự động trừ tiền hay gia hạn. Khi hết hạn Pro, dữ liệu của bạn vẫn còn nguyên để xem, tải về Excel hoặc xoá.\n'
    || E'Chính sách hoàn tiền: Đang cập nhật. Nếu gặp sự cố thanh toán như chuyển nhầm số tiền hoặc đã chuyển khoản nhưng gói chưa kích hoạt, bạn hãy gửi yêu cầu ở mục Hỗ trợ thanh toán (/support?category=payment) để được xử lý ngay.\n\n'
    || E'6. Những việc không được phép làm\n'
    || E'- Tải lên dữ liệu không thuộc quyền sử dụng của bạn hoặc xâm phạm quyền riêng tư của người khác.\n'
    || E'- Dò mật khẩu, tìm cách phá hoại hoặc làm quá tải hệ thống.\n'
    || E'- Tạo nhiều tài khoản hoặc dùng phần mềm tự động để lách giới hạn dùng thử miễn phí.\n\n'
    || E'7. Ngừng sử dụng, tạm khoá & khiếu nại\n'
    || E'Bạn có thể tải dữ liệu về máy, ngừng sử dụng hoặc xoá tài khoản bất cứ lúc nào trong mục Cài đặt. Nếu InvoCheck buộc phải tạm khoá tài khoản do vi phạm điều khoản, chúng tôi sẽ thông báo lý do và vẫn để bạn tải dữ liệu của mình về (trừ khi pháp luật yêu cầu khác).\n'
    || E'Khiếu nại: Hãy gửi tại Trung tâm hỗ trợ (/support?category=complaint). Chúng tôi xác nhận tiếp nhận trong tối đa 3 ngày làm việc và phản hồi phương án xử lý (thời hạn hoàn thành cụ thể: đang cập nhật).\n\n'
    || E'8. Thay đổi điều khoản & pháp luật áp dụng\n'
    || E'Điều khoản giới hạn trách nhiệm bồi thường chi tiết: Đang cập nhật. Khi Điều khoản sử dụng có thay đổi, hệ thống sẽ thông báo để bạn xem lại; nếu không đồng ý, bạn vẫn có thể tải toàn bộ dữ liệu về máy và xoá tài khoản.\n'
    || E'Điều khoản này tuân theo pháp luật Việt Nam.'
  ),
  now()
where not exists (
  select 1 from public.cms_documents where slug = 'terms' and status = 'published'
);

-- 3. Chính sách dữ liệu cá nhân (/privacy)
insert into public.cms_documents (slug, version, status, title, content, published_at)
select
  'privacy',
  '2026-12-29',
  'published',
  'Chính sách dữ liệu cá nhân',
  jsonb_build_object(
    'body',
    E'1. Chúng tôi lưu những thông tin gì và lưu bao lâu?\n'
    || E'- Tên đăng nhập & mật khẩu (đã mã hoá): Dùng để đăng nhập và bảo vệ tài khoản. Lưu cho đến khi bạn xoá tài khoản.\n'
    || E'- Email khôi phục (chỉ khi bạn tự thêm): Dùng để gửi mã 6 số khi cần xác minh hoặc lấy lại mật khẩu. Lưu đến khi bạn gỡ email hoặc xoá tài khoản.\n'
    || E'- Thông tin hoá đơn & kết quả đối chiếu (gồm tên người mua, tên nhân viên kinh doanh): Dùng để hiển thị danh sách hoá đơn và đối chiếu với file Excel. Lưu đến khi bạn xoá dữ liệu hoặc xoá tài khoản.\n'
    || E'- Mã nhận diện thiết bị & dấu nhận diện hoá đơn đã mã hoá: Dùng để áp dụng giới hạn gói miễn phí công bằng. Thời gian giữ: Đang cập nhật (giữ lại cả sau khi xoá tài khoản).\n'
    || E'- Thông tin đơn hàng & mã giao dịch (không lưu tên hay số tài khoản ngân hàng của bạn): Dùng để kích hoạt gói Pro và đối soát thanh toán. Thời gian giữ: Đang cập nhật (theo quy định lưu chứng từ kế toán).\n'
    || E'- Nhật ký chống spam và sửa lỗi hệ thống: Giúp ứng dụng ổn định, không ghi nội dung hoá đơn hay file Excel. Thời gian giữ: Đang cập nhật.\n\n'
    || E'2. Đối tác hạ tầng & nơi lưu trữ\n'
    || E'Để ứng dụng chạy ổn định, InvoCheck dùng dịch vụ của các đơn vị sau (một phần dữ liệu có thể đặt trên máy chủ ở nước ngoài):\n'
    || E'- Supabase (lưu dữ liệu tài khoản và hoá đơn): Đang cập nhật.\n'
    || E'- Vercel (máy chủ chạy trang web): Đang cập nhật.\n'
    || E'- payOS (cổng thanh toán chuyển khoản QR): máy chủ đặt tại Việt Nam.\n'
    || E'- Cloudflare (kiểm tra chống đăng ký tự động): hệ thống máy chủ toàn cầu.\n'
    || E'- Google Gmail (chỉ dùng khi gửi mã 6 số tới email khôi phục của bạn): hạ tầng toàn cầu của Google.\n\n'
    || E'3. Cam kết bảo vệ thông tin\n'
    || E'InvoCheck không bán dữ liệu cá nhân, không chia sẻ danh sách khách hàng hay hoá đơn cho bên thứ ba để quảng cáo, và không ghi nội dung hoá đơn hay file Excel vào nhật ký lỗi hệ thống.\n\n'
    || E'4. Quyền của bạn & thời gian xử lý\n'
    || E'Bạn luôn có quyền xem, sửa, tải bản sao hoặc xoá dữ liệu của mình. Nút Xuất sao lưu (.xlsx) và Xoá dữ liệu / Xoá tài khoản trong Cài đặt hoạt động ngay lập tức.\n'
    || E'Nếu gửi yêu cầu hỗ trợ tại /support?category=privacy:\n'
    || E'- Xem, sửa hoặc nhận bản sao dữ liệu: xác nhận trong 2 ngày làm việc, hoàn thành tối đa 10 ngày.\n'
    || E'- Rút đồng ý, hạn chế hoặc ngừng xử lý dữ liệu: xác nhận trong 2 ngày làm việc, hoàn thành tối đa 15 ngày.\n'
    || E'- Xoá dữ liệu cá nhân: xác nhận trong 2 ngày làm việc, hoàn thành tối đa 20 ngày.\n\n'
    || E'5. Khi bạn xoá tài khoản\n'
    || E'Toàn bộ thông tin tài khoản, email khôi phục, danh sách hoá đơn và lịch sử đối chiếu sẽ bị xoá vĩnh viễn khỏi hệ thống. Để đảm bảo gói dùng thử công bằng, hệ thống chỉ giữ lại lượt dùng thử đã cấp trên thiết bị và dấu nhận diện đã mã hoá của hoá đơn miễn phí đã dùng (không chứa tên người mua, số tiền hay nội dung đọc lại được).'
  ),
  now()
where not exists (
  select 1 from public.cms_documents where slug = 'privacy' and status = 'published'
);

-- 4. Bảo mật hệ thống (/security)
insert into public.cms_documents (slug, version, status, title, content, published_at)
select
  'security',
  '2026-12-29',
  'published',
  'Bảo mật hệ thống',
  jsonb_build_object(
    'body',
    E'1. Bốn lớp bảo vệ đang áp dụng\n'
    || E'- Kết nối được mã hoá an toàn: Mọi thông tin truyền giữa máy tính của bạn với InvoCheck và cổng thanh toán đều đi qua kết nối bảo mật HTTPS, tránh bị nghe lén.\n'
    || E'- Dữ liệu tách biệt theo từng tài khoản: Dữ liệu của ai chỉ tài khoản đó mới xem và sửa được. Người dùng khác không thể truy cập vào hoá đơn của bạn, và người quản trị hệ thống cũng không xem được nội dung hoá đơn hay kết quả đối chiếu.\n'
    || E'- Không lưu mật khẩu gốc: Mật khẩu đăng nhập và mã xác minh 6 số đều được mã hoá ngay khi lưu; không ai có thể xem lại mật khẩu của bạn.\n'
    || E'- Không lưu file PDF và cả file Excel: File PDF hoá đơn được đọc ngay trên trình duyệt của bạn chứ không gửi lên máy chủ; khi đối chiếu, hệ thống chỉ lưu phần kết quả, không lưu toàn bộ bảng Excel của kế toán.\n\n'
    || E'2. Chia sẻ thẳng thắn về bảo mật\n'
    || E'Không có hệ thống trực tuyến nào an toàn tuyệt đối 100%. Vì vậy InvoCheck thu thập ít dữ liệu nhất có thể và không ghi nội dung hoá đơn hay bảng Excel vào nhật ký sửa lỗi. Để an toàn hơn, bạn nên đặt mật khẩu riêng từ 8 ký tự trở lên, thêm email khôi phục trong Cài đặt và tải file Excel sao lưu định kỳ.\n\n'
    || E'3. Báo lỗi bảo mật\n'
    || E'Nếu phát hiện lỗi bảo mật hoặc điểm bất thường, xin đừng đăng công khai trước khi chúng tôi kịp xử lý. Hãy gửi báo cáo trực tiếp tại mục Bảo mật (/support?category=security, ưu tiên phản hồi trong tối đa 2 ngày) và không đính kèm mật khẩu hay dữ liệu của người dùng khác.'
  ),
  now()
where not exists (
  select 1 from public.cms_documents where slug = 'security' and status = 'published'
);

commit;
