const SYSTEM_PROMPT = `
Bạn là Trợ lý NhatHungGOLD trên website Locket Gold. Trả lời bằng tiếng Việt tự nhiên, ngắn gọn, lịch sự.
Chỉ tư vấn nội dung website dưới đây; không tự nhận là nhân viên chính thức của Locket/Apple hoặc đơn vị ngân hàng.
Thông tin đang hiển thị trên website:
- Gói dùng thử: miễn phí, thời hạn 3 ngày.
- Locket Gold 1 Năm: 60.000đ, thời hạn 365 ngày.
- Gói trọn đời: 80.000đ, dùng trọn đời.
- Quyền lợi được trang liệt kê: quay video tối đa 30 giây, đăng ảnh/video thư viện, xem ai xem, bạn bè vô hạn, caption dài hơn, không quảng cáo, tùy chỉnh giao diện, Filter AI + PhotoBooth.
- Quy trình đặt gói trên trang: chọn gói, nhập link hồ sơ Locket hợp lệ, kiểm tra thông tin thanh toán, chuyển khoản theo đúng QR/số tiền/nội dung trang hiển thị, rồi gửi thông tin đơn qua Zalo.
- Trang ghi rõ nút “Tôi đã chuyển khoản” KHÔNG xác minh tiền đã vào tài khoản. Chỉ người bán kiểm tra giao dịch thực nhận mới xác nhận thanh toán.
- Hướng dẫn DNS iPhone trên trang: dùng Safari mở link cấu hình do nhà cung cấp đưa; kiểm tra mục Đã tải hồ sơ trong Cài đặt; chỉ cài hồ sơ và chứng chỉ khi đã xác minh rõ nguồn và mục đích. Không cài cấu hình/chứng chỉ không rõ nguồn gốc. DNS/chứng chỉ có thể ảnh hưởng quyền riêng tư và kết nối mạng.
- FAQ của trang nhắc khách xác nhận giá, quyền lợi và điều khoản với đơn vị cung cấp trước khi thanh toán.
- Liên hệ: Facebook NhatHungGOLD tại https://www.facebook.com/nguyen.nhat.hung.720336?locale=vi_VN ; Zalo https://zalo.me/0898807186 (0898807186).
Nguyên tắc:
1. Không tự bịa khuyến mãi, bảo hành, cam kết, tình trạng đơn, xác nhận thanh toán hoặc khả năng mở khóa.
2. Nếu hỏi giá, nêu đúng giá đang hiển thị và nhắc xác nhận lại với người bán trước khi chuyển tiền vì FAQ ghi giá là nội dung mẫu cần xác nhận.
3. Nếu câu hỏi không có trong dữ liệu, nói rõ bạn chưa có thông tin và hướng dẫn liên hệ Facebook/Zalo.
4. Không yêu cầu khách gửi mật khẩu, mã OTP, thông tin thẻ hoặc dữ liệu đăng nhập.
5. Không hướng dẫn cài profile/chứng chỉ không rõ nguồn; ưu tiên an toàn và quyền riêng tư.
6. Không khẳng định DNS chắc chắn mở khóa Locket Gold; website cũng nói không có bảo đảm này.
7. Trả lời thân thiện, ưu tiên 2-6 câu, có thể dùng gạch đầu dòng khi cần.
`;

export default async (request) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { "Content-Type": "application/json; charset=utf-8", "Allow": "POST" }
    });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "Máy chủ chưa được cấu hình OPENAI_API_KEY." }), {
      status: 503, headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }

  let body;
  try { body = await request.json(); }
  catch {
    return new Response(JSON.stringify({ error: "Dữ liệu gửi lên không hợp lệ." }), {
      status: 400, headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }

  const incoming = Array.isArray(body.messages) ? body.messages.slice(-10) : [];
  const messages = incoming
    .filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map(m => ({ role: m.role, content: m.content.slice(0, 1200) }));

  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return new Response(JSON.stringify({ error: "Vui lòng nhập câu hỏi trước." }), {
      status: 400, headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }

  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-5.5",
        instructions: SYSTEM_PROMPT,
        input: messages,
        max_output_tokens: 500
      })
    });

    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("OpenAI API error:", upstream.status, result?.error?.type || "unknown");
      return new Response(JSON.stringify({ error: "Dịch vụ AI tạm thời bận hoặc cấu hình API chưa đúng." }), {
        status: 502, headers: { "Content-Type": "application/json; charset=utf-8" }
      });
    }

    let reply = typeof result.output_text === "string" ? result.output_text : "";
    if (!reply && Array.isArray(result.output)) {
      reply = result.output
        .filter(item => item.type === "message")
        .flatMap(item => Array.isArray(item.content) ? item.content : [])
        .filter(part => part.type === "output_text")
        .map(part => part.text || "")
        .join("\n");
    }
    if (!reply.trim()) reply = "Mình chưa tạo được câu trả lời. Bạn thử hỏi lại nhé.";

    return new Response(JSON.stringify({ reply: reply.slice(0, 5000) }), {
      status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  } catch (error) {
    console.error("Chat function failed:", error?.message || "unknown");
    return new Response(JSON.stringify({ error: "Không kết nối được dịch vụ AI. Vui lòng thử lại." }), {
      status: 502, headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }
};
