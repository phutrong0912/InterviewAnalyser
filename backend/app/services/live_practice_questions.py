"""Built-in questions and reference answers for local practice."""
from app.services import live_dataset_service as dataset

EN_QUESTIONS = [
    {
        "question_id": f"coach-starter-{index}",
        "category": category,
        "difficulty": difficulty,
        "question": question,
        "expected_answer": answer,
        "grades": {},
    }
    for index, (category, difficulty, question, answer) in enumerate([
        ("HR / Behavioral", "Easy", "Tell me about yourself.", "Summarize your current role, relevant experience, one measurable project result, and why that experience fits this role."),
        ("HR / Behavioral", "Medium", "Tell me about a disagreement with a teammate.", "Describe the situation, listen to their concerns, explain the options you discussed, and give the result and what you learned."),
        ("HR / Behavioral", "Medium", "Describe a time you missed a deadline.", "Explain the constraint, communicate the risk early, agree on priorities, and describe the result and how you prevented a recurrence."),
        ("HR / Behavioral", "Hard", "How did you handle two stakeholders with conflicting priorities?", "Explain how you clarified their goals, compared trade-offs, agreed on the decision criteria, and measured the outcome."),
        ("Python", "Easy", "When would you use a tuple instead of a list in Python?", "A tuple represents a fixed sequence because it is immutable. Use a list for a collection you need to append to, remove from, or otherwise change."),
        ("Python", "Hard", "Why are mutable default arguments risky in Python?", "Default arguments are evaluated when the function is defined. A mutable default can retain changes across calls. Use None as a sentinel and create a fresh collection inside the function."),
        ("SQL", "Easy", "What is the difference between an INNER JOIN and a LEFT JOIN?", "An INNER JOIN returns matching rows from both tables. A LEFT JOIN also keeps unmatched left rows and fills right-side columns with NULL."),
        ("SQL", "Hard", "How would you get the two highest salaries per department, including ties?", "Use DENSE_RANK in a subquery or CTE, partition by department and order by salary descending, then filter for ranks up to two."),
        ("Data Structures & Algorithms", "Medium", "How would you detect a cycle in a linked list?", "Move a slow pointer one step and a fast pointer two steps. A meeting indicates a cycle and reaching the end does not. This uses linear time and constant extra space."),
        ("Computer Networks", "Medium", "What happens when a browser first visits an HTTPS website?", "Resolve the domain through DNS, connect to the server, negotiate TLS and validate the certificate, then send an encrypted HTTP request and process the response."),
    ], start=1)
]


_VI_QUESTIONS = [
    ("HR / Behavioral", "Easy", "Bạn hãy giới thiệu ngắn gọn về bản thân.", "Nêu vai trò hiện tại, kinh nghiệm liên quan, một kết quả cụ thể và lý do phù hợp với vị trí."),
    ("HR / Behavioral", "Medium", "Bạn từng xử lý bất đồng trong nhóm như thế nào?", "Mô tả tình huống, lắng nghe ý kiến, thảo luận phương án và nêu kết quả."),
    ("HR / Behavioral", "Hard", "Bạn xử lý thế nào khi hai bên có ưu tiên trái ngược?", "Làm rõ mục tiêu, thống nhất tiêu chí, cân nhắc đánh đổi và đo kết quả."),
    ("Python", "Easy", "Khi nào bạn dùng tuple thay cho list trong Python?", "Tuple là dãy bất biến, phù hợp với dữ liệu cố định. List phù hợp khi cần thêm, xóa hoặc sửa phần tử."),
    ("Python", "Hard", "Tại sao đối số mặc định kiểu list dễ gây lỗi trong Python?", "Đối số mặc định được tạo khi định nghĩa hàm. Các lần gọi dùng chung list. Dùng None rồi tạo list mới trong hàm."),
    ("SQL", "Easy", "INNER JOIN khác LEFT JOIN như thế nào?", "INNER JOIN chỉ giữ hàng khớp ở hai bảng. LEFT JOIN giữ cả hàng không khớp ở bảng trái và điền NULL ở các cột bên phải."),
    ("SQL", "Hard", "Bạn lấy hai mức lương cao nhất mỗi phòng ban, kể cả đồng hạng, như thế nào?", "Dùng DENSE_RANK phân vùng theo phòng ban, sắp xếp lương giảm dần, rồi lọc hạng nhỏ hơn hoặc bằng hai."),
    ("Data Structures & Algorithms", "Medium", "Làm thế nào để phát hiện chu trình trong danh sách liên kết?", "Dùng hai con trỏ chậm và nhanh. Nếu gặp nhau thì có chu trình, nếu chạm cuối thì không."),
    ("Computer Networks", "Medium", "Điều gì xảy ra khi trình duyệt mở trang HTTPS?", "Trình duyệt tra DNS, kết nối máy chủ, thương lượng TLS và xác minh chứng chỉ, sau đó gửi yêu cầu HTTP đã mã hóa."),
    ("HR / Behavioral", "Medium", "Hãy kể về một lần bạn không kịp hạn chót.", "Nêu nguyên nhân, cách báo sớm rủi ro, điều chỉnh ưu tiên, kết quả và biện pháp tránh lặp lại."),
]


def questions_for(language):
    if language == "vi-VN":
        return [
            {"question_id": f"live-vi-{index}", "category": category,
             "difficulty": difficulty, "question": question,
             "expected_answer": answer, "language": language}
            for index, (category, difficulty, question, answer) in enumerate(_VI_QUESTIONS, 1)
        ]
    return dataset.load_dataset() or EN_QUESTIONS


def questions_by_id():
    return {
        q["question_id"]: q
        for q in [*EN_QUESTIONS, *questions_for("vi-VN"), *dataset.load_dataset()]
    }
