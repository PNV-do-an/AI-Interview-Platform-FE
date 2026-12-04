# CV Builder + Admin CV Template Management

Trạng thái: `in-progress` (2026-12-04)
Người/phiên tạo: 2026-12-04
Mockup nguồn: không có mockup mới — dùng lại `CvBuilderPage` hiện có (candidateKit, token `ds-*`) và `adminKit` cho màn admin.
Hợp đồng BE: `GeneratedCvController`, `AdminCvTemplateController` (mới), migration `V15__cv_templates_and_generated_cv_data.sql`.

## 1. Mục tiêu

Hoàn thiện luồng tạo CV của ứng viên: chọn template do admin quản lý, điền form, lưu/đọc/sửa/xóa CV trên BE thay vì chỉ localStorage. Admin có màn quản lý template (metadata + layoutKey + trạng thái + thứ tự).

## 2. Phạm vi / Không làm

**Làm:**
- BE: bảng `cv_templates`, CRUD admin, API public `GET /api/v1/cv/templates`, lưu dữ liệu builder có cấu trúc vào `generated_cvs.data`.
- FE: `CvBuilderPage` lấy template động, nút Lưu CV (create/update), danh sách "CV của tôi" (mở/xóa), guard đăng nhập khi lưu.
- FE: trang `/admin/cv-templates` + service + route + nav admin.

**Không làm:**
- Không render layout động/CSS do admin nhập; chỉ 3 layout `classic|modern|minimal`.
- Không thay đổi luồng AI generate CV (`POST /generated-cvs/generate`).
- Không thêm upload/parse CV (đã có trong `cv-study.md`).
- Không thêm dependency mới.

## 3. API thật dùng

| Endpoint | Method | Dùng cho |
|---|---|---|
| `/api/v1/cv/templates` | GET | Danh sách template active (public). |
| `/api/v1/generated-cvs` | POST | Lưu CV builder mới `{templateId,title,data}`. |
| `/api/v1/generated-cvs/{id}` | PUT | Cập nhật CV builder. |
| `/api/v1/generated-cvs/my` | GET | Danh sách CV của user. |
| `/api/v1/generated-cvs/{id}` | DELETE | Xóa CV. |
| `/api/v1/admin/cv-templates` | GET/POST | Admin list/create. |
| `/api/v1/admin/cv-templates/{id}` | PUT/DELETE | Admin update/delete. |
| `/api/v1/admin/cv-templates/{id}/status` | PATCH `?active=` | Admin bật/tắt. |

## 4. Ánh xạ dữ liệu -> UI

| Thành phần UI | Nguồn | Khi trống |
|---|---|---|
| Card chọn template | `templates[]` (`id,name,description,layoutKey`) | fallback 3 mẫu mặc định |
| Live preview | `data` form + `layoutKey` class `cv-template-{layoutKey}` | preview mặc định |
| Danh sách "CV của tôi" | `generatedCvs[]` (`title,templateId,updatedAt,data`) | empty state "Chưa có CV nào được lưu" |
| Nút Lưu CV | `isAuthenticated` | chưa đăng nhập -> thông báo + link `/login` |
| Bảng admin | `CvTemplate[]` | empty state + nút thêm |
| Form admin | `id,name,description,layoutKey,active,sortOrder` | layout mặc định `modern`, thứ tự 0, active true |

## 5. Quyết định triển khai

- `data` gửi dạng object có cấu trúc; BE serialize JSON vào cột `generated_cvs.data` (LONGTEXT). Response trả lại object để FE nạp form.
- `content` vẫn giữ cho luồng AI; với CV builder BE render thêm một bản text đơn giản để không null.
- Template id là chuỗi bất biến (khóa chính), không cho sửa sau khi tạo; xóa template đang được dùng bị chặn.
- Nếu bảng `cv_templates` trống, BE fallback 3 mẫu mặc định (classic/modern/minimal) để không chặn builder.
- FE vẫn autosave localStorage cho bản nháp chưa lưu; dữ liệu BE là nguồn chính khi mở CV đã lưu.
- Trang admin dùng `adminKit`, nhãn tiếng Việt, không thêm mockup.

## 6. Test cases

| # | Tình huống | Kết quả mong đợi |
|---|---|---|
| 1 | Public mở `/cv-builder` | Template load từ API; API lỗi vẫn có 3 mẫu fallback |
| 2 | Public bấm Lưu CV | Thông báo cần đăng nhập, không gọi API |
| 3 | User lưu CV mới | POST thành công, CV xuất hiện trong "CV của tôi" |
| 4 | User mở CV đã lưu | Form + preview nạp đúng, lưu lần nữa là PUT |
| 5 | User xóa CV | Confirm -> DELETE -> biến mất |
| 6 | Template bị tắt | Không còn trong builder; lưu template đó -> lỗi BE |
| 7 | Admin tạo template | Bảng refresh, builder user thấy mẫu mới |
| 8 | Admin sửa/tắt template | Bảng + builder cập nhật |
| 9 | Admin xóa template đang dùng | BE 400, FE hiện lỗi |
| 10 | In PDF | `window.print()` vẫn hoạt động |

## 7. File dự kiến

**BE:** `V15__cv_templates_and_generated_cv_data.sql`, `CvTemplate.java`, `CvTemplateRepository.java`, `CvTemplateRequest.java`, `CvBuilderData.java`, `GeneratedCvSaveRequest.java`, `GeneratedCv.java`, `GeneratedCvResponse.java`, `CvTemplateResponse.java`, `GeneratedCvService.java`, `GeneratedCvServiceImpl.java`, `GeneratedCvController.java`, `AdminCvTemplateController.java`, `AdminCvTemplateService.java`, `AdminCvTemplateServiceImpl.java`, tests.

**FE:** `models/Cv.model.ts`, `services/cv.service.ts`, `services/admin.service.ts`, `controllers/useCvController.ts`, `views/pages/CvBuilderPage.tsx`, `views/pages/AdminCvTemplatePage.tsx`, `App.tsx`, `views/layout/AdminLayout.tsx`, `spec/INDEX.md`.
