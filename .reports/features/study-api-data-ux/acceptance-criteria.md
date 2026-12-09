# Acceptance Criteria — study-api-data-ux

Phạm vi: FE Study/CV integration; không thay đổi BE.

1. **Tải skill từ CV**  
   Given người dùng `ROLE_USER` mở `/study`  
   When `GET /api/v1/study/skill-options` thành công  
   Then hiển thị `skillName` theo thứ tự API, tối đa 8 option; `recommended=true` có nhãn “Đề xuất”; không tự tạo score.

2. **Không có skill**  
   Given API trả mảng rỗng  
   When form tạo chương trình hiển thị  
   Then có empty/help state, không thêm skill giả và không submit `skills=[]`.

3. **Chọn skill/difficulty**  
   Given có skill options  
   When người dùng chọn/bỏ chọn hoặc đổi difficulty  
   Then state giữ theo skill ổn định, difficulty mặc định từ `suggestedDifficulty`, label UI là tiếng Việt nhưng request dùng enum API.

4. **Giới hạn skill**  
   Given form generate  
   When số skill là 0 hoặc lớn hơn 5  
   Then không gọi generate và báo lỗi rõ ràng; 1–5 skill thì được submit.

5. **Payload generate**  
   Given 1–5 skill hợp lệ  
   When submit  
   Then gửi đúng `programType`, `skills[].skillName`, `skills[].difficulty`, `questionsPerTopic`; không gửi label UI hay field không có trong contract.

6. **Generate thành công**  
   Given BE trả success có `data.id`  
   When request hoàn tất  
   Then dùng response thật để cập nhật state/message và điều hướng `/study/{id}`.

7. **Generate lỗi**  
   Given BE trả lỗi validation, thiếu CV, auth hoặc server  
   When submit  
   Then hiển thị message nghiệp vụ an toàn, giữ dữ liệu nhập và mở lại control sau request.

8. **Danh sách chương trình**  
   Given `GET /api/v1/study/programs` trả danh sách  
   When render `/study`  
   Then dùng `id`, `title`, `description`, `programType`, `targetPosition`, `difficultyLevel`, `status`, `totalTopics`, `completedTopics`, `createdAt`, `completedAt` khi có; field null/empty được ẩn đúng cách.

9. **Detail/topic đầy đủ**  
   Given mở `/study/:id` của chính user  
   When detail và topics tải thành công  
   Then hiển thị metadata chương trình; mỗi topic có `title`, `description`, `topicOrder`, `difficulty`, `skillTag`, `completedQuestions`, `totalQuestions`.

10. **MCQ/ESSAY**  
    Given chọn topic và questions tải thành công  
    When render câu hỏi  
    Then `MCQ` hiển thị `options[].key/text` bằng radio; `ESSAY` hiển thị textarea; luôn hiển thị `questionText`, skillTag, difficulty khi có.

11. **Pagination**  
    Given response có `number`, `size`, `totalElements`  
    When đổi trang  
    Then gọi đúng topic/page/size và giữ context topic.

12. **Submit answer**  
    Given answer hợp lệ  
    When submit  
    Then gửi đúng `questionId`/`answer`, khóa control liên quan khi chờ, không xóa answer nếu lỗi.

13. **Evaluation đầy đủ**  
    Given submit trả evaluation  
    When render kết quả  
    Then hiển thị `score` kể cả 0, `isCorrect` kể cả false, `feedback`, `modelAnswer`, `explanation`, `strengths`, `improvements`, và `criteria[]` gồm `name`, `score`, `maxScore`; nhóm null/rỗng được ẩn.

14. **Không lẫn state**  
    Given đã xem/chấm topic A  
    When đổi topic hoặc trang  
    Then không gắn evaluation/answer của topic A vào câu hỏi mới.

15. **Empty/error/accessibility**  
    Given API trả empty, null field, 401/403/404/500 hoặc timeout  
    When FE render  
    Then không crash, có state phù hợp, không in endpoint/DTO/enum kỹ thuật, form control có label và trạng thái loading/disabled rõ ràng.

16. **Convention/build**  
    Given thay đổi UI Study  
    When review và verify  
    Then dùng CandidateLayout/primitive/token hiện có, chrome ứng viên tiếng Việt, không dùng data giả; `npx tsc --noEmit` và build FE phù hợp pass.
