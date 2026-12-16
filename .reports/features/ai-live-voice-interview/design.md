# Visual design notes — AI Live voice interview

- Design step: thực hiện rút gọn (các subagent designer/ux-ui không có trong môi trường chạy); bám `spec/conventions/frontend-ui.md` và token sẵn có.
- Layout: `Card` + token hiện có (`bg-card`, `surface-low`, `text-ink`, `text-ink-variant`, `primary`, `danger-bg`...). Grid 2 cột `lg:grid-cols-[minmax(0,1fr)_380px]`, mobile xếp dọc.
- Orb: vòng tròn gradient indigo→violet 96px, vòng lan `animate-ping`/`animate-pulse` khi AI nói, icon Material `mic` / `graphic_eq`.
- Typography: headline-sm cho trạng thái, body-sm cho gợi ý, label-sm cho chip; transcript body-sm, bong bóng `rounded-2xl`.
- Transcript: AI = `bg-surface-low` canh trái, ứng viên = `bg-primary text-on-primary` canh phải; nhãn vai trò 10px uppercase.
- Motion: chỉ dùng animation Tailwind có sẵn (ping/pulse), không thêm thư viện.
- Polish checklist: disabled states rõ, timer tabular-nums, nút kết thúc danger, banner lỗi có icon, không dùng màu làm tín hiệu duy nhất.
